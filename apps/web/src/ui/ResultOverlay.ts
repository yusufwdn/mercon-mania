import { seriesChampion, winsNeeded, type RoundResult, type SeriesState } from "@mercon-mania/game";
import { colorToCss, PLAYER_COLORS } from "../render/palette";
import { playerLabel, roundLabel } from "./labels";

/** Tombol untuk lanjut ke ronde berikutnya: tombol mercon P1 dan P2. */
const CONTINUE_KEYS = new Set(["Space", "Enter"]);

/**
 * Layar hasil ronde: lapisan HTML di atas canvas berisi siapa yang menang, papan skor
 * (bulatan terisi = ronde yang dimenangkan), dan petunjuk lanjut. Kalau ronde ini
 * menentukan juara, judulnya jadi "P1 juara!" dan hasil rondenya pindah ke baris kedua.
 *
 * Dibuat sekali dari main.ts. Kelas ini hanya mencatat bahwa pemain minta lanjut
 * (continueRequested); main.ts yang memutuskan kapan ronde baru dibuat, yaitu di awal
 * frame berikutnya. Dengan begitu urutan pendaftaran listener keyboard tidak
 * memengaruhi hasil.
 */
export class ResultOverlay {
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly subtitle: HTMLElement;
  private readonly standings: HTMLElement;
  private readonly hint: HTMLElement;
  private visible = false;
  private continueRequested = false;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "result";
    this.root.hidden = true;
    this.title = document.createElement("h1");
    this.subtitle = document.createElement("p");
    this.subtitle.className = "result-subtitle";
    this.standings = document.createElement("div");
    this.standings.className = "result-standings";
    this.hint = document.createElement("p");
    this.root.append(this.title, this.subtitle, this.standings, this.hint);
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
   * humanCount dipakai untuk menandai bot, misalnya "P3 (bot) menang!".
   */
  show(result: RoundResult, humanCount: number, series: SeriesState): void {
    const round = describeResult(result, humanCount);
    const champion = seriesChampion(series);
    if (champion === null) {
      this.setTitle(round.text, round.color);
      this.subtitle.textContent = "";
      this.hint.textContent = `Spasi atau Enter: ${roundLabel(series).toLowerCase()}  |  Esc: menu`;
    } else {
      this.setTitle(`${playerLabel(champion, humanCount)} juara!`, playerColor(champion));
      this.subtitle.textContent = round.text;
      this.hint.textContent = "Spasi atau Enter: main lagi dari awal  |  Esc: menu";
    }
    this.renderStandings(series, humanCount, champion);
    this.root.hidden = false;
    this.visible = true;
    this.continueRequested = false;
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
  private renderStandings(series: SeriesState, humanCount: number, champion: number | null): void {
    const pipCount = Math.max(winsNeeded(series.totalRounds), ...series.wins);
    const rows = series.wins.map((wins, playerId) => {
      const row = document.createElement("div");
      row.className = playerId === champion ? "result-row champion" : "result-row";
      const name = document.createElement("span");
      name.className = "result-name";
      name.textContent = playerLabel(playerId, humanCount);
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

/** Kalimat dan warna judul untuk setiap jenis hasil. */
function describeResult(result: RoundResult, humanCount: number): { text: string; color: string } {
  switch (result.reason) {
    case "lastStanding":
      return {
        text: `${playerLabel(result.winnerId, humanCount)} menang!`,
        color: playerColor(result.winnerId),
      };
    case "allBurned":
      return { text: "Seri! Semua gosong.", color: "#ffd166" };
    case "timeUp": {
      const names = result.survivorIds.map((id) => playerLabel(id, humanCount)).join(", ");
      const text =
        result.survivorIds.length === 1
          ? `Waktu habis! ${names} bertahan sampai akhir.`
          : `Waktu habis! Seri: ${names}.`;
      return { text, color: "#ffd166" };
    }
  }
}

/** Warna slot pemain dalam format CSS, sama dengan cincin di bawah kakinya. */
function playerColor(playerId: number): string {
  return colorToCss(PLAYER_COLORS[playerId] ?? 0xffd166);
}
