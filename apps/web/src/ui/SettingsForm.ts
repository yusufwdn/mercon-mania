import type { MapChoice } from "@mercon-mania/protocol";
import { MAP_CHOICES, mapChoiceLabel } from "../settings/roundSettings";
import { createMapThumbnail } from "../render/mapThumbnail";

// Form pengaturan ronde yang dipakai dua layar: Atur ronde (pengaturan lokal) dan panel
// host di lobby online (pengaturan room). Isinya digambarkan sebagai data (kartu berisi
// isian), lalu SettingsForm mengubahnya menjadi elemen. Jadi kedua layar pasti tampil
// sama, dan bedanya cukup di daftar isian (settingsCards.ts).
//
// `S` adalah tipe pengaturan layar pemakai (RoundSettings atau RoomSettings). Setiap
// pilihan membawa fungsi `apply` yang membuat pengaturan baru kalau pilihan itu diklik.

/** Satu tombol di tombol bersambung. */
export interface FormOption<S> {
  text: string;
  selected: boolean;
  apply: () => S;
}

/** Satu petak nyala/mati. `locked` = tidak bisa diubah di pengaturan sekarang (misalnya pocong di THR). */
export interface ToggleItem<S> {
  label: string;
  hint: string;
  on: boolean;
  locked: boolean;
  apply: (on: boolean) => S;
}

/**
 * Satu isian di kartu.
 * - maps: deretan kartu peta bergambar denah.
 * - choice: label di kiri, tombol bersambung di kanan, keterangan kecil di bawah label.
 * - locked: label dan nilai yang tidak bisa diubah.
 * - toggles: deretan petak nyala/mati.
 */
export type FormField<S> =
  | { kind: "maps"; selected: MapChoice; apply: (map: MapChoice) => S }
  | { kind: "choice"; label: string; note?: string; options: readonly FormOption<S>[] }
  | { kind: "locked"; label: string; text: string; note?: string }
  | { kind: "toggles"; items: readonly ToggleItem<S>[] };

/** Satu kartu: judul dan isiannya. `wide` = selebar dua kolom grid. */
export interface FormCard<S> {
  title: string;
  wide: boolean;
  fields: readonly FormField<S>[];
}

/**
 * Elemen form pengaturan. Dibuat sekali oleh layar pemakai, lalu render() dipanggil
 * setiap pengaturan berubah. Klik tidak mengubah tampilan sendiri: `onChange` menerima
 * pengaturan baru, dan pemakai yang memanggil render() lagi (layar Atur ronde langsung,
 * lobby setelah server membalas). Jadi yang tampil selalu pengaturan yang benar-benar dipakai.
 *
 * `compact` untuk lobby: jarak antar isian lebih rapat.
 */
export class SettingsForm<S> {
  readonly element: HTMLElement;
  /** Canvas denah per pilihan peta, dibuat sekali lalu dipasang ulang setiap render. */
  private readonly thumbnails = new Map<MapChoice, HTMLCanvasElement>();

  constructor(
    private readonly onChange: (next: S) => void,
    compact: boolean,
  ) {
    this.element = document.createElement("div");
    this.element.className = compact ? "settings-form compact" : "settings-form";
  }

  /** Menggambar ulang semua kartu. `editable` false untuk anggota room yang bukan host. */
  render(cards: readonly FormCard<S>[], editable: boolean): void {
    this.element.classList.toggle("readonly", !editable);
    this.element.replaceChildren(...cards.map((card) => this.buildCard(card, editable)));
  }

  private buildCard(card: FormCard<S>, editable: boolean): HTMLElement {
    const element = document.createElement("section");
    element.className = card.wide ? "settings-card wide" : "settings-card";
    const title = document.createElement("h3");
    title.textContent = card.title;
    element.append(title, ...card.fields.map((field) => this.buildField(field, editable)));
    return element;
  }

  private buildField(field: FormField<S>, editable: boolean): HTMLElement {
    switch (field.kind) {
      case "maps":
        return this.buildMapPicker(field.selected, field.apply, editable);
      case "choice":
        return this.buildChoice(field.label, field.note, field.options, editable);
      case "locked":
        return buildLocked(field.label, field.text, field.note);
      case "toggles":
        return this.buildToggles(field.items, editable);
    }
  }

  /** Kartu peta: denah di atas, nama di bawah. Kartu yang dipilih diberi bingkai emas. */
  private buildMapPicker(selected: MapChoice, apply: (map: MapChoice) => S, editable: boolean): HTMLElement {
    const picker = document.createElement("div");
    picker.className = "map-picker";
    for (const choice of MAP_CHOICES) {
      const card = this.button("map-card", editable, () => apply(choice));
      card.classList.toggle("active", choice === selected);
      const name = document.createElement("span");
      name.textContent = mapChoiceLabel(choice);
      card.append(this.thumbnail(choice), name);
      picker.append(card);
    }
    return picker;
  }

  private buildChoice(
    label: string,
    note: string | undefined,
    options: readonly FormOption<S>[],
    editable: boolean,
  ): HTMLElement {
    const group = document.createElement("div");
    group.className = "segmented";
    for (const option of options) {
      const button = this.button("", editable, option.apply);
      button.textContent = option.text;
      button.classList.toggle("active", option.selected);
      group.append(button);
    }
    return buildFieldRow(label, note, group);
  }

  /** Petak twist: nama dan saklar di baris atas, keterangan di bawah. */
  private buildToggles(items: readonly ToggleItem<S>[], editable: boolean): HTMLElement {
    const grid = document.createElement("div");
    grid.className = "toggle-grid";
    for (const item of items) {
      const tile = this.button("toggle-tile", editable && !item.locked, () => item.apply(!item.on));
      tile.classList.toggle("on", item.on && !item.locked);
      tile.classList.toggle("locked", item.locked);
      const head = document.createElement("span");
      head.className = "toggle-head";
      const label = document.createElement("span");
      label.textContent = item.label;
      const toggle = document.createElement("span");
      toggle.className = "switch";
      head.append(label, toggle);
      const hint = document.createElement("span");
      hint.className = "toggle-hint";
      hint.textContent = item.hint;
      tile.append(head, hint);
      grid.append(tile);
    }
    return grid;
  }

  /** Tombol yang memanggil onChange dengan hasil `apply`. Tidak bisa diklik kalau `enabled` false. */
  private button(className: string, enabled: boolean, apply: () => S): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.disabled = !enabled;
    button.addEventListener("click", () => this.onChange(apply()));
    return button;
  }

  private thumbnail(choice: MapChoice): HTMLCanvasElement {
    const cached = this.thumbnails.get(choice);
    if (cached !== undefined) {
      return cached;
    }
    const canvas = createMapThumbnail(choice === "acak" ? null : choice);
    this.thumbnails.set(choice, canvas);
    return canvas;
  }
}

/** Baris isian: label dan keterangan di kiri, kontrol di kanan. */
function buildFieldRow(label: string, note: string | undefined, control: HTMLElement): HTMLElement {
  const row = document.createElement("div");
  row.className = "settings-field";
  const text = document.createElement("div");
  text.className = "settings-field-text";
  const labelElement = document.createElement("span");
  labelElement.className = "settings-label";
  labelElement.textContent = label;
  text.append(labelElement);
  if (note !== undefined) {
    const noteElement = document.createElement("span");
    noteElement.className = "settings-note";
    noteElement.textContent = note;
    text.append(noteElement);
  }
  row.append(text, control);
  return row;
}

function buildLocked(label: string, value: string, note: string | undefined): HTMLElement {
  const valueElement = document.createElement("span");
  valueElement.className = "settings-locked";
  valueElement.textContent = value;
  return buildFieldRow(label, note, valueElement);
}
