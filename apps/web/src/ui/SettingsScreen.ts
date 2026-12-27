import { DEFAULT_SETTINGS, withValidHumanCount, type RoundSettings } from "../settings/roundSettings";
import { saveSettings } from "../settings/settingsStorage";
import { localSettingsCards } from "./settingsCards";
import { SettingsForm } from "./SettingsForm";
import { withKeyHint } from "./keyHint";

/**
 * Layar Atur ronde: form pengaturan berbentuk kartu (Arena, Pemain, Ronde, Twist) dari
 * SettingsForm, yang juga dipakai panel host di lobby online.
 *
 * Dibuat sekali dari main.ts. Setiap perubahan langsung disimpan ke localStorage, seperti
 * layar Ganti baju. Esc atau tombol Selesai mencatat permintaan kembali
 * (takeBackRequest); main.ts mengambil pengaturan baru lewat `settings` lalu kembali ke
 * layar judul.
 */
export class SettingsScreen {
  private readonly root: HTMLElement;
  private readonly form: SettingsForm<RoundSettings>;
  private current: RoundSettings = { ...DEFAULT_SETTINGS };
  private backRequested = false;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "settings";
    this.root.className = "menu-panel";
    this.root.hidden = true;

    const heading = document.createElement("h2");
    heading.textContent = "Atur ronde";
    this.form = new SettingsForm<RoundSettings>((next) => this.change(next), false);
    const actions = document.createElement("div");
    actions.className = "menu-actions";
    const done = withKeyHint(
      createButton("Selesai", () => {
        this.backRequested = true;
      }),
      "Esc",
    );
    done.classList.add("primary");
    actions.append(createButton("Kembali ke bawaan", () => this.change({ ...DEFAULT_SETTINGS })), done);
    const box = document.createElement("div");
    box.className = "menu-box settings-box";
    box.append(heading, this.form.element, actions);
    this.root.append(box);
    parent.append(this.root);

    window.addEventListener("keydown", (event) => {
      if (this.isVisible && event.code === "Escape") {
        this.backRequested = true;
      }
    });
  }

  get isVisible(): boolean {
    return !this.root.hidden;
  }

  /** Pengaturan yang sedang tampil di layar. */
  get settings(): RoundSettings {
    return { ...this.current };
  }

  /** Membuka layar dengan pengaturan yang sedang dipakai. */
  open(settings: RoundSettings): void {
    this.current = { ...settings };
    this.backRequested = false;
    this.root.hidden = false;
    this.render();
  }

  close(): void {
    this.root.hidden = true;
    this.backRequested = false;
  }

  /** true kalau pemain minta kembali sejak panggilan terakhir, lalu dikosongkan. */
  takeBackRequest(): boolean {
    const requested = this.backRequested;
    this.backRequested = false;
    return requested;
  }

  /** Mengganti pengaturan, menyimpannya, lalu menggambar ulang form supaya pilihan aktif ikut pindah. */
  private change(next: RoundSettings): void {
    this.current = withValidHumanCount(next);
    saveSettings(this.current);
    this.render();
  }

  /** Menggambar ulang form dari `current`. */
  private render(): void {
    this.form.render(localSettingsCards(this.current), true);
  }
}

function createButton(text: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.addEventListener("click", onClick);
  return button;
}
