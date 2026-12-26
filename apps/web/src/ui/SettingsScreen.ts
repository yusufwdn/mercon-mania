import { winsNeeded, type BotDifficulty, type GameMode } from "@mercon-mania/game";
import {
  DEFAULT_SETTINGS,
  DIFFICULTY_CHOICES,
  DIFFICULTY_LABELS,
  formatDuration,
  HUMAN_COUNT_CHOICES,
  MAP_CHOICES,
  mapChoiceLabel,
  MODE_CHOICES,
  MODE_LABELS,
  PLAYER_COUNT_CHOICES,
  POWER_UP_CHOICES,
  ROUND_SECONDS_CHOICES,
  TOTAL_ROUNDS_CHOICES,
  withValidHumanCount,
  type MapChoice,
  type PowerUpFrequency,
  type RoundSettings,
} from "../settings/roundSettings";
import { saveSettings } from "../settings/settingsStorage";

/** Satu tombol pilihan di sebuah baris: teks yang tampil dan nilainya. */
interface Choice<T> {
  text: string;
  value: T;
}

/**
 * Layar Atur ronde: satu baris per pengaturan, setiap baris berisi tombol-tombol pilihan.
 * Di mode THR, baris Pocong diganti keterangan bahwa pocong tidak dipakai.
 *
 * Dibuat sekali dari main.ts. Setiap perubahan langsung disimpan ke localStorage, seperti
 * layar Ganti baju. Esc atau tombol Selesai mencatat permintaan kembali
 * (takeBackRequest); main.ts mengambil pengaturan baru lewat `settings` lalu kembali ke
 * layar judul.
 */
export class SettingsScreen {
  private readonly root: HTMLElement;
  private readonly rows: HTMLElement;
  private current: RoundSettings = { ...DEFAULT_SETTINGS };
  private backRequested = false;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "settings";
    this.root.className = "menu-panel";
    this.root.hidden = true;

    const heading = document.createElement("h2");
    heading.textContent = "Atur ronde";
    this.rows = document.createElement("div");
    const actions = document.createElement("div");
    actions.className = "menu-actions";
    actions.append(
      createButton("Kembali ke bawaan", () => this.change({ ...DEFAULT_SETTINGS })),
      createButton("Selesai (Esc)", () => {
        this.backRequested = true;
      }),
    );
    const box = document.createElement("div");
    box.className = "menu-box";
    box.append(heading, this.rows, actions);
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

  /** Mengganti pengaturan, menyimpannya, lalu menggambar ulang baris supaya tombol aktif ikut pindah. */
  private change(next: RoundSettings): void {
    this.current = withValidHumanCount(next);
    saveSettings(this.current);
    this.render();
  }

  /** Membangun ulang semua baris dari `current`. */
  private render(): void {
    const s = this.current;
    const onOff: Choice<boolean>[] = [
      { text: "Nyala", value: true },
      { text: "Mati", value: false },
    ];
    this.rows.replaceChildren(
      this.choiceRow<MapChoice>(
        "Peta",
        MAP_CHOICES.map((choice) => ({ text: mapChoiceLabel(choice), value: choice })),
        s.map,
        (map) => ({ ...s, map }),
      ),
      this.choiceRow<GameMode>(
        "Mode",
        MODE_CHOICES.map((mode) => ({ text: MODE_LABELS[mode], value: mode })),
        s.mode,
        (mode) => ({ ...s, mode }),
        s.mode === "thr" ? "amplop terbanyak saat waktu habis menang" : "yang terakhir hidup menang",
      ),
      this.choiceRow<number>(
        "Pemain keyboard",
        HUMAN_COUNT_CHOICES.map((count) => ({ text: count === 1 ? "1 (WASD)" : "2 (+ panah)", value: count })),
        s.humanCount,
        (humanCount) => ({ ...s, humanCount, playerCount: Math.max(s.playerCount, humanCount) }),
      ),
      this.choiceRow<number>(
        "Jumlah pemain",
        PLAYER_COUNT_CHOICES.map((count) => ({ text: String(count), value: count })),
        s.playerCount,
        (playerCount) => ({ ...s, playerCount }),
        `sisanya bot: ${s.playerCount - s.humanCount}`,
      ),
      this.choiceRow<BotDifficulty>(
        "Level bot",
        DIFFICULTY_CHOICES.map((difficulty) => ({ text: DIFFICULTY_LABELS[difficulty], value: difficulty })),
        s.botDifficulty,
        (botDifficulty) => ({ ...s, botDifficulty }),
      ),
      this.choiceRow<number>(
        "Durasi ronde",
        ROUND_SECONDS_CHOICES.map((seconds) => ({ text: formatDuration(seconds), value: seconds })),
        s.roundSeconds,
        (roundSeconds) => ({ ...s, roundSeconds }),
      ),
      this.choiceRow<number>(
        "Jumlah ronde",
        TOTAL_ROUNDS_CHOICES.map((rounds) => ({ text: String(rounds), value: rounds })),
        s.totalRounds,
        (totalRounds) => ({ ...s, totalRounds }),
        s.totalRounds === 1 ? "satu ronde langsung juara" : `juara = menang ${winsNeeded(s.totalRounds)} ronde`,
      ),
      this.choiceRow<PowerUpFrequency>(
        "Power-up",
        POWER_UP_CHOICES.map((frequency) => ({ text: frequency, value: frequency })),
        s.powerUps,
        (powerUps) => ({ ...s, powerUps }),
      ),
      s.mode === "thr"
        ? lockedRow("Pocong", "Tidak dipakai", "di THR yang gosong muncul kembali")
        : this.choiceRow<boolean>("Pocong", onOff, s.pocong, (pocong) => ({ ...s, pocong }), "yang gosong bangkit jadi pocong"),
      this.choiceRow<boolean>(
        "Lemparan penonton",
        onOff,
        s.spectatorThrows,
        (spectatorThrows) => ({ ...s, spectatorThrows }),
        "penonton melempar mercon di menit terakhir",
      ),
      this.choiceRow<boolean>(
        "Bahaya arena",
        onOff,
        s.arenaHazards,
        (arenaHazards) => ({ ...s, arenaHazards }),
        "motor lewat, mati lampu, atau air pasang, sesuai peta",
      ),
    );
  }

  /**
   * Satu baris pilihan. `apply` membuat pengaturan baru dari nilai yang diklik.
   * Tombol yang nilainya sama dengan `selected` diberi kelas "active". Kalau `selected`
   * tidak ada di pilihan (misalnya ?time=70 dari URL), tidak ada tombol yang aktif.
   */
  private choiceRow<T>(
    label: string,
    choices: readonly Choice<T>[],
    selected: T,
    apply: (value: T) => RoundSettings,
    note?: string,
  ): HTMLElement {
    const items = document.createElement("div");
    items.className = "menu-items";
    for (const choice of choices) {
      const button = createButton(choice.text, () => this.change(apply(choice.value)));
      button.classList.toggle("active", choice.value === selected);
      items.append(button);
    }
    if (note !== undefined) {
      items.append(createNote(note));
    }
    return createRow(label, items);
  }
}

/** Baris yang tidak bisa diubah: nilai sekarang dan keterangan kenapa terkunci. */
function lockedRow(label: string, value: string, note: string): HTMLElement {
  const items = document.createElement("div");
  items.className = "menu-items";
  const valueElement = document.createElement("span");
  valueElement.className = "menu-locked";
  valueElement.textContent = value;
  items.append(valueElement, createNote(note));
  return createRow(label, items);
}

function createRow(label: string, content: HTMLElement): HTMLElement {
  const row = document.createElement("div");
  row.className = "menu-row";
  const labelElement = document.createElement("span");
  labelElement.className = "menu-label";
  labelElement.textContent = label;
  row.append(labelElement, content);
  return row;
}

function createNote(text: string): HTMLElement {
  const note = document.createElement("span");
  note.className = "menu-note";
  note.textContent = text;
  return note;
}

function createButton(text: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.addEventListener("click", onClick);
  return button;
}
