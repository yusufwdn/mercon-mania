import type { Direction, PlayerInput } from "@mercon-mania/game";

/** Input satu pemain online: arah yang ditahan dan apakah tombol mercon ditekan. */
export interface OnlineInput {
  move: Direction | null;
  bomb: boolean;
}

/**
 * Menggabungkan input kedua set tombol keyboard menjadi satu pemain. Di mode online satu
 * perangkat = satu pemain (keputusan v0.5 6A), jadi WASD + Spasi dan panah + Enter
 * sama-sama boleh dipakai. Kalau keduanya ditekan, WASD yang menang. Kontrol sentuh sudah
 * digabung ke set pertama oleh LocalInput, jadi ikut terbaca di sini.
 */
export function combineKeyboardInputs(inputs: readonly PlayerInput[]): OnlineInput {
  const move = inputs.find((input) => input.move !== null)?.move ?? null;
  const bomb = inputs.some((input) => input.placeBomb);
  return { move, bomb };
}
