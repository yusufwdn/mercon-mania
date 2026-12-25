import { Rng } from "@mercon-mania/game";

// Data kustomisasi karakter: pilihan apa saja yang ada, dan pilihan satu karakter.
// Murni data, tanpa Three.js, supaya bisa disimpan ke localStorage, dites, dan nanti
// dikirim ke server saat join room (v0.5). Cara menggambarnya ada di render/character/.
// Daftar slot mengikuti docs/design/game-design.md Bagian 6.

export const HAIR_STYLES = ["cepak", "pendek", "keriting", "belah-tengah", "panjang-diikat"] as const;
export const HEADWEARS = ["none", "peci-hitam", "peci-putih", "kerudung", "topi"] as const;
export const TOP_STYLES = ["koko", "kaos", "batik"] as const;
export const BOTTOM_STYLES = ["sarung", "celana", "rok"] as const;
export const ACCESSORIES = ["none", "kacamata", "sarung-selempang"] as const;

export type HairStyle = (typeof HAIR_STYLES)[number];
export type Headwear = (typeof HEADWEARS)[number];
export type TopStyle = (typeof TOP_STYLES)[number];
export type BottomStyle = (typeof BOTTOM_STYLES)[number];
export type Accessory = (typeof ACCESSORIES)[number];

/** Warna kulit, dari terang ke gelap. */
export const SKIN_TONES: readonly number[] = [0xf1c9a5, 0xe0ac7e, 0xc68e5e, 0x8d5a3b, 0x6b4229];

/** Warna rambut. Satu warna dulu; slot warna rambut belum ada di desain. */
export const HAIR_COLOR = 0x1f1712;

/**
 * Palet warna kain untuk atasan, bawahan, dan kerudung. Palet tetap, bukan color picker
 * (keputusan v0.2): semua warna di sini tetap terbaca di bawah cahaya malam arena.
 */
export const CLOTH_COLORS: readonly { name: string; hex: number }[] = [
  { name: "merah", hex: 0xd9453b },
  { name: "biru", hex: 0x3b82c4 },
  { name: "hijau", hex: 0x3fae5a },
  { name: "kuning", hex: 0xf0c330 },
  { name: "ungu", hex: 0x8e5bb5 },
  { name: "oranye", hex: 0xe5822a },
  { name: "toska", hex: 0x2bb3a0 },
  { name: "merah muda", hex: 0xf07eaa },
  { name: "putih", hex: 0xf2efe6 },
  { name: "krem", hex: 0xdcc39a },
  { name: "cokelat", hex: 0x8a5a36 },
  { name: "hitam", hex: 0x34313a },
];

/**
 * Pilihan kustomisasi satu karakter. Warna disimpan sebagai indeks ke SKIN_TONES atau
 * CLOTH_COLORS, bukan angka hex, supaya hanya warna dari palet yang bisa dipakai dan
 * data tersimpan mudah diperiksa.
 *
 * headwearColor hanya dipakai kerudung. Peci dan topi punya warna sendiri.
 */
export interface CharacterLook {
  skin: number;
  hair: HairStyle;
  headwear: Headwear;
  headwearColor: number;
  top: TopStyle;
  topColor: number;
  bottom: BottomStyle;
  bottomColor: number;
  accessory: Accessory;
}

/**
 * Tampilan bawaan pemain keyboard, sampai pemain memilih sendiri di layar kustomisasi.
 * P1 dan P2 sengaja berbeda supaya tidak tertukar.
 */
const DEFAULT_LOOKS: readonly CharacterLook[] = [
  {
    skin: 1,
    hair: "pendek",
    headwear: "peci-hitam",
    headwearColor: 0,
    top: "koko",
    topColor: 8,
    bottom: "sarung",
    bottomColor: 1,
    accessory: "none",
  },
  {
    skin: 2,
    hair: "panjang-diikat",
    headwear: "kerudung",
    headwearColor: 6,
    top: "batik",
    topColor: 5,
    bottom: "rok",
    bottomColor: 10,
    accessory: "none",
  },
];

/**
 * Aturan kombinasi (game-design.md Bagian 6): kerudung menutup kepala penuh, jadi rambut
 * tidak digambar. Dipakai buildCharacter dan nanti layar kustomisasi.
 */
export function isHairVisible(headwear: Headwear): boolean {
  return headwear !== "kerudung";
}

/** Tampilan bawaan untuk pemain keyboard ke-index (0 = P1). */
export function defaultLook(index: number): CharacterLook {
  const look = DEFAULT_LOOKS[index % DEFAULT_LOOKS.length];
  if (look === undefined) {
    throw new Error(`No default look for player ${index}`);
  }
  return { ...look };
}

/**
 * Tampilan acak untuk bot. Memakai Rng dari seed ronde dicampur id pemain, jadi
 * ?seed= yang sama memberi bot dengan baju yang sama. Dipanggil dari main.ts saat ronde
 * dibuat.
 *
 * Seed dicampur konstanta yang berbeda dari Bot (otak bot), supaya pilihan baju tidak
 * berkorelasi dengan kelakuan bot.
 */
export function randomLook(roundSeed: number, playerId: number): CharacterLook {
  const rng = new Rng(roundSeed ^ Math.imul(playerId + 1, 0x85ebca6b));
  return {
    skin: rng.nextInt(SKIN_TONES.length),
    hair: pick(rng, HAIR_STYLES),
    headwear: pick(rng, HEADWEARS),
    headwearColor: rng.nextInt(CLOTH_COLORS.length),
    top: pick(rng, TOP_STYLES),
    topColor: rng.nextInt(CLOTH_COLORS.length),
    bottom: pick(rng, BOTTOM_STYLES),
    bottomColor: rng.nextInt(CLOTH_COLORS.length),
    accessory: pick(rng, ACCESSORIES),
  };
}

/** Warna kulit untuk indeks, melempar Error kalau indeks di luar palet. */
export function skinHex(index: number): number {
  const hex = SKIN_TONES[index];
  if (hex === undefined) {
    throw new Error(`Skin tone index ${index} is outside SKIN_TONES`);
  }
  return hex;
}

/** Warna kain untuk indeks, melempar Error kalau indeks di luar palet. */
export function clothHex(index: number): number {
  const color = CLOTH_COLORS[index];
  if (color === undefined) {
    throw new Error(`Cloth color index ${index} is outside CLOTH_COLORS`);
  }
  return color.hex;
}

function pick<T>(rng: Rng, options: readonly T[]): T {
  const option = options[rng.nextInt(options.length)];
  if (option === undefined) {
    throw new Error("Cannot pick from an empty list");
  }
  return option;
}

/**
 * Memeriksa data yang belum tentu benar (dari localStorage, nanti dari jaringan) dan
 * mengembalikannya sebagai CharacterLook kalau semua slot valid, atau null kalau tidak.
 *
 * Dipanggil dari lookStorage.ts. Data bisa rusak karena diedit tangan, atau berasal dari
 * versi game lama yang punya pilihan berbeda. Field tambahan yang tidak dikenal dibuang.
 */
export function parseLook(value: unknown): CharacterLook | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const data = value as Record<string, unknown>;
  const skin = readIndex(data["skin"], SKIN_TONES.length);
  const headwearColor = readIndex(data["headwearColor"], CLOTH_COLORS.length);
  const topColor = readIndex(data["topColor"], CLOTH_COLORS.length);
  const bottomColor = readIndex(data["bottomColor"], CLOTH_COLORS.length);
  const hair = readOption(data["hair"], HAIR_STYLES);
  const headwear = readOption(data["headwear"], HEADWEARS);
  const top = readOption(data["top"], TOP_STYLES);
  const bottom = readOption(data["bottom"], BOTTOM_STYLES);
  const accessory = readOption(data["accessory"], ACCESSORIES);
  if (
    skin === null ||
    headwearColor === null ||
    topColor === null ||
    bottomColor === null ||
    hair === null ||
    headwear === null ||
    top === null ||
    bottom === null ||
    accessory === null
  ) {
    return null;
  }
  return { skin, hair, headwear, headwearColor, top, topColor, bottom, bottomColor, accessory };
}

/** Bilangan bulat 0 sampai length - 1, atau null. */
function readIndex(value: unknown, length: number): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < length
    ? value
    : null;
}

/** Salah satu nilai di `options`, atau null. */
function readOption<T extends string>(value: unknown, options: readonly T[]): T | null {
  return options.find((option) => option === value) ?? null;
}
