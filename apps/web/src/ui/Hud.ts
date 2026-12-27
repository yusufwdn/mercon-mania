import { TICKS_PER_SECOND, TILE_UNITS, type GameMode, type GameState, type PlayerState } from "@mercon-mania/game";
import { colorToCss, PLAYER_COLORS } from "../render/palette";
import { DIFFICULTY_LABELS, type RoundSettings } from "../settings/roundSettings";
import type { PlayerNamer } from "./labels";

/** Kotak statistik satu pemain di HUD: elemen DOM dan id pemain yang ditampilkannya. */
interface PlayerStatsBox {
  element: HTMLElement;
  playerId: number;
}

/** Nama pemain di HUD mode lokal: cukup nomor slot ("P3"), warnanya sudah membedakan. */
const slotName: PlayerNamer = (playerId) => `P${playerId + 1}`;

/**
 * Bar informasi di atas layar: judul dan nomor ronde, sisa waktu, jumlah pemain hidup
 * (di mode THR: pemegang amplop terbanyak), dan statistik pemain keyboard (P1, dan P2
 * kalau main berdua).
 *
 * Dibuat sekali dari main.ts. update() dipanggil setiap frame, tetapi teks di DOM hanya
 * diubah kalau isinya berubah. Mengubah DOM 60 kali per detik padahal isinya sama hanya
 * membuat browser menghitung ulang tata letak dengan sia-sia.
 */
export class Hud {
  private readonly round: HTMLElement;
  private readonly timer: HTMLElement;
  private readonly alive: HTMLElement;
  private readonly statsGroup: HTMLElement;
  private playerStats: PlayerStatsBox[] = [];
  private nameOf: PlayerNamer = slotName;
  private readonly help: HTMLElement;
  private readonly bar: HTMLElement;
  /** Bagian bantuan yang berubah per ronde (tombol, bot, seed), tanpa keterangan suara. */
  private helpText = "";
  private muted = false;

  /** Input: elemen bar HUD dan elemen teks bantuan di bawah. */
  constructor(bar: HTMLElement, help: HTMLElement) {
    bar.replaceChildren();
    const title = document.createElement("b");
    title.textContent = "MERCON MANIA";
    this.round = createSpan("hud-round");
    const titleGroup = createSpan("hud-title");
    titleGroup.append(title, this.round);
    this.timer = createSpan("hud-timer");
    this.alive = createSpan("hud-alive");
    this.statsGroup = createSpan("hud-players");
    bar.append(titleGroup, this.timer, this.alive, this.statsGroup);
    this.help = help;
    this.bar = bar;
  }

  /**
   * Menyiapkan HUD untuk ronde baru: nama ronde (misalnya "Ronde 2 dari 3"), kotak
   * statistik untuk setiap pemain keyboard, dan teks bantuan berisi tombol, jumlah dan
   * level bot, dan seed ronde. Dipanggil main.ts setiap ronde dimulai, karena jumlah
   * pemain keyboard bisa berubah lewat layar Atur ronde.
   */
  startRound(seed: number, settings: RoundSettings, roundText: string): void {
    const playerIds = Array.from({ length: settings.humanCount }, (_, index) => index);
    this.setPlayers(roundText, playerIds, slotName);

    const parts = ["P1: W A S D + Spasi"];
    if (settings.humanCount >= 2) {
      parts.push("P2: panah + Enter");
    }
    const botCount = settings.playerCount - settings.humanCount;
    if (botCount > 0) {
      parts.push(`${botCount} bot ${DIFFICULTY_LABELS[settings.botDifficulty]}`);
    }
    parts.push("R = peta baru", "Esc = menu", `seed ${seed}`);
    this.helpText = parts.join("  |  ");
    this.renderHelp();
  }

  /**
   * Menyiapkan HUD untuk ronde online: satu kotak statistik untuk pemain di perangkat ini
   * (`you`), nama dari lobby, dan teks bantuan tanpa tombol R (peta diganti server).
   */
  startOnlineRound(roundText: string, you: number, nameOf: PlayerNamer): void {
    this.setPlayers(roundText, [you], nameOf);
    this.helpText = "W A S D atau panah + Spasi atau Enter  |  Esc = keluar room";
    this.renderHelp();
  }

  private setPlayers(roundText: string, playerIds: readonly number[], nameOf: PlayerNamer): void {
    setText(this.round, roundText);
    this.nameOf = nameOf;
    this.playerStats = playerIds.map((playerId) => {
      const element = createSpan("hud-player");
      element.style.borderColor = colorToCss(PLAYER_COLORS[playerId] ?? 0xffffff);
      return { element, playerId };
    });
    this.statsGroup.replaceChildren(...this.playerStats.map((box) => box.element));
  }

  /**
   * Menampilkan atau menyembunyikan HUD dan teks bantuan. Disembunyikan di layar judul dan
   * kustomisasi, karena arena di belakangnya hanya berisi bot.
   */
  setVisible(visible: boolean): void {
    this.bar.hidden = !visible;
    this.help.hidden = !visible;
  }

  /** Mencatat keadaan mute dan menampilkannya di teks bantuan. Dipanggil dari AudioDirector. */
  setMuted(muted: boolean): void {
    this.muted = muted;
    this.renderHelp();
  }

  private renderHelp(): void {
    const sound = this.muted ? "M = suara (mati)" : "M = suara";
    this.help.textContent = this.helpText === "" ? sound : `${this.helpText}  |  ${sound}`;
  }

  /** Menyamakan isi HUD dengan state terbaru. */
  update(state: GameState): void {
    setText(this.timer, state.phase === "ended" ? "Selesai" : formatTimeLeft(state));
    setText(this.alive, state.mode === "thr" ? describeLeader(state, this.nameOf) : describeAlive(state));
    for (const box of this.playerStats) {
      const player = state.players[box.playerId];
      setText(box.element, player === undefined ? "" : describePlayer(player, state.mode, this.nameOf));
    }
  }
}

/**
 * Sisa waktu dalam format m:ss, dibulatkan ke atas supaya "0:00" baru muncul tepat saat
 * waktu habis. Contoh: sisa 10799 tick = 179,98 detik -> 180 -> "3:00".
 */
function formatTimeLeft(state: GameState): string {
  const ticksLeft = Math.max(0, state.timeLimitTicks - state.tick);
  const secondsLeft = Math.ceil(ticksLeft / TICKS_PER_SECOND);
  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Jumlah pemain hidup, misalnya "Hidup 5/8". */
function describeAlive(state: GameState): string {
  const aliveCount = state.players.filter((player) => player.status === "alive").length;
  return `Hidup ${aliveCount}/${state.players.length}`;
}

/**
 * Pemegang amplop terbanyak di mode THR, misalnya "Terbanyak P3: 12" atau "Terbanyak P1,
 * P4: 5" kalau seri. Sebelum ada yang punya amplop: "Belum ada amplop".
 */
function describeLeader(state: GameState, nameOf: PlayerNamer): string {
  const best = Math.max(0, ...state.players.map((player) => player.envelopes));
  if (best === 0) {
    return "Belum ada amplop";
  }
  const leaders = state.players.filter((player) => player.envelopes === best).map((player) => nameOf(player.id));
  return `Terbanyak ${leaders.join(", ")}: ${best}`;
}

/**
 * Ringkasan satu pemain. Kecepatan diubah kembali ke petak per detik:
 * 100 unit/tick x 60 / 1200 = 5. Di mode THR jumlah amplop ditulis paling depan, dan
 * pemain gosong menampilkan hitung mundur muncul kembali (riseTicks 100 -> "muncul 2").
 */
function describePlayer(player: PlayerState, mode: GameMode, nameOf: PlayerNamer): string {
  const name = nameOf(player.id);
  const label = mode === "thr" ? `${name}  Amplop ${player.envelopes}` : name;
  if (player.status === "burned") {
    if (mode === "thr") {
      return `${label}  gosong, muncul ${Math.ceil(player.riseTicks / TICKS_PER_SECOND)}`;
    }
    return `${label} gosong`;
  }
  if (player.status === "pocong") {
    return `${label} pocong`;
  }
  const speed = (player.speed * TICKS_PER_SECOND) / TILE_UNITS;
  const kick = player.canKick ? "  Tendang" : "";
  return `${label}  Api ${player.bombRange}  Mercon ${player.bombCapacity}  Lari ${speed}${kick}`;
}

function createSpan(className: string): HTMLElement {
  const span = document.createElement("span");
  span.className = className;
  return span;
}

/** Mengubah teks hanya kalau berbeda, supaya DOM tidak disentuh setiap frame. */
function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) {
    element.textContent = text;
  }
}
