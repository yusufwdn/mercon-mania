import type { Direction, PlayerInput } from "@mercon-mania/game";

/**
 * Pemetaan tombol untuk satu pemain. Memakai `event.code` (posisi fisik tombol), bukan
 * `event.key`, supaya WASD tetap di tempat yang sama di layout keyboard apa pun.
 */
interface KeyBindings {
  up: string;
  down: string;
  left: string;
  right: string;
}

/** Pemain 1: WASD, pemain 2: panah (docs/design/game-design.md Bagian 3). */
const PLAYER_BINDINGS: readonly KeyBindings[] = [
  { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD" },
  { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" },
];

/**
 * Membaca keyboard dan mengubahnya menjadi PlayerInput untuk pemain lokal.
 *
 * Dibuat sekali dari main.ts. Setiap frame, game loop memanggil getInputs().
 *
 * Aturan saat beberapa arah ditekan bersamaan: arah yang terakhir ditekan menang.
 * Contoh: tahan kanan, lalu tekan atas -> atas. Lepas atas sambil kanan masih ditahan ->
 * kembali ke kanan. Ini terasa lebih alami daripada urutan prioritas tetap.
 */
export class KeyboardInput {
  /** Untuk setiap pemain, arah yang sedang ditahan, urut dari yang paling lama. */
  private readonly heldDirections: Direction[][] = PLAYER_BINDINGS.map(() => []);

  constructor(target: Window) {
    target.addEventListener("keydown", (event) => this.handleKeyDown(event));
    target.addEventListener("keyup", (event) => this.handleKeyUp(event));
    // Saat jendela kehilangan fokus (alt-tab), keyup tidak pernah datang. Tanpa ini,
    // pemain terus berjalan sendiri setelah kembali ke game.
    target.addEventListener("blur", () => this.releaseAll());
  }

  /** Jumlah pemain yang dikendalikan keyboard. */
  get playerCount(): number {
    return PLAYER_BINDINGS.length;
  }

  /** Input saat ini untuk setiap pemain keyboard, urut sesuai PLAYER_BINDINGS. */
  getInputs(): PlayerInput[] {
    return this.heldDirections.map((held) => ({ move: held[held.length - 1] ?? null }));
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const match = findBinding(event.code);
    if (match === null) {
      return;
    }
    // Mencegah panah dan spasi menggulir halaman.
    event.preventDefault();
    const held = this.heldDirections[match.playerIndex];
    if (held === undefined || event.repeat) {
      return;
    }
    removeDirection(held, match.direction);
    held.push(match.direction);
  }

  private handleKeyUp(event: KeyboardEvent): void {
    const match = findBinding(event.code);
    if (match === null) {
      return;
    }
    const held = this.heldDirections[match.playerIndex];
    if (held !== undefined) {
      removeDirection(held, match.direction);
    }
  }

  private releaseAll(): void {
    this.heldDirections.forEach((held) => {
      held.length = 0;
    });
  }
}

/** Mencari pemain dan arah untuk sebuah kode tombol. null kalau tombol tidak dipakai. */
function findBinding(code: string): { playerIndex: number; direction: Direction } | null {
  for (let playerIndex = 0; playerIndex < PLAYER_BINDINGS.length; playerIndex++) {
    const bindings = PLAYER_BINDINGS[playerIndex];
    if (bindings === undefined) {
      continue;
    }
    for (const direction of ["up", "down", "left", "right"] as const) {
      if (bindings[direction] === code) {
        return { playerIndex, direction };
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
