import { canGoFullscreen, enterFullscreen, isFullscreen } from "./fullscreen";
import { withKeyHint } from "./keyHint";

/** Permintaan dari layar judul, dikerjakan main.ts di awal frame berikutnya. */
export type TitleRequest = "play" | "online" | "settings" | "preferences" | "guide" | "customize";

/**
 * Layar judul: nama game, tombol Main, Main online, Atur ronde, Cara main, Ganti baju, dan
 * Pengaturan, dan
 * ringkasan pengaturan ronde.
 * Tampil di atas arena yang sedang berjalan dengan bot saja, jadi menu tidak terasa mati.
 *
 * Dibuat sekali dari main.ts. Seperti ResultOverlay, kelas ini hanya mencatat permintaan
 * (takeRequest), dan main.ts yang mengganti layar di awal frame. Kalau layar diganti
 * langsung dari listener, Spasi atau Enter yang dipakai memilih menu bisa ikut terbaca
 * sebagai mercon di tick pertama ronde.
 *
 * Tombol: Enter atau Spasi = Main, O = Main online, S = Atur ronde, H = Cara main,
 * C = Ganti baju, P = Pengaturan.
 * Bisa juga diklik atau diketuk. Di mode sentuh, petunjuk tombol keyboard disembunyikan
 * (kelas key-hint) dan muncul tombol Layar penuh kalau browsernya mendukung (fullscreen.ts).
 */
export class TitleScreen {
  private readonly root: HTMLElement;
  private readonly info: HTMLElement;
  private readonly infoKeys: HTMLElement;
  private readonly fullscreenButton: HTMLButtonElement;
  private visible = false;
  private request: TitleRequest | null = null;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "title";
    this.root.hidden = true;

    const heading = document.createElement("h1");
    heading.textContent = "MERCON MANIA";
    const tagline = document.createElement("p");
    tagline.className = "title-tagline";
    tagline.textContent = "Malam takbiran di gang kampung. Jebak teman pakai mercon, jangan sampai gosong.";

    const buttons = document.createElement("div");
    buttons.className = "title-buttons";
    buttons.append(
      this.createButton("Main", "Enter", "play"),
      this.createButton("Main online", "O", "online"),
      this.createButton("Atur ronde", "S", "settings"),
      this.createButton("Cara main", "H", "guide"),
      this.createButton("Ganti baju", "C", "customize"),
      this.createButton("Pengaturan", "P", "preferences"),
    );

    this.info = document.createElement("p");
    this.info.className = "title-info";
    this.infoKeys = document.createElement("span");
    this.infoKeys.className = "key-hint";

    // Layar penuh hanya untuk mode sentuh (CSS .touch-only) dan hanya kalau didukung.
    // enterFullscreen() dipanggil langsung di listener: browser menolaknya di luar ketukan.
    this.fullscreenButton = document.createElement("button");
    this.fullscreenButton.type = "button";
    this.fullscreenButton.className = "title-fullscreen touch-only";
    this.fullscreenButton.textContent = "Layar penuh";
    this.fullscreenButton.hidden = !canGoFullscreen();
    this.fullscreenButton.addEventListener("click", () => void enterFullscreen());
    document.addEventListener("fullscreenchange", () => {
      this.fullscreenButton.hidden = !canGoFullscreen() || isFullscreen();
    });

    this.root.append(heading, tagline, buttons, this.info, this.fullscreenButton);
    parent.append(this.root);

    window.addEventListener("keydown", (event) => this.handleKeyDown(event));
  }

  get isVisible(): boolean {
    return this.visible;
  }

  /**
   * Menampilkan layar judul dengan ringkasan pengaturan, misalnya "1 pemain lawan 7 bot
   * normal", dan petunjuk tombol keyboard di belakangnya (misalnya "M = efek") yang
   * disembunyikan di mode sentuh.
   */
  show(infoText: string, keyText: string): void {
    this.info.textContent = infoText;
    this.infoKeys.textContent = keyText;
    this.info.append(this.infoKeys);
    this.root.hidden = false;
    this.visible = true;
    this.request = null;
  }

  hide(): void {
    this.root.hidden = true;
    this.visible = false;
    this.request = null;
  }

  /** Permintaan sejak panggilan terakhir, lalu dikosongkan. null kalau tidak ada. */
  takeRequest(): TitleRequest | null {
    const request = this.request;
    this.request = null;
    return request;
  }

  private createButton(text: string, keyHint: string, request: TitleRequest): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    withKeyHint(button, keyHint);
    button.addEventListener("click", () => {
      if (this.visible) {
        this.request = request;
      }
    });
    return button;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (!this.visible || event.repeat) {
      return;
    }
    if (event.code === "Enter" || event.code === "Space") {
      this.request = "play";
    } else if (event.code === "KeyO") {
      this.request = "online";
    } else if (event.code === "KeyS") {
      this.request = "settings";
    } else if (event.code === "KeyH") {
      this.request = "guide";
    } else if (event.code === "KeyC") {
      this.request = "customize";
    } else if (event.code === "KeyP") {
      this.request = "preferences";
    }
  }
}
