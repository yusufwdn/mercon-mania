import {
  MAX_BOMB_CAPACITY,
  MAX_BOMB_RANGE,
  MAX_SPEED_TILES_PER_SECOND,
  POWER_UP_KINDS,
  winsNeeded,
  type PowerUpKind,
} from "@mercon-mania/game";
import { BOMB_TIER_STYLES, BOMB_TIERS, type BombTierStyle } from "../render/bombTiers";
import { POWER_UP_COLORS } from "../render/effects";
import { colorToCss } from "../render/palette";
import { formatDuration, type RoundSettings } from "../settings/roundSettings";

/** Nama dan efek setiap power-up untuk layar ini. Record memaksa jenis baru ikut diisi. */
const POWER_UP_GUIDE: Readonly<Record<PowerUpKind, { name: string; effect: string }>> = {
  range: { name: "Bubuk Mesiu", effect: `Ledakan merconmu 1 petak lebih jauh (paling jauh ${MAX_BOMB_RANGE}).` },
  bombs: { name: "Mercon Renteng", effect: `Bisa menaruh 1 mercon lagi sekaligus (paling banyak ${MAX_BOMB_CAPACITY}).` },
  speed: {
    name: "Sepatu Lebaran",
    effect: `Lari 1 petak per detik lebih cepat (paling cepat ${MAX_SPEED_TILES_PER_SECOND}).`,
  },
  kick: { name: "Sandal Jepit", effect: "Jalan menabrak mercon untuk menendangnya sampai mentok." },
};

/**
 * Layar Cara main: tujuan, tombol, power-up, tingkat mercon, twist, dan cara menghitung
 * juara. Isinya diambil dari sumber yang sama dengan permainan (warna power-up dari
 * effects.ts, tingkat mercon dari bombTiers.ts, batas statistik dari game), jadi tidak
 * bisa berbeda dari yang terlihat di arena.
 *
 * Dibuat sekali dari main.ts, dibuka dari layar judul. open() menerima pengaturan yang
 * sedang dipakai, supaya twist yang dimatikan dan jumlah ronde tertulis sesuai.
 * Esc atau tombol Kembali mencatat permintaan kembali (takeBackRequest).
 */
export class GuideScreen {
  private readonly root: HTMLElement;
  private readonly content: HTMLElement;
  private backRequested = false;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "guide";
    this.root.className = "menu-panel";
    this.root.hidden = true;

    const heading = document.createElement("h2");
    heading.textContent = "Cara main";
    this.content = document.createElement("div");
    this.content.className = "guide-content";
    const actions = document.createElement("div");
    actions.className = "menu-actions";
    const back = document.createElement("button");
    back.type = "button";
    back.textContent = "Kembali (Esc)";
    back.addEventListener("click", () => {
      this.backRequested = true;
    });
    actions.append(back);

    const box = document.createElement("div");
    box.className = "menu-box guide-box";
    box.append(heading, this.content, actions);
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

  open(settings: RoundSettings): void {
    this.content.replaceChildren(
      section("Tujuan", [
        paragraph(
          "Taruh mercon untuk menghancurkan kardus dan menjebak lawan. " +
            "Ledakan menyebar lurus ke empat arah dan berhenti di tembok atau kardus. " +
            "Mercon yang kena ledakan ikut meledak.",
        ),
        modeItem("Bertahan Hidup", settings.mode === "survival", "Jadi yang terakhir bertahan."),
        modeItem(
          "THR",
          settings.mode === "thr",
          "Kumpulkan amplop THR terbanyak sampai waktu habis. Amplop keluar dari kardus yang hancur " +
            "(kardus berisi power-up tidak berisi amplop). Yang gosong menumpahkan separuh amplopnya ke " +
            "petak sekitar, lalu muncul lagi di titik awalnya 3 detik kemudian, kebal 2 detik (badannya berkedip).",
        ),
      ]),
      section("Tombol", [
        keyList([
          ["P1", "W A S D untuk jalan, Spasi untuk menaruh mercon"],
          ["P2", "panah untuk jalan, Enter untuk menaruh mercon"],
          ["R", "ulang ronde ini dengan peta baru (skor tidak berubah)"],
          ["Esc", "kembali ke menu"],
          ["M", "suara nyala atau mati"],
        ]),
      ]),
      section("Power-up", [
        paragraph("Kadang keluar dari kardus yang hancur. Ambil dengan berjalan di atasnya."),
        ...POWER_UP_KINDS.map((kind) => powerUpItem(kind)),
      ]),
      section("Tingkat mercon", [
        paragraph("Bentuk mercon menunjukkan jauhnya ledakan. Lihat mercon lawan sebelum lewat di dekatnya."),
        ...BOMB_TIERS.map((tier) => bombTierItem(BOMB_TIER_STYLES[tier])),
      ]),
      section("Twist", [
        twistItem(
          "Pocong",
          settings.pocong && settings.mode !== "thr",
          "Yang gosong bangkit 2 detik kemudian jadi pocong tembus pandang. Pocong tidak bisa mati lagi " +
            "dan tidak bisa mengambil power-up, tapi bisa menaruh cabe rawit (ledakan 1 petak, jeda 8 detik). " +
            "Pocong tidak dihitung sebagai yang bertahan. Tidak dipakai di mode THR.",
        ),
        twistItem(
          "Lemparan penonton",
          settings.spectatorThrows,
          "Di menit terakhir, penonton melempar mercon ke petak acak, makin lama makin sering. " +
            "Petak tujuannya ditandai cincin merah selama 1 detik. Mercon lemparan meledak 1,5 detik setelah mendarat.",
        ),
        twistItem(
          "Bahaya arena",
          settings.arenaHazards,
          "Setiap peta punya satu bahaya yang datang tiap 20 detik, dengan peringatan 2 detik. " +
            "Gang Kampung: rombongan takbir bermotor melintasi satu lorong, membakar yang dilewati dan " +
            "menabrak kardus. Lapangan: mati lampu 6 detik, yang terlihat hanya cahaya di sekitar pemain dan obor. " +
            "Pinggir Kali: air pasang naik sampai 3 baris dari bawah; di air jalan jadi lambat dan mercon melempem.",
        ),
      ]),
      section("Juara", [paragraph(describeScoring(settings))]),
    );
    this.backRequested = false;
    this.root.hidden = false;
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
}

/**
 * Kalimat aturan juara sesuai jumlah ronde. Contoh 3 ronde: menang 2 ronde lebih dulu.
 * Aturannya sendiri ada di series.ts (game).
 */
function describeScoring(settings: RoundSettings): string {
  const timeUp =
    settings.mode === "thr"
      ? `Ronde THR selalu berjalan sampai waktu ${formatDuration(settings.roundSeconds)} habis. ` +
        "Pemegang amplop terbanyak menang ronde itu; kalau terbanyaknya sama, dihitung seri."
      : `Ronde selesai saat tinggal satu yang hidup, atau saat waktu ${formatDuration(settings.roundSeconds)} habis. ` +
        "Waktu habis dengan satu yang hidup dihitung menang; dengan beberapa yang hidup, atau semua gosong, dihitung seri.";
  if (settings.totalRounds === 1) {
    return `Satu ronde: pemenangnya langsung juara. Kalau seri, ada ronde penentuan. ${timeUp}`;
  }
  return (
    `${settings.totalRounds} ronde: yang lebih dulu menang ${winsNeeded(settings.totalRounds)} ronde jadi juara. ` +
    `Kalau semua ronde selesai dan kemenangan terbanyak masih seri, ada ronde penentuan. ${timeUp}`
  );
}

function section(title: string, children: HTMLElement[]): HTMLElement {
  const element = document.createElement("section");
  const heading = document.createElement("h3");
  heading.textContent = title;
  element.append(heading, ...children);
  return element;
}

function paragraph(text: string): HTMLElement {
  const element = document.createElement("p");
  element.textContent = text;
  return element;
}

/** Daftar tombol: kolom kiri nama tombol, kolom kanan gunanya. */
function keyList(entries: [string, string][]): HTMLElement {
  const list = document.createElement("div");
  list.className = "guide-keys";
  for (const [key, meaning] of entries) {
    const keyElement = document.createElement("kbd");
    keyElement.textContent = key;
    const meaningElement = document.createElement("span");
    meaningElement.textContent = meaning;
    list.append(keyElement, meaningElement);
  }
  return list;
}

/**
 * Satu baris berisi ikon di kiri, judul tebal, dan keterangan. Ikon dibungkus kotak
 * selebar tetap, supaya teks tetap rata walau ukuran ikonnya beda (mercon dahsyat lebih
 * lebar dari mercon biasa).
 */
function guideItem(icon: HTMLElement, title: string, text: string): HTMLElement {
  const item = document.createElement("div");
  item.className = "guide-item";
  const iconBox = document.createElement("span");
  iconBox.className = "guide-icon";
  iconBox.append(icon);
  const body = document.createElement("div");
  const titleElement = document.createElement("b");
  titleElement.textContent = title;
  const textElement = document.createElement("span");
  textElement.textContent = ` ${text}`;
  body.append(titleElement, textElement);
  item.append(iconBox, body);
  return item;
}

/** Power-up dengan bulatan warna alasnya di arena. */
function powerUpItem(kind: PowerUpKind): HTMLElement {
  const icon = document.createElement("span");
  icon.className = "guide-powerup";
  icon.style.background = colorToCss(POWER_UP_COLORS[kind]);
  const info = POWER_UP_GUIDE[kind];
  return guideItem(icon, info.name, info.effect);
}

/**
 * Tingkat mercon dengan gambar mercon dari CSS: tabung berwarna tabung tingkat itu,
 * pita sebanyak jumlah pitanya, dan tinggi mengikuti skalanya.
 */
function bombTierItem(style: BombTierStyle): HTMLElement {
  const icon = document.createElement("span");
  icon.className = "guide-bomb";
  icon.style.background = colorToCss(style.bodyColor);
  icon.style.height = `${Math.round(30 * style.scale)}px`;
  icon.style.width = `${Math.round(16 * style.scale)}px`;
  for (let i = 0; i < style.bands; i++) {
    const band = document.createElement("span");
    band.style.background = colorToCss(style.bandColor);
    band.style.top = `${10 + (70 * i) / Math.max(1, style.bands - 1)}%`;
    if (style.glowingBands) {
      band.style.boxShadow = `0 0 6px ${colorToCss(style.bandColor)}`;
    }
    icon.append(band);
  }
  return guideItem(icon, style.label, `(${style.rangeText})`);
}

/** Twist dengan tanda apakah sedang menyala di pengaturan sekarang. */
/** Satu mode permainan dengan tanda "PAKAI" kalau mode itu yang dipilih di Atur ronde. */
function modeItem(name: string, selected: boolean, text: string): HTMLElement {
  const icon = document.createElement("span");
  icon.className = selected ? "guide-twist on" : "guide-twist";
  icon.textContent = selected ? "PAKAI" : "-";
  return guideItem(icon, name, text);
}

function twistItem(name: string, enabled: boolean, text: string): HTMLElement {
  const icon = document.createElement("span");
  icon.className = enabled ? "guide-twist on" : "guide-twist";
  icon.textContent = enabled ? "ON" : "OFF";
  return guideItem(icon, name, text);
}
