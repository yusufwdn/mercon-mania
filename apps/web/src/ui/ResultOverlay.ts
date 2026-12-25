import type { RoundResult } from "@mercon-mania/game";
import { colorToCss, PLAYER_COLORS } from "../render/palette";
import { playerLabel } from "./labels";

/** Tombol untuk lanjut ke ronde berikutnya: tombol mercon P1 dan P2. */
const CONTINUE_KEYS = new Set(["Space", "Enter"]);

/**
 * Layar hasil ronde: lapisan HTML di atas canvas berisi siapa yang menang dan petunjuk
 * lanjut ke ronde berikutnya.
 *
 * Dibuat sekali dari main.ts. Kelas ini hanya mencatat bahwa pemain minta lanjut
 * (continueRequested); main.ts yang memutuskan kapan ronde baru dibuat, yaitu di awal
 * frame berikutnya. Dengan begitu urutan pendaftaran listener keyboard tidak
 * memengaruhi hasil.
 */
export class ResultOverlay {
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private visible = false;
  private continueRequested = false;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "result";
    this.root.hidden = true;
    this.title = document.createElement("h1");
    const hint = document.createElement("p");
    hint.textContent = "Spasi atau Enter: ronde berikutnya  |  Esc: menu";
    this.root.append(this.title, hint);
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
   * Menampilkan hasil ronde. humanCount dipakai untuk menandai pemenang bot,
   * misalnya "P3 (bot) menang!".
   */
  show(result: RoundResult, humanCount: number): void {
    const { text, color } = describeResult(result, humanCount);
    this.title.textContent = text;
    this.title.style.color = color;
    this.root.hidden = false;
    this.visible = true;
    this.continueRequested = false;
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
        color: colorToCss(PLAYER_COLORS[result.winnerId] ?? 0xffd166),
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
