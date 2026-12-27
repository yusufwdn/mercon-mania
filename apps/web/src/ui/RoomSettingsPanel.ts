import { winsNeeded } from "@mercon-mania/game";
import type { RoomSettings } from "@mercon-mania/protocol";
import {
  DIFFICULTY_CHOICES,
  DIFFICULTY_LABELS,
  formatDuration,
  MAP_CHOICES,
  mapChoiceLabel,
  MODE_CHOICES,
  MODE_LABELS,
  POWER_UP_CHOICES,
  ROUND_SECONDS_CHOICES,
  TOTAL_ROUNDS_CHOICES,
} from "../settings/roundSettings";

/** Satu tombol pilihan: teks yang tampil dan pengaturan baru kalau diklik. */
interface Choice {
  text: string;
  selected: boolean;
  apply: () => RoomSettings;
}

/**
 * Pengaturan ronde room online di lobby (docs/design/game-design.md Bagian 10). Bentuknya
 * sama dengan layar Atur ronde: satu baris per pengaturan, tombol aktif = pilihan sekarang.
 *
 * Dipakai OnlineScreen. Semua anggota melihat panel yang sama; hanya host yang tombolnya
 * bisa diklik. Klik tidak langsung mengubah tampilan: `onChange` mengirim pengaturan ke
 * server, dan panel digambar ulang saat lobby baru dari server tiba. Jadi yang tampil
 * selalu pengaturan yang benar-benar dipakai server.
 */
export class RoomSettingsPanel {
  readonly element: HTMLElement;

  constructor(private readonly onChange: (settings: RoomSettings) => void) {
    this.element = document.createElement("div");
    this.element.className = "room-settings";
  }

  /** Menggambar ulang semua baris. `editable` false untuk anggota yang bukan host. */
  render(settings: RoomSettings, editable: boolean): void {
    const s = settings;
    const onOff = (value: boolean, apply: (next: boolean) => RoomSettings): Choice[] => [
      { text: "Nyala", selected: value, apply: () => apply(true) },
      { text: "Mati", selected: !value, apply: () => apply(false) },
    ];
    const rows: [string, Choice[], string?][] = [
      ["Peta", MAP_CHOICES.map((map) => choice(mapChoiceLabel(map), s.map === map, () => ({ ...s, map })))],
      ["Mode", MODE_CHOICES.map((mode) => choice(MODE_LABELS[mode], s.mode === mode, () => ({ ...s, mode })))],
      [
        "Slot kosong",
        [
          choice("Diisi bot", s.fillWithBots, () => ({ ...s, fillWithBots: true })),
          choice("Tanpa bot", !s.fillWithBots, () => ({ ...s, fillWithBots: false })),
        ],
      ],
      [
        "Level bot",
        DIFFICULTY_CHOICES.map((level) =>
          choice(DIFFICULTY_LABELS[level], s.botDifficulty === level, () => ({ ...s, botDifficulty: level })),
        ),
      ],
      [
        "Durasi ronde",
        ROUND_SECONDS_CHOICES.map((seconds) =>
          choice(formatDuration(seconds), s.roundSeconds === seconds, () => ({ ...s, roundSeconds: seconds })),
        ),
      ],
      [
        "Jumlah ronde",
        TOTAL_ROUNDS_CHOICES.map((rounds) =>
          choice(String(rounds), s.totalRounds === rounds, () => ({ ...s, totalRounds: rounds })),
        ),
        s.totalRounds === 1 ? "satu ronde langsung juara" : `juara = menang ${winsNeeded(s.totalRounds)} ronde`,
      ],
      [
        "Power-up",
        POWER_UP_CHOICES.map((frequency) => choice(frequency, s.powerUps === frequency, () => ({ ...s, powerUps: frequency }))),
      ],
      s.mode === "thr"
        ? ["Pocong", [], "tidak dipakai di THR"]
        : ["Pocong", onOff(s.pocong, (pocong) => ({ ...s, pocong }))],
      ["Lemparan penonton", onOff(s.spectatorThrows, (spectatorThrows) => ({ ...s, spectatorThrows }))],
      ["Bahaya arena", onOff(s.arenaHazards, (arenaHazards) => ({ ...s, arenaHazards }))],
    ];
    this.element.replaceChildren(...rows.map(([label, choices, note]) => this.buildRow(label, choices, editable, note)));
  }

  private buildRow(label: string, choices: readonly Choice[], editable: boolean, note?: string): HTMLElement {
    const row = document.createElement("div");
    row.className = "menu-row";
    const labelElement = document.createElement("span");
    labelElement.className = "menu-label";
    labelElement.textContent = label;
    const items = document.createElement("div");
    items.className = "menu-items";
    for (const item of choices) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = item.text;
      button.disabled = !editable;
      button.classList.toggle("active", item.selected);
      button.addEventListener("click", () => this.onChange(item.apply()));
      items.append(button);
    }
    if (note !== undefined) {
      const noteElement = document.createElement("span");
      noteElement.className = "menu-note";
      noteElement.textContent = note;
      items.append(noteElement);
    }
    row.append(labelElement, items);
    return row;
  }
}

function choice(text: string, selected: boolean, apply: () => RoomSettings): Choice {
  return { text, selected, apply };
}
