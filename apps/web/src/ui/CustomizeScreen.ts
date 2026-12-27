import {
  ACCESSORIES,
  BOTTOM_STYLES,
  CLOTH_COLORS,
  HAIR_STYLES,
  HEADWEARS,
  isHairVisible,
  randomLook,
  SKIN_TONES,
  TOP_STYLES,
  type CharacterLook,
} from "../character/look";
import {
  ACCESSORY_LABELS,
  BOTTOM_LABELS,
  HAIR_LABELS,
  HEADWEAR_LABELS,
  TOP_LABELS,
} from "../character/lookLabels";
import { loadLook, saveLook } from "../character/lookStorage";
import { CharacterPreview } from "../render/CharacterPreview";
import { colorToCss, PLAYER_COLORS } from "../render/palette";
import { createRandomSeed } from "../seed";
import { withKeyHint } from "./keyHint";

/**
 * Layar kustomisasi: preview 3D karakter di kiri, pilihan per slot di kanan.
 *
 * Dibuat sekali dari main.ts. open() membangun preview dan membaca baju tersimpan,
 * close() melepas preview (WebGL) dari memori. Setiap perubahan langsung disimpan ke
 * localStorage, jadi tidak ada tombol simpan yang bisa terlupa.
 *
 * Kalau main berdua, ada tab P1 dan P2. Esc atau tombol Selesai mencatat permintaan
 * kembali ke layar judul (takeBackRequest), dikerjakan main.ts di awal frame.
 */
export class CustomizeScreen {
  private readonly root: HTMLElement;
  private readonly previewBox: HTMLElement;
  private readonly tabs: HTMLElement;
  private readonly controls: HTMLElement;

  private preview: CharacterPreview | null = null;
  private looks: CharacterLook[] = [];
  private activeIndex = 0;
  private backRequested = false;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "customize";
    this.root.hidden = true;

    this.previewBox = document.createElement("div");
    this.previewBox.className = "customize-preview";
    const previewHint = document.createElement("p");
    previewHint.className = "customize-hint";
    previewHint.textContent = "Geser untuk memutar";
    const previewPanel = document.createElement("div");
    previewPanel.className = "customize-preview-panel";
    previewPanel.append(this.previewBox, previewHint);

    const heading = document.createElement("h2");
    heading.textContent = "Ganti baju";
    this.tabs = document.createElement("div");
    this.tabs.className = "customize-tabs";
    this.controls = document.createElement("div");
    this.controls.className = "customize-controls";
    const actions = document.createElement("div");
    actions.className = "customize-actions";
    actions.append(
      createButton("Acak", () => this.randomize()),
      withKeyHint(
        createButton("Selesai", () => {
          this.backRequested = true;
        }),
        "Esc",
      ),
    );
    const sidePanel = document.createElement("div");
    sidePanel.className = "customize-side";
    sidePanel.append(heading, this.tabs, this.controls, actions);

    this.root.append(previewPanel, sidePanel);
    parent.append(this.root);

    window.addEventListener("keydown", (event) => {
      if (this.isVisible && event.code === "Escape") {
        this.backRequested = true;
      }
    });
    window.addEventListener("resize", () => this.preview?.resize());
  }

  get isVisible(): boolean {
    return !this.root.hidden;
  }

  /** Membuka layar untuk `humanCount` pemain keyboard, mulai dari P1. */
  open(humanCount: number): void {
    this.looks = Array.from({ length: humanCount }, (_, index) => loadLook(index));
    this.activeIndex = 0;
    this.backRequested = false;
    this.root.hidden = false;
    // Preview dibuat setelah layar tampil, supaya ukuran container sudah diketahui.
    this.preview = new CharacterPreview(this.previewBox);
    this.preview.start();
    this.render();
  }

  /** Menutup layar dan melepas preview dari memori GPU. */
  close(): void {
    this.preview?.dispose();
    this.preview = null;
    this.root.hidden = true;
    this.backRequested = false;
  }

  /** true kalau pemain minta kembali sejak panggilan terakhir, lalu dikosongkan. */
  takeBackRequest(): boolean {
    const requested = this.backRequested;
    this.backRequested = false;
    return requested;
  }

  private currentLook(): CharacterLook {
    const look = this.looks[this.activeIndex];
    if (look === undefined) {
      throw new Error(`No look for player index ${this.activeIndex}`);
    }
    return look;
  }

  /** Mengubah sebagian slot baju pemain aktif, menyimpannya, lalu menggambar ulang. */
  private update(patch: Partial<CharacterLook>): void {
    const look = { ...this.currentLook(), ...patch };
    this.looks[this.activeIndex] = look;
    saveLook(this.activeIndex, look);
    this.render();
  }

  private randomize(): void {
    this.update(randomLook(createRandomSeed(), this.activeIndex));
  }

  /** Menyamakan preview, tab, dan semua baris pilihan dengan baju pemain aktif. */
  private render(): void {
    const look = this.currentLook();
    this.preview?.setLook(look);
    this.renderTabs();

    this.controls.replaceChildren();
    this.addSwatchRow("Warna kulit", SKIN_TONES, look.skin, (skin) => this.update({ skin }));
    if (isHairVisible(look.headwear)) {
      this.addCycleRow("Rambut", HAIR_LABELS[look.hair], (step) =>
        this.update({ hair: cycle(HAIR_STYLES, look.hair, step) }),
      );
    } else {
      this.addNoteRow("Rambut", "Tertutup kerudung");
    }
    this.addCycleRow("Penutup kepala", HEADWEAR_LABELS[look.headwear], (step) =>
      this.update({ headwear: cycle(HEADWEARS, look.headwear, step) }),
    );
    if (look.headwear === "kerudung") {
      this.addSwatchRow("Warna kerudung", clothHexes(), look.headwearColor, (headwearColor) =>
        this.update({ headwearColor }),
      );
    }
    this.addCycleRow("Atasan", TOP_LABELS[look.top], (step) =>
      this.update({ top: cycle(TOP_STYLES, look.top, step) }),
    );
    this.addSwatchRow("Warna atasan", clothHexes(), look.topColor, (topColor) => this.update({ topColor }));
    this.addCycleRow("Bawahan", BOTTOM_LABELS[look.bottom], (step) =>
      this.update({ bottom: cycle(BOTTOM_STYLES, look.bottom, step) }),
    );
    this.addSwatchRow("Warna bawahan", clothHexes(), look.bottomColor, (bottomColor) =>
      this.update({ bottomColor }),
    );
    this.addCycleRow("Aksesoris", ACCESSORY_LABELS[look.accessory], (step) =>
      this.update({ accessory: cycle(ACCESSORIES, look.accessory, step) }),
    );
  }

  /** Tab P1/P2, hanya kalau ada lebih dari satu pemain keyboard. */
  private renderTabs(): void {
    this.tabs.replaceChildren();
    if (this.looks.length < 2) {
      return;
    }
    this.looks.forEach((_, index) => {
      const tab = createButton(`P${index + 1}`, () => {
        this.activeIndex = index;
        this.render();
      });
      tab.style.borderColor = colorToCss(PLAYER_COLORS[index] ?? 0xffffff);
      tab.classList.toggle("active", index === this.activeIndex);
      this.tabs.append(tab);
    });
  }

  /** Baris "label  <  nilai  >". onStep menerima -1 (kiri) atau 1 (kanan). */
  private addCycleRow(label: string, value: string, onStep: (step: 1 | -1) => void): void {
    const valueText = document.createElement("span");
    valueText.className = "customize-value";
    valueText.textContent = value;
    this.addRow(label, [createButton("<", () => onStep(-1)), valueText, createButton(">", () => onStep(1))]);
  }

  /** Baris berisi kotak-kotak warna. Kotak yang sedang dipilih diberi tanda. */
  private addSwatchRow(
    label: string,
    colors: readonly number[],
    selected: number,
    onPick: (index: number) => void,
  ): void {
    const swatches = colors.map((hex, index) => {
      const swatch = createButton("", () => onPick(index));
      swatch.className = "customize-swatch";
      swatch.style.background = colorToCss(hex);
      swatch.classList.toggle("active", index === selected);
      return swatch;
    });
    this.addRow(label, swatches);
  }

  /** Baris berisi keterangan saja, untuk slot yang sedang tidak bisa dipilih. */
  private addNoteRow(label: string, note: string): void {
    const text = document.createElement("span");
    text.className = "customize-note";
    text.textContent = note;
    this.addRow(label, [text]);
  }

  private addRow(label: string, items: HTMLElement[]): void {
    const row = document.createElement("div");
    row.className = "customize-row";
    const name = document.createElement("span");
    name.className = "customize-label";
    name.textContent = label;
    const content = document.createElement("div");
    content.className = "customize-items";
    content.append(...items);
    row.append(name, content);
    this.controls.append(row);
  }
}

/**
 * Pilihan sebelum atau sesudah `current` di daftar, memutar di ujung.
 * Contoh: cycle(["a", "b", "c"], "c", 1) -> "a", cycle(["a", "b", "c"], "a", -1) -> "c".
 */
export function cycle<T>(options: readonly T[], current: T, step: 1 | -1): T {
  const index = options.indexOf(current);
  const next = options[(index + step + options.length) % options.length];
  if (next === undefined) {
    throw new Error("Cannot cycle through an empty list");
  }
  return next;
}

function clothHexes(): number[] {
  return CLOTH_COLORS.map((color) => color.hex);
}

function createButton(text: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.addEventListener("click", onClick);
  return button;
}
