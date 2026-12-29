import type { AudioPreferences } from "../audio/audioPreferences";
import { createAudioToggleButton, setAudioToggleState } from "./audioIcons";

/** Aksi dari tombol ronde, dikerjakan main.ts di frame berikutnya. */
export type RoundAction = "menu" | "camera" | "newMap" | "effects" | "music";

/** Batas waktu ketukan kedua tombol Menu, sama dengan Esc dua kali di lobby online. */
const MENU_CONFIRM_MS = 2000;

/**
 * Tombol kecil di kiri atas selama ronde untuk pemain layar sentuh: pengganti tombol
 * keyboard Esc (Menu), V (Kamera), R (Peta baru), M (efek suara), dan N (musik). Dua yang
 * terakhir berupa ikon, sama seperti AudioToggles yang disembunyikan selama ronde sentuh.
 *
 * Dibuat sekali dari main.ts. Seperti layar lain, kelas ini hanya mencatat aksi
 * (takeAction) dan main.ts yang mengerjakannya, supaya urutan listener tidak berpengaruh.
 *
 * Tombol Menu harus diketuk dua kali dalam 2 detik. Di HP, jempol gampang menyenggol
 * pinggir layar; tanpa konfirmasi, satu senggolan membuang skor rangkaian atau
 * mengeluarkan pemain dari room online.
 *
 * Lapisannya terpisah dari joystick (TouchInput) dan berada di atas layar hasil, supaya
 * Menu tetap bisa diketuk saat layar hasil tampil, sedangkan joystick dan tombol DOR
 * disembunyikan di saat itu.
 */
export class RoundButtons {
  private readonly root: HTMLElement;
  private readonly menuButton: HTMLButtonElement;
  private readonly newMapButton: HTMLButtonElement;
  private readonly effectsButton: HTMLButtonElement;
  private readonly musicButton: HTMLButtonElement;
  private action: RoundAction | null = null;
  /** Batas waktu ketukan kedua Menu (waktu performance.now()), 0 kalau belum diketuk. */
  private menuConfirmUntilMs = 0;
  private menuLabel = "Menu";
  private online = false;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.className = "round-buttons";
    this.root.hidden = true;
    this.menuButton = this.createButton("Menu", () => this.handleMenuTap());
    this.newMapButton = this.createButton("Peta baru", () => this.request("newMap"));
    this.effectsButton = createAudioToggleButton("effects", () => this.request("effects"));
    this.musicButton = createAudioToggleButton("music", () => this.request("music"));
    const cameraButton = this.createButton("Kamera", () => this.request("camera"));
    this.root.append(this.menuButton, cameraButton, this.newMapButton, this.effectsButton, this.musicButton);
    parent.append(this.root);
  }

  /** Menampilkan atau menyembunyikan tombol. Dipanggil main.ts setiap frame; DOM disentuh hanya kalau berubah. */
  setVisible(visible: boolean): void {
    if (this.root.hidden === !visible) {
      return;
    }
    this.root.hidden = !visible;
    this.resetMenuConfirm();
  }

  /**
   * Mengatur tombol untuk ronde lokal atau online. Online tidak punya Peta baru (peta diganti
   * server), dan Menu berarti keluar room.
   */
  setOnline(online: boolean): void {
    if (online === this.online) {
      return;
    }
    this.online = online;
    this.newMapButton.hidden = online;
    this.menuLabel = online ? "Keluar" : "Menu";
    this.resetMenuConfirm();
  }

  /** Menyamakan ikon efek suara dan musik dengan pengaturan suara. Dipanggil dari callback AudioDirector. */
  setAudioPreferences(preferences: AudioPreferences): void {
    setAudioToggleState(this.effectsButton, "effects", preferences.effectsOn);
    setAudioToggleState(this.musicButton, "music", preferences.musicOn);
  }

  /** Aksi sejak panggilan terakhir, lalu dikosongkan. null kalau tidak ada. */
  takeAction(): RoundAction | null {
    const action = this.action;
    this.action = null;
    return action;
  }

  private handleMenuTap(): void {
    const now = performance.now();
    if (now <= this.menuConfirmUntilMs) {
      this.resetMenuConfirm();
      this.request("menu");
      return;
    }
    this.menuConfirmUntilMs = now + MENU_CONFIRM_MS;
    this.menuButton.textContent = "Yakin? Ketuk lagi";
    this.menuButton.classList.add("confirming");
    // Label kembali sendiri kalau ketukan kedua tidak datang.
    window.setTimeout(() => {
      if (performance.now() > this.menuConfirmUntilMs) {
        this.resetMenuConfirm();
      }
    }, MENU_CONFIRM_MS + 50);
  }

  private resetMenuConfirm(): void {
    this.menuConfirmUntilMs = 0;
    this.menuButton.textContent = this.menuLabel;
    this.menuButton.classList.remove("confirming");
  }

  private request(action: RoundAction): void {
    this.action = action;
  }

  private createButton(text: string, onTap: () => void): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.addEventListener("click", onTap);
    return button;
  }
}
