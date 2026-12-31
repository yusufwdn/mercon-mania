import type { AudioPreferences } from "../audio/audioPreferences";
import { createAudioToggleButton, setAudioToggleState } from "./audioIcons";

/**
 * Dua tombol ikon kecil di pojok kanan bawah: efek suara dan musik nyala/mati.
 * Tampil di layar judul dan selama ronde (main.ts updateTouchLayers). Di layar menu lain
 * pojok itu milik tombol aksi menu, jadi kelas ini disembunyikan. Di ronde layar sentuh,
 * pojok kanan bawah dipakai tombol DOR, dan tombol yang sama muncul di baris tombol ronde
 * (RoundButtons).
 *
 * Dibuat sekali dari main.ts. Klik langsung memanggil callback (AudioDirector.toggleEffects
 * dan toggleMusic): berbeda dengan tombol menu, klik di sini tidak bisa ikut terbaca
 * sebagai input game, jadi tidak perlu dicatat dulu lalu dikerjakan di frame berikutnya.
 */
export class AudioToggles {
  private readonly root: HTMLElement;
  private readonly effectsButton: HTMLButtonElement;
  private readonly musicButton: HTMLButtonElement;

  constructor(parent: HTMLElement, onToggleEffects: () => void, onToggleMusic: () => void) {
    this.root = document.createElement("div");
    this.root.className = "audio-toggles";
    this.effectsButton = createAudioToggleButton("effects", onToggleEffects);
    this.musicButton = createAudioToggleButton("music", onToggleMusic);
    this.root.append(this.effectsButton, this.musicButton);
    parent.append(this.root);
  }

  /** Menyamakan ikon dengan pengaturan suara. Dipanggil dari callback AudioDirector. */
  setPreferences(preferences: AudioPreferences): void {
    setAudioToggleState(this.effectsButton, "effects", preferences.effectsOn);
    setAudioToggleState(this.musicButton, "music", preferences.musicOn);
  }

  /** Menampilkan atau menyembunyikan tombol. Dipanggil main.ts setiap frame; DOM disentuh hanya kalau berubah. */
  setVisible(visible: boolean): void {
    if (this.root.hidden !== !visible) {
      this.root.hidden = !visible;
    }
  }
}
