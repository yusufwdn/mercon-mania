import type { Direction, PlayerInput } from "@mercon-mania/game";

/** Input satu pemain online: arah yang ditahan dan apakah tombol mercon ditekan. */
export interface OnlineInput {
  move: Direction | null;
  bomb: boolean;
}

/**
 * Menggabungkan input kedua set tombol keyboard menjadi satu pemain. Di mode online satu
 * perangkat = satu pemain (keputusan v0.5 6A), jadi WASD + Spasi dan panah + Enter
 * sama-sama boleh dipakai. Kalau keduanya ditekan, WASD yang menang.
 */
export function combineKeyboardInputs(inputs: readonly PlayerInput[]): OnlineInput {
  const move = inputs.find((input) => input.move !== null)?.move ?? null;
  const bomb = inputs.some((input) => input.placeBomb);
  return { move, bomb };
}

/**
 * Menentukan input mana yang perlu dikirim ke server, supaya tidak mengirim 60 pesan per
 * detik saat pemain menahan arah yang sama.
 *
 * Dipakai main.ts setiap frame. Arah dikirim hanya saat berubah; tekanan mercon selalu
 * dikirim karena itu kejadian sekali, bukan keadaan.
 * Contoh: tahan kanan 2 detik -> 1 pesan; tekan Spasi sambil tetap ke kanan -> 1 pesan lagi.
 */
export class InputSender {
  private lastMove: Direction | null = null;

  /** Input yang harus dikirim frame ini, atau null kalau tidak ada yang berubah. */
  next(input: OnlineInput): OnlineInput | null {
    if (input.move === this.lastMove && !input.bomb) {
      return null;
    }
    this.lastMove = input.move;
    return input;
  }

  /** Lupa arah terakhir, supaya arah pertama di ronde baru pasti dikirim. */
  reset(): void {
    this.lastMove = null;
  }
}
