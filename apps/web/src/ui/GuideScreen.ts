import {
  BLAST_POWER_UPS,
  MAX_BOMB_CAPACITY,
  MAX_BOMB_RANGE,
  MAX_ROKET_RANGE,
  MAX_SPEED_TILES_PER_SECOND,
  POWER_UP_KINDS,
  ROKET_RANGE_BONUS,
  winsNeeded,
  type PowerUpKind,
} from "@mercon-mania/game";
import { loadLook } from "../character/lookStorage";
import { BOMB_TIER_STYLES, BOMB_TIERS, type BombTierStyle } from "../render/bombTiers";
import { POWER_UP_COLORS } from "../render/effects";
import { GuideStage } from "../render/guide/GuideStage";
import { STAT_POWER_UPS, type GuideSceneId } from "../render/guide/guideScenes";
import { colorToCss } from "../render/palette";
import { formatDuration, type RoundSettings } from "../settings/roundSettings";
import { withKeyHint } from "./keyHint";

/** Nama dan efek setiap power-up untuk layar ini. Record memaksa jenis baru ikut diisi. */
const POWER_UP_GUIDE: Readonly<Record<PowerUpKind, { name: string; effect: string }>> = {
  range: { name: "Bubuk Mesiu", effect: `Ledakan merconmu 1 petak lebih jauh (paling jauh ${MAX_BOMB_RANGE}).` },
  bombs: { name: "Mercon Renteng", effect: `Bisa menaruh 1 mercon lagi sekaligus (paling banyak ${MAX_BOMB_CAPACITY}).` },
  speed: {
    name: "Sepatu Lebaran",
    effect: `Lari 1 petak per detik lebih cepat (paling cepat ${MAX_SPEED_TILES_PER_SECOND}).`,
  },
  kick: { name: "Sandal Jepit", effect: "Jalan menabrak mercon untuk menendangnya sampai mentok." },
  roket: {
    name: "Kembang Api Roket",
    effect:
      `Ledakan lurus ke depan dan belakang, searah hadapmu saat menaruh, ${ROKET_RANGE_BONUS} petak lebih jauh ` +
      `(paling jauh ${MAX_ROKET_RANGE}). Ke samping tidak kena.`,
  },
  kincir: {
    name: "Kembang Api Kincir",
    effect: "Ledakan ke empat arah miring dan melompati tiang. Lorong lurus di sebelahnya aman.",
  },
  tembus: { name: "Mercon Tembus", effect: "Ledakan plus yang menembus kardus, jadi beberapa kardus hancur sekaligus." },
};

/** Jenis mercon, urut seperti POWER_UP_KINDS. */
const BLAST_TYPE_POWER_UPS: readonly PowerUpKind[] = POWER_UP_KINDS.filter((kind) => BLAST_POWER_UPS[kind] !== undefined);

/**
 * Satu halaman Cara main.
 * - scene: adegan 3D di sebelah kanan (render/guide/guideScenes.ts).
 * - tab: nama pendek di deretan judul atas.
 * - title: judul di atas teks halaman.
 * - body: isi teks di sebelah kiri.
 */
interface GuidePage {
  scene: GuideSceneId;
  tab: string;
  title: string;
  body: HTMLElement[];
}

/**
 * Layar Cara main berbentuk slide: satu halaman per topik, teks di kiri dan adegan 3D
 * pendek yang berulang di kanan. Deretan judul semua halaman di atas sekaligus jadi
 * daftar isi yang bisa diklik.
 *
 * Isinya diambil dari sumber yang sama dengan permainan (warna power-up dari effects.ts,
 * tingkat mercon dari bombTiers.ts, batas statistik dari game, dan model 3D yang sama
 * dengan arena), jadi tidak bisa berbeda dari yang terlihat di arena.
 *
 * Dibuat sekali dari main.ts, dibuka dari layar judul. open() menerima pengaturan yang
 * sedang dipakai, supaya twist yang dimatikan dan jumlah ronde tertulis sesuai.
 * Panggung 3D dibuat saat layar dibuka dan dilepas saat ditutup.
 *
 * Tombol: panah kiri/kanan atau A/D = pindah halaman, 1-9 = lompat ke halaman,
 * Esc = kembali (dicatat lewat takeBackRequest).
 */
export class GuideScreen {
  private readonly root: HTMLElement;
  private readonly tabs: HTMLElement;
  private readonly pageTitle: HTMLElement;
  private readonly pageBody: HTMLElement;
  private readonly pageText: HTMLElement;
  private readonly stageBox: HTMLElement;
  private readonly counter: HTMLElement;
  private readonly prevButton: HTMLButtonElement;
  private readonly nextButton: HTMLButtonElement;
  private pages: GuidePage[] = [];
  private pageIndex = 0;
  private stage: GuideStage | null = null;
  private backRequested = false;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "guide";
    this.root.className = "menu-panel";
    this.root.hidden = true;

    const heading = document.createElement("h2");
    heading.textContent = "Cara main";
    this.tabs = document.createElement("nav");
    this.tabs.className = "guide-tabs";

    this.pageTitle = document.createElement("h3");
    this.pageBody = document.createElement("div");
    this.pageBody.className = "guide-body";
    this.pageText = document.createElement("div");
    this.pageText.className = "guide-text";
    this.pageText.append(this.pageTitle, this.pageBody);
    this.stageBox = document.createElement("div");
    this.stageBox.className = "guide-stage";
    const slide = document.createElement("div");
    slide.className = "guide-slide";
    slide.append(this.pageText, this.stageBox);

    this.prevButton = createButton("< Sebelumnya", () => this.goTo(this.pageIndex - 1));
    this.nextButton = createButton("Berikutnya >", () => this.goTo(this.pageIndex + 1));
    this.counter = document.createElement("span");
    this.counter.className = "guide-counter";
    const back = withKeyHint(
      createButton("Kembali", () => {
        this.backRequested = true;
      }),
      "Esc",
    );
    const spacer = document.createElement("span");
    spacer.className = "spacer";
    const actions = document.createElement("div");
    actions.className = "menu-actions";
    actions.append(this.prevButton, this.counter, this.nextButton, spacer, back);

    const box = document.createElement("div");
    box.className = "menu-box guide-box";
    box.append(heading, this.tabs, slide, actions);
    this.root.append(box);
    parent.append(this.root);

    window.addEventListener("keydown", (event) => this.handleKeyDown(event));
    window.addEventListener("resize", () => this.stage?.resize());
  }

  get isVisible(): boolean {
    return !this.root.hidden;
  }

  /** Membuka layar di halaman pertama, dengan isi sesuai pengaturan yang sedang dipakai. */
  open(settings: RoundSettings): void {
    this.pages = buildPages(settings);
    this.renderTabs();
    this.backRequested = false;
    this.root.hidden = false;
    // Panggung dibuat setelah layar tampil, supaya ukuran container sudah diketahui.
    this.stage = new GuideStage(this.stageBox, loadLook(0));
    this.stage.start();
    this.goTo(0);
  }

  close(): void {
    this.stage?.dispose();
    this.stage = null;
    this.root.hidden = true;
    this.backRequested = false;
  }

  /** true kalau pemain minta kembali sejak panggilan terakhir, lalu dikosongkan. */
  takeBackRequest(): boolean {
    const requested = this.backRequested;
    this.backRequested = false;
    return requested;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (!this.isVisible) {
      return;
    }
    if (event.code === "Escape") {
      this.backRequested = true;
    } else if (event.code === "ArrowLeft" || event.code === "KeyA") {
      this.goTo(this.pageIndex - 1);
    } else if (event.code === "ArrowRight" || event.code === "KeyD") {
      this.goTo(this.pageIndex + 1);
    } else if (/^Digit[1-9]$/.test(event.code)) {
      this.goTo(Number(event.code.slice(5)) - 1);
    }
  }

  /**
   * Pindah ke halaman `index` (dibatasi ke halaman pertama dan terakhir). Teks diberi
   * animasi geser dari arah perpindahan, dan adegan 3D diganti.
   */
  private goTo(index: number): void {
    const target = Math.min(this.pages.length - 1, Math.max(0, index));
    const page = this.pages[target];
    if (page === undefined) {
      return;
    }
    const direction = target >= this.pageIndex ? "next" : "previous";
    this.pageIndex = target;
    this.pageTitle.textContent = page.title;
    this.pageBody.replaceChildren(...page.body);
    this.stage?.show(page.scene);
    this.pageText.classList.remove("slide-next", "slide-previous");
    // Membaca offsetWidth memaksa browser menerapkan penghapusan kelas dulu, supaya
    // animasi CSS-nya diputar ulang walau arahnya sama dengan sebelumnya.
    void this.pageText.offsetWidth;
    this.pageText.classList.add(direction === "next" ? "slide-next" : "slide-previous");

    this.tabs.querySelectorAll("button").forEach((tab, tabIndex) => {
      tab.classList.toggle("active", tabIndex === target);
    });
    this.counter.textContent = `${target + 1} / ${this.pages.length}`;
    this.prevButton.disabled = target === 0;
    this.nextButton.disabled = target === this.pages.length - 1;
  }

  private renderTabs(): void {
    this.tabs.replaceChildren(
      ...this.pages.map((page, index) => {
        const tab = createButton(page.tab, () => this.goTo(index));
        const number = document.createElement("span");
        number.textContent = String(index + 1);
        tab.prepend(number);
        return tab;
      }),
    );
  }
}

/** Isi semua halaman sesuai pengaturan sekarang (mode, twist yang menyala, jumlah ronde). */
function buildPages(settings: RoundSettings): GuidePage[] {
  return [
    {
      scene: "goal",
      tab: "Tujuan",
      title: "Jebak lawan, jangan sampai gosong",
      body: [
        paragraph(
          "Taruh mercon untuk menghancurkan kardus dan menjebak lawan. " +
            "Ledakan menyebar lurus ke empat arah dan berhenti di tembok atau kardus. " +
            "Mercon yang kena ledakan ikut meledak.",
        ),
        paragraph("Ledakan hanya lurus, jadi setelah menaruh mercon, belok ke lorong samping supaya keluar dari jalurnya."),
      ],
    },
    {
      scene: "mode",
      tab: "Mode",
      title: "Dua cara menang",
      body: [
        modeItem("Bertahan Hidup", settings.mode === "survival", "Jadi yang terakhir bertahan."),
        modeItem(
          "THR",
          settings.mode === "thr",
          "Kumpulkan amplop THR terbanyak sampai waktu habis. Amplop keluar dari kardus yang hancur " +
            "(kardus berisi power-up tidak berisi amplop). Yang gosong menumpahkan separuh amplopnya ke " +
            "petak sekitar, lalu muncul lagi di titik awalnya 3 detik kemudian, kebal 2 detik (badannya berkedip).",
        ),
      ],
    },
    {
      scene: "controls",
      tab: "Tombol",
      title: "Tombol",
      body: [
        keyList([
          ["P1", "W A S D untuk jalan, Spasi untuk menaruh mercon"],
          ["P2", "panah untuk jalan, Enter untuk menaruh mercon"],
          ["V", "ganti kamera: miring atau tepat dari atas"],
          ["R", "ulang ronde ini dengan peta baru (skor tidak berubah)"],
          ["Esc", "kembali ke menu"],
          ["M", "efek suara nyala atau mati"],
          ["N", "musik nyala atau mati (lagu dipilih di Pengaturan)"],
        ]),
        paragraph("Main online: W A S D atau panah untuk jalan, Spasi atau Enter untuk mercon, Esc untuk keluar room."),
        paragraph(
          "Layar sentuh (HP): geser jempol di separuh kiri layar untuk jalan, ketuk DOR untuk menaruh mercon. " +
            "Tombol Menu, Kamera, Peta baru, efek suara, dan musik ada di kiri atas; Menu diketuk dua kali supaya tidak kesenggol.",
        ),
      ],
    },
    {
      scene: "powerUps",
      tab: "Power-up",
      title: "Power-up",
      body: [
        paragraph("Kadang keluar dari kardus yang hancur. Ambil dengan berjalan di atasnya."),
        ...STAT_POWER_UPS.map((kind) => powerUpItem(kind)),
      ],
    },
    {
      scene: "blastTypes",
      tab: "Jenis",
      title: "Jenis mercon",
      body: [
        paragraph(
          "Power-up langka yang mengganti bentuk ledakan merconmu sampai kamu mengambil jenis lain, " +
            "juga setelah muncul lagi di mode THR. Mercon yang sudah ditaruh tidak berubah.",
        ),
        ...BLAST_TYPE_POWER_UPS.map((kind) => powerUpItem(kind)),
        paragraph("Bentuk mercon lawan menunjukkan jenisnya: roket rebah searah ledakan, kincir berbaling-baling, tembus berpaku."),
      ],
    },
    {
      scene: "bombs",
      tab: "Mercon",
      title: "Tingkat mercon",
      body: [
        paragraph("Bentuk mercon menunjukkan jauhnya ledakan. Lihat mercon lawan sebelum lewat di dekatnya."),
        ...BOMB_TIERS.map((tier) => bombTierItem(BOMB_TIER_STYLES[tier])),
      ],
    },
    {
      scene: "pocong",
      tab: "Pocong",
      title: "Twist: pocong",
      body: [
        twistItem(
          "Pocong",
          settings.pocong && settings.mode !== "thr",
          "Yang gosong bangkit 2 detik kemudian jadi pocong tembus pandang. Pocong tidak bisa mati lagi " +
            "dan tidak bisa mengambil power-up, tapi bisa menaruh cabe rawit (ledakan 1 petak, jeda 8 detik). " +
            "Pocong tidak dihitung sebagai yang bertahan. Tidak dipakai di mode THR.",
        ),
      ],
    },
    {
      scene: "throws",
      tab: "Penonton",
      title: "Twist: lemparan penonton",
      body: [
        twistItem(
          "Lemparan penonton",
          settings.spectatorThrows,
          "Di menit terakhir, penonton melempar mercon ke sekitar pemain yang masih hidup, paling jauh 5 petak, " +
            "makin lama makin sering. Petak tujuannya ditandai cincin merah selama 1 detik. " +
            "Mercon lemparan meledak 1,5 detik setelah mendarat.",
        ),
      ],
    },
    {
      scene: "hazards",
      tab: "Bahaya",
      title: "Twist: bahaya arena",
      body: [
        twistItem(
          "Bahaya arena",
          settings.arenaHazards,
          "Setiap peta punya satu bahaya yang datang tiap 20 detik, dengan peringatan 2 detik.",
        ),
        hazardItem(
          "Gang Kampung",
          "Rombongan takbir bermotor melintasi satu lorong, membakar yang dilewati dan menabrak kardus.",
        ),
        hazardItem("Lapangan", "Mati lampu 6 detik, yang terlihat hanya cahaya di sekitar pemain dan obor."),
        hazardItem("Pinggir Kali", "Air pasang naik sampai 3 baris dari bawah; di air jalan jadi lambat dan mercon melempem."),
      ],
    },
    {
      scene: "champion",
      tab: "Juara",
      title: "Siapa juaranya",
      body: [paragraph(describeScoring(settings))],
    },
  ];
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

function createButton(text: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.addEventListener("click", onClick);
  return button;
}

/** Satu bahaya arena per peta: nama peta tebal lalu keterangannya. */
function hazardItem(mapName: string, text: string): HTMLElement {
  const item = document.createElement("p");
  item.className = "guide-hazard";
  const name = document.createElement("b");
  name.textContent = mapName;
  item.append(name, ` ${text}`);
  return item;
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

/** Satu mode permainan dengan tanda "PAKAI" kalau mode itu yang dipilih di Atur ronde. */
function modeItem(name: string, selected: boolean, text: string): HTMLElement {
  const icon = document.createElement("span");
  icon.className = selected ? "guide-twist on" : "guide-twist";
  icon.textContent = selected ? "PAKAI" : "-";
  return guideItem(icon, name, text);
}

/** Twist dengan tanda apakah sedang menyala di pengaturan sekarang. */
function twistItem(name: string, enabled: boolean, text: string): HTMLElement {
  const icon = document.createElement("span");
  icon.className = enabled ? "guide-twist on" : "guide-twist";
  icon.textContent = enabled ? "ON" : "OFF";
  return guideItem(icon, name, text);
}
