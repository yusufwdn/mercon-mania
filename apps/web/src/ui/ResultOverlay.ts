import { seriesChampion, winsNeeded, type RoundResult, type SeriesState } from "@mercon-mania/game";
import { colorToCss, PLAYER_COLORS } from "../render/palette";
import type { PlayerNamer } from "./labels";

/** Tombol untuk lanjut ke ronde berikutnya: tombol mercon P1 dan P2. */
const CONTINUE_KEYS = new Set(["Space", "Enter"]);

/**
 * Layar hasil ronde: lapisan HTML di atas canvas berisi satu panel dengan siapa yang
 * menang, papan skor (bulatan terisi = ronde yang dimenangkan), dan petunjuk lanjut.
 *
 * Judul sengaja pendek ("Waktu habis!", "P2 (bot) menang!") dan rinciannya di baris
 * kedua ("Seri: P2 (bot), P3 (bot), P4 (bot)."). Judul memakai huruf besar, jadi kalimat
 * panjang di judul melebar sampai pinggir layar. Kalau ronde ini menentukan juara,
 * judulnya jadi "P1 juara!" dan hasil rondenya pindah ke baris kedua.
 *
 * Dibuat sekali dari main.ts. Kelas ini hanya mencatat bahwa pemain minta lanjut
 * (continueRequested); main.ts yang memutuskan kapan ronde baru dibuat, yaitu di awal
 * frame berikutnya. Dengan begitu urutan pendaftaran listener keyboard tidak
 * memengaruhi hasil.
 */
export class ResultOverlay {
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly subtitle: HTMLElement;
  private readonly standings: HTMLElement;
  private readonly hint: HTMLElement;
  private visible = false;
  private continueRequested = false;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "result";
    this.root.hidden = true;
    const card = document.createElement("div");
    card.className = "result-card";
    this.title = document.createElement("h1");
    this.detail = document.createElement("p");
    this.detail.className = "result-detail";
    this.subtitle = document.createElement("p");
    this.subtitle.className = "result-subtitle";
    this.standings = document.createElement("div");
    this.standings.className = "result-standings";
    this.hint = document.createElement("p");
    this.hint.className = "result-hint";
    card.append(this.title, this.detail, this.subtitle, this.standings, this.hint);
    this.root.append(card);
    parent.append(this.root);

    window.addEventListener("keydown", (event) => {
      if (this.visible && !event.repeat && CONTINUE_KEYS.has(event.code)) {
        this.continueRequested = true;
      }
    });
    this.root.addEventListener("click", () => {
      this.continueRequested = true;
    });
  }

  get isVisible(): boolean {
    return this.visible;
  }

  /**
   * Menampilkan hasil ronde dan skor. `series` adalah skor SETELAH ronde ini dicatat.
   * `nameOf` memberi nama setiap pemain ("P3 (bot)" di lokal, nama lobby di online), dan
   * `hint` adalah baris petunjuk di bawah, misalnya "Spasi atau Enter: ronde 2 dari 3".
   */
  show(result: RoundResult, series: SeriesState, nameOf: PlayerNamer, hint: string): void {
    const round = describeResult(result, nameOf);
    const champion = seriesChampion(series);
    const tally = envelopeTally(result, nameOf);
    if (champion === null) {
      this.setTitle(round.title, round.color);
      this.detail.textContent = round.detail;
    } else {
      this.setTitle(`${nameOf(champion)} juara!`, playerColor(champion));
      this.detail.textContent = round.detail === "" ? round.title : `${round.title} ${round.detail}`;
    }
    this.subtitle.textContent = tally;
    this.detail.hidden = this.detail.textContent === "";
    this.subtitle.hidden = tally === "";
    this.hint.textContent = hint;
    this.renderStandings(series, nameOf, champion);
    this.root.hidden = false;
    this.visible = true;
    this.continueRequested = false;
  }

  /** Mengganti baris petunjuk saja, misalnya hitung mundur ronde berikutnya di mode online. */
  setHint(hint: string): void {
    this.hint.textContent = hint;
  }

  private setTitle(text: string, color: string): void {
    this.title.textContent = text;
    this.title.style.color = color;
  }

  /**
   * Papan skor: satu baris per pemain, urut id. Jumlah bulatan = kemenangan yang
   * dibutuhkan untuk juara (lebih banyak kalau ada yang menang lebih dari itu di ronde
   * penentuan). Juara diberi kelas "champion".
   */
  private renderStandings(series: SeriesState, nameOf: PlayerNamer, champion: number | null): void {
    const pipCount = Math.max(winsNeeded(series.totalRounds), ...series.wins);
    const rows = series.wins.map((wins, playerId) => {
      const row = document.createElement("div");
      row.className = playerId === champion ? "result-row champion" : "result-row";
      const name = document.createElement("span");
      name.className = "result-name";
      name.textContent = nameOf(playerId);
      name.style.borderColor = playerColor(playerId);
      const pips = document.createElement("span");
      for (let i = 0; i < pipCount; i++) {
        const pip = document.createElement("span");
        pip.className = i < wins ? "result-pip won" : "result-pip";
        pips.append(pip);
      }
      row.append(name, pips);
      return row;
    });
    this.standings.replaceChildren(...rows);
  }

  hide(): void {
    this.root.hidden = true;
    this.visible = false;
    this.continueRequested = false;
  }

  /**
   * true kalau pemain menekan tombol lanjut sejak panggilan terakhir. Memanggil fungsi ini
   * mengosongkan tanda tersebut.
   */
  takeContinueRequest(): boolean {
    const requested = this.continueRequested;
    this.continueRequested = false;
    return requested;
  }
}

/**
 * Judul pendek, baris rincian (boleh kosong), dan warna judul untuk satu hasil ronde.
 * Dibuat describeResult dan dibaca show().
 */
interface ResultText {
  title: string;
  detail: string;
  color: string;
}

/**
 * Teks hasil untuk setiap jenis hasil. Contoh waktu habis dengan tiga yang selamat:
 * { title: "Waktu habis!", detail: "Seri: P2 (bot), P3 (bot), P4 (bot)." }.
 */
function describeResult(result: RoundResult, nameOf: PlayerNamer): ResultText {
  switch (result.reason) {
    case "lastStanding":
      return {
        title: `${nameOf(result.winnerId)} menang!`,
        detail: "",
        color: playerColor(result.winnerId),
      };
    case "allBurned":
      return { title: "Seri!", detail: "Semua gosong.", color: "#ffd166" };
    case "timeUp": {
      const names = result.survivorIds.map((id) => nameOf(id)).join(", ");
      const detail = result.survivorIds.length === 1 ? `${names} bertahan sampai akhir.` : `Seri: ${names}.`;
      return { title: "Waktu habis!", detail, color: "#ffd166" };
    }
    case "mostEnvelopes":
      return describeEnvelopeResult(result.leaderIds, result.envelopes, nameOf);
  }
}

/**
 * Teks hasil mode THR. Contoh: pemimpin [2] dengan 14 amplop -> "P3 (bot) menang!" dan
 * "14 amplop"; pemimpin [0, 2] dengan 9 -> "Seri!" dan "P1, P3 (bot) sama-sama 9 amplop."
 */
function describeEnvelopeResult(
  leaderIds: readonly number[],
  envelopes: readonly number[],
  nameOf: PlayerNamer,
): ResultText {
  const best = Math.max(0, ...envelopes);
  const winner = leaderIds.length === 1 ? leaderIds[0] : undefined;
  if (winner !== undefined) {
    return { title: `${nameOf(winner)} menang!`, detail: `${best} amplop`, color: playerColor(winner) };
  }
  if (best === 0) {
    return { title: "Seri!", detail: "Tidak ada yang dapat amplop.", color: "#ffd166" };
  }
  const names = leaderIds.map((id) => nameOf(id)).join(", ");
  return { title: "Seri!", detail: `${names} sama-sama ${best} amplop.`, color: "#ffd166" };
}

/**
 * Perolehan amplop semua pemain di mode THR, urut dari yang terbanyak, misalnya
 * "Amplop: P3 (bot) 14, P1 9, P2 (bot) 3". String kosong untuk hasil mode lain.
 */
function envelopeTally(result: RoundResult, nameOf: PlayerNamer): string {
  if (result.reason !== "mostEnvelopes") {
    return "";
  }
  const entries = result.envelopes
    .map((count, playerId) => ({ count, playerId }))
    .sort((a, b) => b.count - a.count || a.playerId - b.playerId);
  return `Amplop: ${entries.map((entry) => `${nameOf(entry.playerId)} ${entry.count}`).join(", ")}`;
}

/** Warna slot pemain dalam format CSS, sama dengan cincin di bawah kakinya. */
function playerColor(playerId: number): string {
  return colorToCss(PLAYER_COLORS[playerId] ?? 0xffd166);
}
