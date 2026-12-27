import { colorToCss, PLAYER_COLORS } from "../render/palette";
import type { PlayerListRow } from "./playerListRows";

/** Elemen DOM satu baris, disimpan supaya bisa dipakai ulang setiap frame. */
interface RowElements {
  root: HTMLElement;
  name: HTMLElement;
  detail: HTMLElement;
  envelopes: HTMLElement;
  wins: HTMLElement;
  /** Jumlah bulatan menang yang sedang digambar, supaya tidak digambar ulang setiap frame. */
  shownWins: number;
}

/**
 * Panel list pemain di samping arena: nama, status (gosong, pocong, muncul kembali),
 * amplop di mode THR, dan bulatan menang di rangkaian ronde.
 *
 * Dimiliki Hud. Isinya disusun buildPlayerListRows() (playerListRows.ts); kelas ini hanya
 * menyamakan DOM dengan baris itu. Seperti Hud, DOM hanya diubah kalau isinya berubah:
 * elemen baris dipakai ulang per pemain, dan urutannya baru disusun ulang kalau urutan
 * pemain berubah (di mode THR, saat peringkat amplop bergeser).
 */
export class PlayerList {
  private rows = new Map<number, RowElements>();
  /** Urutan id pemain yang sedang tampil, misalnya "1,0,2". */
  private shownOrder = "";

  /** Input: elemen panel (#player-list di index.html). */
  constructor(private readonly root: HTMLElement) {}

  /** Mengosongkan panel untuk ronde baru, karena jumlah dan nama pemain bisa berbeda. */
  reset(): void {
    this.rows.clear();
    this.shownOrder = "";
    this.root.replaceChildren();
  }

  /** Menampilkan atau menyembunyikan panel, bersama HUD. */
  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  /** Menyamakan panel dengan baris terbaru. Dipanggil Hud.update() setiap frame. */
  render(rows: readonly PlayerListRow[]): void {
    const elements = rows.map((row) => this.elementsFor(row));
    const order = rows.map((row) => row.playerId).join(",");
    if (order !== this.shownOrder) {
      this.root.replaceChildren(...elements.map((element) => element.root));
      this.shownOrder = order;
    }
    rows.forEach((row, index) => {
      const element = elements[index];
      if (element !== undefined) {
        updateRow(element, row);
      }
    });
  }

  /** Elemen baris untuk satu pemain, dibuat saat pertama kali dibutuhkan. */
  private elementsFor(row: PlayerListRow): RowElements {
    const existing = this.rows.get(row.playerId);
    if (existing !== undefined) {
      return existing;
    }
    const root = document.createElement("div");
    root.className = "player-row";
    root.style.borderLeftColor = colorToCss(PLAYER_COLORS[row.playerId] ?? 0xffffff);
    const name = createSpan("player-row-name");
    const detail = createSpan("player-row-detail");
    const envelopes = createSpan("player-row-envelopes");
    const wins = createSpan("player-row-wins");
    root.append(name, detail, envelopes, wins);
    const created = { root, name, detail, envelopes, wins, shownWins: -1 };
    this.rows.set(row.playerId, created);
    return created;
  }
}

/** Mengisi satu baris. Teks dan kelas hanya disentuh kalau berubah. */
function updateRow(element: RowElements, row: PlayerListRow): void {
  setText(element.name, row.name);
  setText(element.detail, row.detail);
  setText(element.envelopes, row.envelopes === null ? "" : String(row.envelopes));
  element.envelopes.hidden = row.envelopes === null;
  element.root.classList.toggle("is-out", row.status !== "alive");
  element.root.classList.toggle("is-local", row.isLocal);
  if (element.shownWins !== row.wins) {
    element.wins.replaceChildren(...Array.from({ length: row.wins }, () => createSpan("player-row-pip")));
    element.shownWins = row.wins;
  }
}

function createSpan(className: string): HTMLElement {
  const span = document.createElement("span");
  span.className = className;
  return span;
}

function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) {
    element.textContent = text;
  }
}
