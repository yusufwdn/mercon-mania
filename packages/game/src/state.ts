import type { GameMap } from "./map";

// Bentuk data state game. Semua state berupa data biasa (angka, string, array, objek)
// tanpa class atau fungsi di dalamnya, supaya mudah disalin, dibandingkan di test, dan
// nanti dikirim lewat jaringan.

/** Empat arah gerak. */
export type Direction = "up" | "down" | "left" | "right";

/**
 * Satu pemain.
 * - x, y: posisi titik tengah pemain dalam unit (1 petak = 1200). Selalu berada di garis
 *   tengah baris atau kolom (ADR-0005).
 * - facing: arah hadap terakhir, dipakai tampilan untuk memutar karakter.
 * - speed: kecepatan dalam unit per tick (80 = 4 petak/detik).
 */
export interface PlayerState {
  id: number;
  x: number;
  y: number;
  facing: Direction;
  speed: number;
}

/**
 * Seluruh state satu ronde.
 * - tick: jumlah tick yang sudah berjalan sejak ronde dimulai (60 per detik).
 */
export interface GameState {
  tick: number;
  map: GameMap;
  players: PlayerState[];
}

/**
 * Input satu pemain untuk satu tick. Bot dan keyboard menghasilkan bentuk yang sama,
 * jadi logic tidak perlu tahu siapa yang mengendalikan pemain.
 * - move: arah yang sedang ditekan, atau null kalau tidak ada.
 */
export interface PlayerInput {
  move: Direction | null;
}

/** Input kosong, dipakai untuk pemain yang tidak menekan apa pun. */
export const NO_INPUT: PlayerInput = { move: null };
