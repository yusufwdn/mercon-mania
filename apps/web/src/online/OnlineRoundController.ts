import {
  mapConfigById,
  seriesChampion,
  TICKS_PER_SECOND,
  type GameEvent,
  type GameState,
  type RoundResult,
} from "@mercon-mania/game";
import type { AudioDirector } from "../audio/AudioDirector";
import { parseLook, randomLook } from "../character/look";
import type { KeyboardInput } from "../input/KeyboardInput";
import type { NetOptions } from "../net/netOptions";
import type { GameView, PlayerAppearance, PredictedPlayer } from "../render/GameView";
import type { Banner } from "../ui/Banner";
import type { Hud } from "../ui/Hud";
import { HAZARD_TEXT, roundLabel, THR_INTRO } from "../ui/labels";
import type { OnlineScreen } from "../ui/OnlineScreen";
import { NetDebugPanel } from "../ui/NetDebugPanel";
import type { ResultOverlay } from "../ui/ResultOverlay";
import { OnlineMatch } from "./OnlineMatch";
import { combineKeyboardInputs } from "./onlineInput";
import { Predictor } from "./Predictor";
import type { SnapshotSample } from "./SnapshotBuffer";
import { TickPacer } from "./TickPacer";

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
  net: NetOptions;
}

/** State yang digambar satu frame: snapshot yang dihaluskan plus prediksi karakter sendiri. */
interface DrawFrame {
  current: GameState;
  predicted: PredictedPlayer | null;
}

/**
 * Menjalankan tampilan ronde online di klien: membaca pesan ronde dari OnlineScreen,
 * menggambar state dari server lewat OnlineMatch, mengirim input keyboard, dan
 * menampilkan HUD, banner, suara, dan layar hasil.
 *
 * Input dikirim satu per tick lokal (60 per detik, dihitung TickPacer), bernomor urut.
 * Karakter sendiri digerakkan langsung oleh Predictor tanpa menunggu server; pemain lain,
 * mercon, dan api tetap digambar dari snapshot 100 ms di belakang server.
 *
 * Dipanggil main.ts setiap frame selama layar Main online atau ronde online aktif:
 *   processMessages() -> true kalau ronde baru dimulai (main.ts pindah ke mode bermain)
 *   frame()           -> hanya selama ronde online tampil
 *   stop()            -> keluar dari ronde online (kembali ke lobby atau keluar room)
 *
 * Berbeda dengan mode lokal, tidak ada tombol lanjut di layar hasil: server yang
 * memulai ronde berikutnya setelah jeda, dan layar hasil hanya menghitung mundur.
 *
 * Selama koneksi putus dan OnlineScreen menyambung ulang, arena tetap digambar dari
 * snapshot terakhir, input tidak dikirim, dan pemberitahuan "Menyambung ulang" tampil.
 * Setelah tersambung, server mengirim roundStarted berisi state sekarang, dan ronde
 * dibangun ulang dari situ (startRound) seperti ronde baru.
 */
export class OnlineRoundController {
  private match: OnlineMatch | null = null;
  private predictor: Predictor | null = null;
  private readonly pacer = new TickPacer();
  /**
   * Nomor input berikutnya. Tidak pernah diulang dari 1, juga antar ronde: input ronde
   * lama yang masih di jalan saat ronde baru dimulai tetap bernomor lebih kecil, jadi
   * tidak bisa menghalangi input ronde baru di antrean server.
   */
  private nextSeq = 1;
  private readonly debugPanel: NetDebugPanel | null;
  /** Pemberitahuan di tengah layar selama koneksi putus. */
  private readonly reconnectNotice: HTMLElement;
  /** Waktu frame saat event roundEnded dilepas buffer, null selama ronde berjalan. */
  private roundEndedAtMs: number | null = null;
  /** Waktu pesan roundOver tiba dan detik hitung mundurnya. */
  private roundOverAtMs: number | null = null;
  private secondsUntilNext = 0;

  constructor(private readonly deps: OnlineRoundDeps) {
    this.debugPanel = deps.net.debug ? new NetDebugPanel(document.body, deps.net) : null;
    this.reconnectNotice = document.createElement("div");
    this.reconnectNotice.className = "reconnect-notice";
    this.reconnectNotice.textContent = "Koneksi putus. Menyambung ulang...";
    this.reconnectNotice.hidden = true;
    document.body.append(this.reconnectNotice);
    if (deps.net.debug) {
      // K = putuskan koneksi paksa, untuk mencoba sambung ulang tanpa mencabut WiFi.
      window.addEventListener("keydown", (event) => {
        if (event.code === "KeyK" && !event.repeat && this.match !== null) {
          deps.online.simulateConnectionDrop();
        }
      });
    }
  }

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
          if (this.match !== null) {
            this.match.receive(message.snapshot, message.events, timeMs);
            this.predictor?.reconcile(this.match.latestState, message.ack, timeMs);
          }
          break;
        case "roundOver":
          if (this.match !== null) {
            this.match.series = message.series;
          }
          this.roundOverAtMs = timeMs;
          this.secondsUntilNext = message.secondsUntilNext;
          break;
        case "seatControl":
          this.match?.setControl(message.playerId, message.control);
          break;
      }
    }
    return started;
  }

  /** Satu frame ronde online: jalankan tick lokal, gambar state, dan perbarui HUD dan layar hasil. */
  frame(timeMs: number): void {
    const match = this.match;
    if (match === null) {
      return;
    }
    const ticks = this.pacer.advance(timeMs);
    const reconnecting = this.deps.online.isReconnecting;
    this.reconnectNotice.hidden = !reconnecting;
    // Selama menyambung ulang tidak ada input yang bisa sampai ke server, jadi karakter
    // sendiri juga tidak ditebak maju supaya tidak berjalan sendirian lalu ditarik balik.
    for (let i = 0; i < ticks && !reconnecting; i++) {
      this.runLocalTick(match, timeMs);
    }
    const sample = match.frame(timeMs);
    const { view, audio, hud, banner } = this.deps;
    view.applyEvents(sample.events);
    audio.handleEvents(sample.events, sample.current);
    this.trackRoundEnd(sample.events, timeMs);
    this.showHazardWarnings(sample.events, timeMs);
    hud.update(sample.current);
    hud.setPing(this.deps.online.pingMs);
    banner.update(timeMs);
    this.updateResult(match, sample.current.result, timeMs);
    const drawn = this.withPrediction(match, sample);
    view.draw(sample.previous, drawn.current, sample.alpha, timeMs, drawn.predicted);
    this.updateDebugPanel(timeMs);
  }

  /** Keluar dari ronde online: sembunyikan HUD, banner, dan layar hasil. */
  stop(): void {
    this.match = null;
    this.predictor = null;
    this.debugPanel?.setVisible(false);
    this.reconnectNotice.hidden = true;
    this.deps.hud.setVisible(false);
    this.deps.banner.hide();
    this.deps.overlay.hide();
  }

  private startRound(match: OnlineMatch, timeMs: number): void {
    const { view, hud, banner, overlay, keyboard } = this.deps;
    this.match = match;
    this.predictor = new Predictor(match.you, match.latestState);
    this.roundEndedAtMs = null;
    this.roundOverAtMs = null;
    this.pacer.reset();
    keyboard.clearPresses();
    this.debugPanel?.setVisible(true);
    overlay.hide();

    const state = match.latestState;
    view.showMatch(state, buildAppearances(match), match.seed);
    const mapName = mapConfigById(state.map.id).name;
    const isThr = state.mode === "thr";
    const place = isThr ? `${mapName}  |  THR` : mapName;
    hud.setVisible(true);
    hud.startOnlineRound(
      `${roundLabel(match.series)}  |  ${place}`,
      match.you,
      (id) => match.nameOf(id),
      match.series.wins,
      (id) => match.noteOf(id),
    );
    if (state.phase === "ended") {
      // Masuk lagi saat jeda antar ronde: event roundEnded sudah lewat, jadi layar hasil
      // langsung ditampilkan tanpa menunggu animasi gosong.
      this.roundEndedAtMs = timeMs - RESULT_DELAY_MS;
    }
    // Banner nama peta hanya di awal ronde, bukan saat masuk lagi di tengah ronde.
    if (state.tick < TICKS_PER_SECOND) {
      const hazard = state.hazard;
      const subtitle = [isThr ? THR_INTRO : "", hazard === null ? "" : HAZARD_TEXT[hazard.kind].intro]
        .filter((text) => text !== "")
        .join(". ");
      banner.show(mapName, subtitle, timeMs, BANNER_MS);
    }
  }

  /**
   * Satu tick lokal: baca keyboard, kirim input bernomor ke server, dan gerakkan karakter
   * sendiri lewat prediksi. Setelah ronde selesai tidak ada yang dikirim, karena server
   * tidak lagi menggerakkan pemain.
   */
  private runLocalTick(match: OnlineMatch, timeMs: number): void {
    const input = combineKeyboardInputs(this.deps.keyboard.getInputs());
    const world = match.latestState;
    if (world.phase === "ended") {
      return;
    }
    const seq = this.nextSeq;
    this.nextSeq += 1;
    this.deps.online.sendInput(seq, input);
    this.predictor?.step(seq, input.move, input.bomb, world, timeMs);
  }

  /**
   * Menambahkan prediksi ke state yang akan digambar: posisi karakter sendiri dan mercon
   * sementara yang belum dikonfirmasi server.
   */
  private withPrediction(match: OnlineMatch, sample: SnapshotSample): DrawFrame {
    const predictor = this.predictor;
    const rendered = sample.current.players.find((player) => player.id === match.you);
    if (predictor === null || rendered === undefined) {
      return { current: sample.current, predicted: null };
    }
    const ghosts = predictor.ghostBombs(sample.current);
    const current = ghosts.length === 0 ? sample.current : { ...sample.current, bombs: [...sample.current.bombs, ...ghosts] };
    return { current, predicted: predictor.playerFrame(rendered, this.pacer.alpha) };
  }

  private updateDebugPanel(timeMs: number): void {
    const predictor = this.predictor;
    if (this.debugPanel === null || predictor === null) {
      return;
    }
    this.debugPanel.update(
      { latencyMs: predictor.latencyMs, pendingInputs: predictor.pendingCount, corrections: predictor.corrections },
      timeMs,
    );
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
