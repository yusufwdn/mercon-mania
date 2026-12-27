import type { PlayerInput } from "@mercon-mania/game";
import type { KeyboardInput } from "./KeyboardInput";
import type { TouchInput } from "./TouchInput";

/**
 * Semua input di perangkat ini dalam bentuk yang sama dengan KeyboardInput: satu
 * PlayerInput per set tombol keyboard. Kontrol sentuh digabung ke pemain 1.
 *
 * Dibuat sekali dari main.ts, dipakai ronde lokal (collectInputs) dan ronde online
 * (OnlineRoundController). Logic game tidak tahu input datang dari keyboard atau layar.
 *
 * Aturan gabung untuk pemain 1:
 * - Arah: joystick menang kalau sedang menunjuk arah, selain itu WASD.
 * - Mercon: tombol layar atau Spasi, mana saja.
 */
export class LocalInput {
  constructor(
    private readonly keyboard: KeyboardInput,
    private readonly touch: TouchInput,
  ) {}

  /**
   * Input untuk setiap set tombol, urut seperti KeyboardInput.getInputs(). Memanggil
   * fungsi ini memakai tekanan mercon yang tertunda dari keyboard dan layar.
   */
  getInputs(): PlayerInput[] {
    const inputs = this.keyboard.getInputs();
    const touchBomb = this.touch.takeBomb();
    const first = inputs[0] ?? { move: null, placeBomb: false };
    inputs[0] = {
      move: this.touch.move ?? first.move,
      placeBomb: first.placeBomb || touchBomb,
    };
    return inputs;
  }

  /** Membuang tekanan mercon yang belum terpakai dari keyboard dan layar. */
  clearPresses(): void {
    this.keyboard.clearPresses();
    this.touch.clearPresses();
  }
}
