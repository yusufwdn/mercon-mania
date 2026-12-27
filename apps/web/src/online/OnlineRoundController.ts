import { mapConfigById, seriesChampion, type GameEvent, type RoundResult } from "@mercon-mania/game";
import type { AudioDirector } from "../audio/AudioDirector";
import { parseLook, randomLook } from "../character/look";
import type { KeyboardInput } from "../input/KeyboardInput";
import type { GameView, PlayerAppearance } from "../render/GameView";
import type { Banner } from "../ui/Banner";
import type { Hud } from "../ui/Hud";
import { HAZARD_TEXT, roundLabel, THR_INTRO } from "../ui/labels";
import type { OnlineScreen } from "../ui/OnlineScreen";
import type { ResultOverlay } from "../ui/ResultOverlay";
import { OnlineMatch } from "./OnlineMatch";
import { combineKeyboardInputs, InputSender } from "./onlineInput";

/** Jeda antara ronde selesai dan layar hasil muncul, sama dengan mode lokal. */
const RESULT_DELAY_MS = 1500;
/** Lama banner nama peta dan banner peringatan bahaya, sama dengan mode lokal. */
const BANNER_MS = 2000;

/** Bagian aplikasi yang dipakai ronde online, semuanya dibuat main.ts. */
export interface OnlineRoundDeps {
  view: GameView;
  hud: Hud;
  banner: Banner;
  overlay: ResultOverlay;
  audio: AudioDirector;
  keyboard: KeyboardInput;
  online: OnlineScreen;
}

/**
 * Menjalankan tampilan ronde online di klien: membaca pesan ronde dari OnlineScreen,
 * menggambar state dari server lewat OnlineMatch, mengirim input keyboard, dan
 * menampilkan HUD, banner, suara, dan layar hasil.
 *
 * Dipanggil main.ts setiap frame selama layar Main online atau ronde online aktif:
 *   processMessages() -> true kalau ronde baru dimulai (main.ts pindah ke mode bermain)
 *   frame()           -> hanya selama ronde online tampil
 *   stop()            -> keluar dari ronde online (kembali ke lobby atau keluar room)
 *
 * Berbeda dengan mode lokal, tidak ada tombol lanjut di layar hasil: server yang
 * memulai ronde berikutnya setelah jeda, dan layar hasil hanya menghitung mundur.
 */
export class OnlineRoundController {
  private match: OnlineMatch | null = null;
  private readonly sender = new InputSender();
  /** Waktu frame saat event roundEnded dilepas buffer, null selama ronde berjalan. */
  private roundEndedAtMs: number | null = null;
  /** Waktu pesan roundOver tiba dan detik hitung mundurnya. */
  private roundOverAtMs: number | null = null;
  private secondsUntilNext = 0;

  constructor(private readonly deps: OnlineRoundDeps) {}

  /** Ronde online sedang ditampilkan. */
  get isActive(): boolean {
    return this.match !== null;
  }

  /**
   * Mengerjakan semua pesan ronde yang tiba sejak frame sebelumnya.
   * Output: true kalau ada ronde baru yang dimulai di frame ini.
   */
  processMessages(timeMs: number): boolean {
    let started = false;
    for (const message of this.deps.online.takeGameMessages()) {
      switch (message.type) {
        case "roundStarted":
          this.startRound(new OnlineMatch(message, timeMs), timeMs);
          started = true;
          break;
        case "snapshot":
          this.match?.receive(message.snapshot, message.events, timeMs);
          break;
        case "roundOver":
          if (this.match !== null) {
            this.match.series = message.series;
          }
          this.roundOverAtMs = timeMs;
          this.secondsUntilNext = message.secondsUntilNext;
          break;
      }
    }
    return started;
  }

  /** Satu frame ronde online: kirim input, gambar state, dan perbarui HUD dan layar hasil. */
  frame(timeMs: number): void {
    const match = this.match;
    if (match === null) {
      return;
    }
    this.sendInput();
    const sample = match.frame(timeMs);
    const { view, audio, hud, banner } = this.deps;
    view.applyEvents(sample.events);
    audio.handleEvents(sample.events, sample.current);
    this.trackRoundEnd(sample.events, timeMs);
    this.showHazardWarnings(sample.events, timeMs);
    hud.update(sample.current);
    banner.update(timeMs);
    this.updateResult(match, sample.current.result, timeMs);
    view.draw(sample.previous, sample.current, sample.alpha, timeMs);
  }

  /** Keluar dari ronde online: sembunyikan HUD, banner, dan layar hasil. */
  stop(): void {
    this.match = null;
    this.deps.hud.setVisible(false);
    this.deps.banner.hide();
    this.deps.overlay.hide();
  }

  private startRound(match: OnlineMatch, timeMs: number): void {
    const { view, hud, banner, overlay, keyboard } = this.deps;
    this.match = match;
    this.roundEndedAtMs = null;
    this.roundOverAtMs = null;
    this.sender.reset();
    keyboard.clearPresses();
    overlay.hide();

    const state = match.latestState;
    view.showMatch(state, buildAppearances(match), match.seed);
    const mapName = mapConfigById(state.map.id).name;
    const isThr = state.mode === "thr";
    const place = isThr ? `${mapName}  |  THR` : mapName;
    hud.setVisible(true);
    hud.startOnlineRound(`${roundLabel(match.series)}  |  ${place}`, match.you, (id) => match.nameOf(id));
    const hazard = state.hazard;
    const subtitle = [isThr ? THR_INTRO : "", hazard === null ? "" : HAZARD_TEXT[hazard.kind].intro]
      .filter((text) => text !== "")
      .join(". ");
    banner.show(mapName, subtitle, timeMs, BANNER_MS);
  }

  /** Mengirim arah dan tekanan mercon ke server, hanya kalau ada yang berubah. */
  private sendInput(): void {
    const input = combineKeyboardInputs(this.deps.keyboard.getInputs());
    const toSend = this.sender.next(input);
    if (toSend !== null) {
      this.deps.online.sendInput(toSend);
    }
  }

  private trackRoundEnd(events: readonly GameEvent[], timeMs: number): void {
    if (events.some((event) => event.type === "roundEnded")) {
      this.roundEndedAtMs = timeMs;
    }
  }

  private showHazardWarnings(events: readonly GameEvent[], timeMs: number): void {
    for (const event of events) {
      if (event.type === "hazardWarning") {
        const text = HAZARD_TEXT[event.kind];
        this.deps.banner.show(text.warning, text.hint, timeMs, BANNER_MS, "warning");
      }
    }
  }

  /**
   * Layar hasil muncul RESULT_DELAY_MS setelah ronde selesai, lalu baris petunjuknya
   * menghitung mundur ke ronde berikutnya (atau kembali ke lobby kalau sudah ada juara).
   */
  private updateResult(match: OnlineMatch, result: RoundResult | null, timeMs: number): void {
    const { overlay } = this.deps;
    if (this.roundEndedAtMs === null || timeMs - this.roundEndedAtMs < RESULT_DELAY_MS || result === null) {
      return;
    }
    const hint = this.countdownText(match, timeMs);
    if (!overlay.isVisible) {
      overlay.show(result, match.series, (id) => match.nameOf(id), hint);
    } else {
      overlay.setHint(hint);
    }
  }

  private countdownText(match: OnlineMatch, timeMs: number): string {
    const elapsed = this.roundOverAtMs === null ? 0 : (timeMs - this.roundOverAtMs) / 1000;
    const seconds = Math.max(0, Math.ceil(this.secondsUntilNext - elapsed));
    const next = seriesChampion(match.series) === null ? "Ronde berikutnya" : "Kembali ke lobby";
    return `${next} dalam ${seconds} detik  |  Esc: keluar room`;
  }
}

/**
 * Tampilan setiap pemain: baju dari lobby, atau baju acak dari seed ronde untuk bot dan
 * baju yang tidak valid (semua klien mendapat baju bot yang sama karena seed-nya sama).
 * Label di atas kepala memakai nama dari lobby (GDD Bagian 6).
 */
function buildAppearances(match: OnlineMatch): PlayerAppearance[] {
  return match.latestState.players.map((player) => {
    const info = match.players.find((candidate) => candidate.playerId === player.id);
    return {
      look: parseLook(info?.look) ?? randomLook(match.seed, player.id),
      label: info?.name ?? `P${player.id + 1}`,
    };
  });
}
