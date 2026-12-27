import type { GameEvent, GameState } from "@mercon-mania/game";
import { AmbientScheduler } from "./AmbientScheduler";
import { AudioEngine } from "./AudioEngine";
import { eventsToCues } from "./soundCues";
import { SoundBank } from "./SoundBank";
import { loadSoundFiles } from "./soundLibrary";
import { isTypingInField } from "../input/typing";

/**
 * Semua urusan suara di dalam game, dirangkai jadi satu supaya main.ts cukup memanggil
 * handleEvents() setiap frame.
 *
 * - Membuka audio di tombol atau klik pertama (aturan autoplay browser), memuat file
 *   efek suara yang ada di assets/sounds (soundLibrary.ts), lalu menyalakan suasana malam.
 * - Tombol M: mute atau nyalakan lagi. Keadaannya dikirim ke `onMuteChange` (untuk HUD).
 * - handleEvents(): event game -> eventsToCues() -> SoundBank.
 *
 * Dibuat sekali dari main.ts. Logic game tidak tahu apa-apa soal suara: kelas ini hanya
 * mendengarkan event yang juga dipakai GameView.
 */
export class AudioDirector {
  private readonly engine = new AudioEngine();
  private readonly bank = new SoundBank(this.engine);
  private readonly ambient = new AmbientScheduler((sound, pan) => this.bank.play(sound, { pan }));
  private filesRequested = false;

  /**
   * Input: window untuk listener keyboard dan mouse, dan callback yang dipanggil setiap
   * kali mute berubah (langsung dipanggil sekali dengan keadaan awal dari localStorage).
   */
  constructor(target: Window, private readonly onMuteChange: (muted: boolean) => void) {
    // Fase capture: unlock() jalan sebelum listener lain, termasuk KeyboardInput.
    target.addEventListener("keydown", (event) => this.handleKeyDown(event), { capture: true });
    target.addEventListener("pointerdown", () => this.unlock(), { capture: true });
    onMuteChange(this.engine.isMuted);
  }

  /** Memainkan suara untuk event satu frame. Dipanggil main.ts setelah runner.drainEvents(). */
  handleEvents(events: readonly GameEvent[], state: GameState): void {
    for (const cue of eventsToCues(events, state)) {
      this.bank.play(cue.sound, { pan: cue.pan, intensity: cue.intensity });
    }
  }

  /**
   * Menyalakan atau mematikan suara. Dipanggil dari tombol M (handleKeyDown) dan dari tombol
   * Suara di layar sentuh (main.ts lewat RoundButtons).
   */
  toggleMute(): void {
    this.onMuteChange(this.engine.toggleMute());
  }

  private handleKeyDown(event: KeyboardEvent): void {
    this.unlock();
    if (event.code === "KeyM" && !event.repeat && !isTypingInField(event)) {
      this.toggleMute();
    }
  }

  private unlock(): void {
    this.engine.unlock();
    if (!this.filesRequested) {
      // Sekali saja. loadSoundFiles tidak pernah melempar Error, jadi hasilnya boleh tidak ditunggu:
      // suara yang filenya belum selesai dimuat berbunyi dengan sintesis dulu.
      this.filesRequested = true;
      void loadSoundFiles(this.bank);
    }
    this.ambient.start();
  }
}
