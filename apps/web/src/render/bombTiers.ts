// Tingkat mercon menurut jangkauan ledakannya, supaya pemain bisa menilai bahaya sebuah
// mercon dari bentuknya. Dipakai effects.ts untuk model mercon, dan nanti layar Cara Main
// untuk menjelaskan arti setiap tingkat, jadi keduanya selalu sama.

export type BombTier = "biasa" | "kuat" | "dahsyat";

/**
 * Tampilan satu tingkat mercon.
 * - label, rangeText: teks untuk layar Cara Main.
 * - bodyColor, bandColor: warna tabung dan pita.
 * - bands: jumlah pita, makin banyak makin kuat.
 * - scale: pembesaran dibanding mercon biasa.
 * - glowingBands: pita sedikit menyala, hanya untuk tingkat tertinggi.
 */
export interface BombTierStyle {
  label: string;
  rangeText: string;
  bodyColor: number;
  bandColor: number;
  bands: number;
  scale: number;
  glowingBands: boolean;
}

export const BOMB_TIERS: readonly BombTier[] = ["biasa", "kuat", "dahsyat"];

export const BOMB_TIER_STYLES: Readonly<Record<BombTier, BombTierStyle>> = {
  biasa: {
    label: "Mercon biasa",
    rangeText: "jangkauan 2",
    bodyColor: 0xd62828,
    bandColor: 0xf4d35e,
    bands: 2,
    scale: 1,
    glowingBands: false,
  },
  kuat: {
    label: "Mercon kuat",
    rangeText: "jangkauan 3 sampai 4",
    bodyColor: 0xf77f00,
    bandColor: 0xfff1c1,
    bands: 3,
    scale: 1.15,
    glowingBands: false,
  },
  dahsyat: {
    label: "Mercon dahsyat",
    rangeText: "jangkauan 5 sampai 7",
    bodyColor: 0x5a189a,
    bandColor: 0xffd60a,
    bands: 4,
    scale: 1.3,
    glowingBands: true,
  },
};

/**
 * Tingkat untuk jangkauan tertentu: 2 atau kurang biasa, 3-4 kuat, 5 ke atas dahsyat.
 * Jangkauan awal pemain 2, jadi satu Bubuk Mesiu sudah membuat mercon naik ke "kuat".
 */
export function bombTier(range: number): BombTier {
  if (range <= 2) {
    return "biasa";
  }
  if (range <= 4) {
    return "kuat";
  }
  return "dahsyat";
}
