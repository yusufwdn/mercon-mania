import type { AudioPreferences } from "../audio/audioPreferences";
import { MUSIC_CHOICES, MUSIC_CHOICE_LABELS } from "../audio/musicTracks";
import { withKeyHint } from "./keyHint";
import { SettingsForm, type FormCard, type FormOption } from "./SettingsForm";

/**
 * Layar Pengaturan: pilihan milik pemain sendiri, terpisah dari Atur ronde. Isinya kartu
 * Suara (efek suara, musik, dan lagu). Atur ronde ikut dikirim host ke semua pemain di
 * lobby online, sedangkan isi layar ini hanya berlaku di browser pemain.
 *
 * Dibuat sekali dari main.ts. Layar ini tidak menyimpan apa-apa sendiri: setiap pilihan
 * dikirim ke `onChange` (AudioDirector.setPreferences), lalu AudioDirector memanggil
 * show() lagi lewat callback-nya, sama seperti tombol M dan N. Jadi yang tampil selalu
 * pengaturan yang benar-benar dipakai. Esc atau Selesai mencatat permintaan kembali
 * (takeBackRequest).
 */
export class PreferencesScreen {
  private readonly root: HTMLElement;
  private readonly form: SettingsForm<AudioPreferences>;
  private current: AudioPreferences | null = null;
  private backRequested = false;

  constructor(parent: HTMLElement, onChange: (next: AudioPreferences) => void) {
    this.root = document.createElement("div");
    this.root.id = "preferences";
    this.root.className = "menu-panel";
    this.root.hidden = true;

    const heading = document.createElement("h2");
    heading.textContent = "Pengaturan";
    this.form = new SettingsForm<AudioPreferences>(onChange, false);
    const done = withKeyHint(createButton("Selesai", () => (this.backRequested = true)), "Esc");
    done.classList.add("primary");
    const actions = document.createElement("div");
    actions.className = "menu-actions";
    actions.append(done);
    const box = document.createElement("div");
    box.className = "menu-box preferences-box";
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

  /** Membuka layar dengan pengaturan yang sedang dipakai. */
  open(preferences: AudioPreferences): void {
    this.backRequested = false;
    this.root.hidden = false;
    this.show(preferences);
  }

  close(): void {
    this.root.hidden = true;
    this.backRequested = false;
  }

  /**
   * Menggambar form dari pengaturan terbaru. Dipanggil dari callback AudioDirector setiap
   * kali pengaturan berubah, termasuk saat layar tertutup (supaya isinya siap saat dibuka).
   */
  show(preferences: AudioPreferences): void {
    this.current = { ...preferences };
    this.form.render(preferenceCards(this.current), true);
  }

  /** true kalau pemain minta kembali sejak panggilan terakhir, lalu dikosongkan. */
  takeBackRequest(): boolean {
    const requested = this.backRequested;
    this.backRequested = false;
    return requested;
  }
}

/** Kartu Suara: efek suara dan musik nyala/mati, dan pilihan lagu. */
function preferenceCards(p: AudioPreferences): FormCard<AudioPreferences>[] {
  return [
    {
      title: "Suara",
      wide: true,
      fields: [
        {
          kind: "choice",
          label: "Efek suara",
          note: "Ledakan, bahaya arena, suasana malam. Tombol M.",
          options: onOffOptions(p.effectsOn, (on) => ({ ...p, effectsOn: on })),
        },
        {
          kind: "choice",
          label: "Musik",
          note: "Musik latar selama ronde. Tombol N.",
          options: onOffOptions(p.musicOn, (on) => ({ ...p, musicOn: on })),
        },
        {
          kind: "choice",
          label: "Lagu",
          note: "Berlaku mulai ronde berikutnya.",
          options: MUSIC_CHOICES.map((choice) => ({
            text: MUSIC_CHOICE_LABELS[choice],
            selected: p.music === choice,
            apply: () => ({ ...p, music: choice }),
          })),
        },
      ],
    },
  ];
}

/** Dua tombol bersambung Nyala / Mati. */
function onOffOptions(
  on: boolean,
  apply: (on: boolean) => AudioPreferences,
): FormOption<AudioPreferences>[] {
  return [
    { text: "Nyala", selected: on, apply: () => apply(true) },
    { text: "Mati", selected: !on, apply: () => apply(false) },
  ];
}

function createButton(text: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.addEventListener("click", onClick);
  return button;
}
