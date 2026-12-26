import { TICKS_PER_SECOND, TILE_UNITS, type GameState, type PlayerState } from "@mercon-mania/game";
import { colorToCss, PLAYER_COLORS } from "../render/palette";
import { DIFFICULTY_LABELS, type LocalOptions } from "../urlOptions";

/**
 * Bar informasi di atas layar: judul, sisa waktu, jumlah pemain hidup, dan statistik
 * pemain keyboard (P1, dan P2 kalau main berdua).
 *
 * Dibuat sekali dari main.ts. update() dipanggil setiap frame, tetapi teks di DOM hanya
 * diubah kalau isinya berubah. Mengubah DOM 60 kali per detik padahal isinya sama hanya
 * membuat browser menghitung ulang tata letak dengan sia-sia.
 */
export class Hud {
  private readonly timer: HTMLElement;
  private readonly alive: HTMLElement;
  private readonly playerStats: HTMLElement[];
  private readonly help: HTMLElement;
  private readonly bar: HTMLElement;
  /** Bagian bantuan yang berubah per ronde (tombol, bot, seed), tanpa keterangan suara. */
  private helpText = "";
  private muted = false;

  /**
   * Input: elemen bar HUD, elemen teks bantuan di bawah, dan jumlah pemain keyboard yang
   * statistiknya ditampilkan.
   */
  constructor(bar: HTMLElement, help: HTMLElement, keyboardPlayers: number) {
    bar.replaceChildren();
    const title = document.createElement("b");
    title.textContent = "MERCON MANIA";
    this.timer = createSpan("hud-timer");
    this.alive = createSpan("hud-alive");
    this.playerStats = [];
    for (let index = 0; index < keyboardPlayers; index++) {
      const stats = createSpan("hud-player");
      stats.style.borderColor = colorToCss(PLAYER_COLORS[index] ?? 0xffffff);
      this.playerStats.push(stats);
    }
    const statsGroup = createSpan("hud-players");
    statsGroup.append(...this.playerStats);
    bar.append(title, this.timer, this.alive, statsGroup);
    this.help = help;
    this.bar = bar;
  }

  /**
   * Menampilkan petunjuk tombol, jumlah dan level bot, dan seed ronde. Dipanggil saat
   * ronde baru dimulai. Keterangan tombol M ditambahkan renderHelp() di belakangnya.
   */
  showHelp(seed: number, options: LocalOptions): void {
    const parts = ["P1: W A S D + Spasi"];
    if (options.humanCount >= 2) {
      parts.push("P2: panah + Enter");
    }
    const botCount = options.playerCount - options.humanCount;
    if (botCount > 0) {
      parts.push(`${botCount} bot ${DIFFICULTY_LABELS[options.botDifficulty]}`);
    }
    parts.push("R = peta baru", "Esc = menu", `seed ${seed}`);
    this.helpText = parts.join("  |  ");
    this.renderHelp();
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
    const aliveCount = state.players.filter((player) => player.status === "alive").length;
    setText(this.alive, `Hidup ${aliveCount}/${state.players.length}`);
    this.playerStats.forEach((element, index) => {
      const player = state.players[index];
      setText(element, player === undefined ? "" : describePlayer(player));
    });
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

/**
 * Ringkasan satu pemain. Kecepatan diubah kembali ke petak per detik:
 * 100 unit/tick x 60 / 1200 = 5.
 */
function describePlayer(player: PlayerState): string {
  const label = `P${player.id + 1}`;
  if (player.status === "burned") {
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
