import type { Direction, PlayerInput } from "@mercon-mania/game";
import { isTypingInField } from "./typing";

/**
 * Pemetaan tombol untuk satu pemain. Memakai `event.code` (posisi fisik tombol), bukan
 * `event.key`, supaya WASD tetap di tempat yang sama di layout keyboard apa pun.
 */
interface KeyBindings {
  up: string;
  down: string;
  left: string;
  right: string;
  bomb: string;
}

/**
 * Pemain 1: WASD + Spasi, pemain 2: panah + Enter
 * (docs/design/game-design.md Bagian 3).
 */
const PLAYER_BINDINGS: readonly KeyBindings[] = [
  { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD", bomb: "Space" },
  { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight", bomb: "Enter" },
];

/** Hasil pencarian tombol: milik pemain mana dan untuk aksi apa. */
type KeyAction =
  | { playerIndex: number; kind: "move"; direction: Direction }
  | { playerIndex: number; kind: "bomb" };

/**
 * Membaca keyboard dan mengubahnya menjadi PlayerInput untuk pemain lokal.
 *
 * Dibuat sekali dari main.ts. Game loop memanggil getInputs() tepat sebelum setiap tick.
 *
 * Arah: arah yang terakhir ditekan menang. Contoh: tahan kanan, lalu tekan atas -> atas.
 * Lepas atas sambil kanan masih ditahan -> kembali ke kanan.
 *
 * Mercon: setiap tekanan tombol dicatat, lalu "dipakai" oleh panggilan getInputs()
 * berikutnya. Tekanan tidak hilang walau frame itu tidak menjalankan tick, dan tidak
 * terpakai dua kali walau frame itu menjalankan beberapa tick.
 */
export class KeyboardInput {
  /** Untuk setiap pemain, arah yang sedang ditahan, urut dari yang paling lama. */
  private readonly heldDirections: Direction[][] = PLAYER_BINDINGS.map(() => []);
  /** Untuk setiap pemain, true kalau tombol mercon ditekan dan belum dipakai tick. */
  private readonly pendingBomb: boolean[] = PLAYER_BINDINGS.map(() => false);

  constructor(target: Window) {
    target.addEventListener("keydown", (event) => this.handleKeyDown(event));
    target.addEventListener("keyup", (event) => this.handleKeyUp(event));
    // Saat jendela kehilangan fokus (alt-tab), keyup tidak pernah datang. Tanpa ini,
    // pemain terus berjalan sendiri setelah kembali ke game.
    target.addEventListener("blur", () => this.releaseAll());
  }

  /**
   * Input untuk setiap pemain keyboard, urut sesuai PLAYER_BINDINGS. Memanggil fungsi ini
   * memakai tekanan tombol mercon yang tertunda.
   */
  getInputs(): PlayerInput[] {
    return this.heldDirections.map((held, index) => {
      const placeBomb = this.pendingBomb[index] ?? false;
      this.pendingBomb[index] = false;
      return { move: held[held.length - 1] ?? null, placeBomb };
    });
  }

  /**
   * Membuang tekanan tombol mercon yang belum terpakai. Dipanggil dari main.ts saat ronde
   * baru dimulai: Spasi atau Enter yang ditekan untuk menutup layar hasil tidak boleh
   * terbawa menjadi mercon di tick pertama ronde baru.
   */
  clearPresses(): void {
    this.pendingBomb.fill(false);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const action = findAction(event.code);
    if (action === null || isTypingInField(event)) {
      return;
    }
    // Mencegah panah, spasi, dan Enter menggulir halaman atau menekan tombol lain.
    event.preventDefault();
    if (event.repeat) {
      return;
    }
    if (action.kind === "bomb") {
      this.pendingBomb[action.playerIndex] = true;
      return;
    }
    const held = this.heldDirections[action.playerIndex];
    if (held !== undefined) {
      removeDirection(held, action.direction);
      held.push(action.direction);
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    const action = findAction(event.code);
    if (action === null || action.kind !== "move") {
      return;
    }
    const held = this.heldDirections[action.playerIndex];
    if (held !== undefined) {
      removeDirection(held, action.direction);
    }
  }

  private releaseAll(): void {
    this.heldDirections.forEach((held) => {
      held.length = 0;
    });
    this.clearPresses();
  }
}

/** Mencari pemain dan aksi untuk sebuah kode tombol. null kalau tombol tidak dipakai. */
function findAction(code: string): KeyAction | null {
  for (let playerIndex = 0; playerIndex < PLAYER_BINDINGS.length; playerIndex++) {
    const bindings = PLAYER_BINDINGS[playerIndex];
    if (bindings === undefined) {
      continue;
    }
    if (bindings.bomb === code) {
      return { playerIndex, kind: "bomb" };
    }
    for (const direction of ["up", "down", "left", "right"] as const) {
      if (bindings[direction] === code) {
        return { playerIndex, kind: "move", direction };
      }
    }
  }
  return null;
}

/** Menghapus satu arah dari daftar (kalau ada). */
function removeDirection(held: Direction[], direction: Direction): void {
  const index = held.indexOf(direction);
  if (index !== -1) {
    held.splice(index, 1);
  }
}
