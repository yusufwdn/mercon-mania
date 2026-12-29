import { TICKS_PER_SECOND, TILE_UNITS, type BlastType, type GameMode, type GameState, type PlayerState } from "@mercon-mania/game";
import { pingLevel } from "../net/PingMeter";
import { colorToCss, PLAYER_COLORS } from "../render/palette";
import { DIFFICULTY_LABELS, type RoundSettings } from "../settings/roundSettings";
import { playerLabel, type PlayerNamer } from "./labels";
import { PlayerList } from "./PlayerList";
import { buildPlayerListRows, type PlayerListContext } from "./playerListRows";

/** Kotak statistik satu pemain di HUD: elemen DOM dan id pemain yang ditampilkannya. */
interface PlayerStatsBox {
  element: HTMLElement;
  playerId: number;
}

/** Nama pemain di HUD mode lokal: cukup nomor slot ("P3"), warnanya sudah membedakan. */
const slotName: PlayerNamer = (playerId) => `P${playerId + 1}`;

/**
 * Tampilan selama ronde:
 * - bar atas: judul dan nomor ronde, sisa waktu, statistik pemain di perangkat ini (P1,
 *   dan P2 kalau main berdua), dan ping ke server (hanya ronde online).
 * - list pemain di samping arena (PlayerList): siapa yang masih hidup, atau di mode THR
 *   siapa yang memegang amplop terbanyak.
 *
 * Dibuat sekali dari main.ts. update() dipanggil setiap frame, tetapi teks di DOM hanya
 * diubah kalau isinya berubah. Mengubah DOM 60 kali per detik padahal isinya sama hanya
 * membuat browser menghitung ulang tata letak dengan sia-sia.
 */
export class Hud {
  private readonly round: HTMLElement;
  private readonly timer: HTMLElement;
  private readonly statsGroup: HTMLElement;
  private readonly ping: HTMLElement;
  private readonly playerList: PlayerList;
  private listContext: PlayerListContext = { nameOf: slotName, localIds: [], wins: [] };
  private playerStats: PlayerStatsBox[] = [];
  private nameOf: PlayerNamer = slotName;
  private readonly help: HTMLElement;
  private readonly bar: HTMLElement;
  /** Bagian bantuan yang berubah per ronde (tombol, bot, seed), tanpa keterangan suara. */
  private helpText = "";
  private effectsOn = true;
  private musicOn = true;

  /** Input: elemen bar HUD, elemen teks bantuan di bawah, dan elemen panel list pemain. */
  constructor(bar: HTMLElement, help: HTMLElement, list: HTMLElement) {
    bar.replaceChildren();
    const title = document.createElement("b");
    title.textContent = "MERCON MANIA";
    this.round = createSpan("hud-round");
    const titleGroup = createSpan("hud-title");
    titleGroup.append(title, this.round);
    this.timer = createSpan("hud-timer");
    this.statsGroup = createSpan("hud-players");
    this.ping = createSpan("hud-ping");
    this.ping.hidden = true;
    const right = createSpan("hud-right");
    right.append(this.statsGroup, this.ping);
    bar.append(titleGroup, this.timer, right);
    this.help = help;
    this.bar = bar;
    this.playerList = new PlayerList(list);
  }

  /**
   * Menyiapkan HUD untuk ronde baru: nama ronde (misalnya "Ronde 2 dari 3"), kotak
   * statistik untuk setiap pemain keyboard, list pemain, dan teks bantuan berisi tombol,
   * jumlah dan level bot, dan seed ronde. Dipanggil main.ts setiap ronde dimulai, karena
   * jumlah pemain keyboard bisa berubah lewat layar Atur ronde.
   * `wins`: skor rangkaian sebelum ronde ini (wins[i] untuk pemain id i), kosong kalau
   * tidak ada rangkaian.
   */
  startRound(seed: number, settings: RoundSettings, roundText: string, wins: readonly number[]): void {
    const playerIds = Array.from({ length: settings.humanCount }, (_, index) => index);
    this.setPlayers(roundText, playerIds, slotName);
    this.listContext = {
      nameOf: (playerId) => playerLabel(playerId, settings.humanCount),
      localIds: playerIds,
      wins,
    };
    this.playerList.reset();
    this.setPing(null);
    this.ping.hidden = true;

    const parts = ["P1: W A S D + Spasi"];
    if (settings.humanCount >= 2) {
      parts.push("P2: panah + Enter");
    }
    const botCount = settings.playerCount - settings.humanCount;
    if (botCount > 0) {
      parts.push(`${botCount} bot ${DIFFICULTY_LABELS[settings.botDifficulty]}`);
    }
    parts.push("V = kamera", "R = peta baru", "Esc = menu", `seed ${seed}`);
    this.helpText = parts.join("  |  ");
    this.renderHelp();
  }

  /**
   * Menyiapkan HUD untuk ronde online: satu kotak statistik untuk pemain di perangkat ini
   * (`you`), nama dari lobby, list pemain dengan skor rangkaian `wins` dan keterangan
   * `noteOf` (misalnya "terputus"), kotak ping, dan teks bantuan tanpa tombol R (peta
   * diganti server).
   */
  startOnlineRound(
    roundText: string,
    you: number,
    nameOf: PlayerNamer,
    wins: readonly number[],
    noteOf: (playerId: number) => string,
  ): void {
    this.setPlayers(roundText, [you], nameOf);
    this.listContext = { nameOf, localIds: [you], wins, noteOf };
    this.playerList.reset();
    this.ping.hidden = false;
    this.helpText = "W A S D atau panah + Spasi atau Enter  |  V = kamera  |  Esc = keluar room";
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
    this.playerList.setVisible(visible);
  }

  /**
   * Menampilkan ping ke server, misalnya "Ping 48 ms" berwarna hijau. null = belum ada
   * ukuran ("Ping --"). Dipanggil OnlineRoundController setiap frame selama ronde online.
   */
  setPing(pingMs: number | null): void {
    setText(this.ping, pingMs === null ? "Ping --" : `Ping ${pingMs} ms`);
    const level = pingMs === null ? "" : pingLevel(pingMs);
    if (this.ping.dataset["level"] !== level) {
      this.ping.dataset["level"] = level;
    }
  }

  /** Mencatat keadaan efek suara dan musik lalu menampilkannya di teks bantuan. Dipanggil dari AudioDirector. */
  setAudioState(effectsOn: boolean, musicOn: boolean): void {
    this.effectsOn = effectsOn;
    this.musicOn = musicOn;
    this.renderHelp();
  }

  /** Contoh: "WASD + Spasi  |  M = efek  |  N = musik (mati)". */
  private renderHelp(): void {
    const sound = `${audioKeyHint("M = efek", this.effectsOn)}  |  ${audioKeyHint("N = musik", this.musicOn)}`;
    this.help.textContent = this.helpText === "" ? sound : `${this.helpText}  |  ${sound}`;
  }

  /** Menyamakan isi HUD dan list pemain dengan state terbaru. */
  update(state: GameState): void {
    setText(this.timer, state.phase === "ended" ? "Selesai" : formatTimeLeft(state));
    this.playerList.render(buildPlayerListRows(state, this.listContext));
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

/** Nama pendek jenis mercon di HUD. Bentuk plus (bawaan) tidak ditulis. */
const BLAST_TYPE_LABELS: Readonly<Record<BlastType, string>> = {
  plus: "",
  roket: "Roket",
  kincir: "Kincir",
  tembus: "Tembus",
};

/**
 * Ringkasan satu pemain. Kecepatan diubah kembali ke petak per detik:
 * 100 unit/tick x 60 / 1200 = 5. Di mode THR jumlah amplop ditulis paling depan, dan
 * pemain gosong menampilkan hitung mundur muncul kembali (riseTicks 100 -> "muncul 2").
 * Jenis mercon ditulis paling belakang, contoh "P1  Api 3  Mercon 2  Lari 5  Roket".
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
  const blast = player.blastType === "plus" ? "" : `  ${BLAST_TYPE_LABELS[player.blastType]}`;
  return `${label}  Api ${player.bombRange}  Mercon ${player.bombCapacity}  Lari ${speed}${kick}${blast}`;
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

/** Petunjuk satu tombol suara, diberi "(mati)" kalau saklarnya mati. */
function audioKeyHint(text: string, on: boolean): string {
  return on ? text : `${text} (mati)`;
}
