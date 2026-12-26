import { Rng } from "@mercon-mania/game";
import type { Rect } from "./surroundingsPlan";

// Rencana properti di pinggir Lapangan dan Pinggir Kali (keputusan v0.4 8B: setiap peta
// punya lingkungan sendiri). Murni angka seperti surroundingsPlan.ts, supaya aturannya
// bisa dites: properti tidak masuk gang penonton, tidak saling tumpuk, dan bervariasi.
// Digambar oleh edgeProps.ts.
//
// Properti ditaruh di slot-slot yang berbaris sejajar sisi barat, timur, dan utara gang,
// dalam beberapa lapis menjauhi gang. Setiap slot diundi jenisnya dengan bobot per tema,
// dan jenisnya tidak boleh sama dengan slot sebelumnya di lapis yang sama, supaya
// pinggiran tidak terlihat seperti satu benda yang diulang-ulang.
//
//        utara: lapis 1..3 (Lapangan: kosong di tengah untuk masjid; Kali: rumah)
//      +--------------------------+
//  b   |       gang penonton      |   t
//  a   |   +------------------+   |   i
//  r   |   |       arena      |   |   m
//  a   |   +------------------+   |   u
//  t   |                          |   r
//      +--------------------------+
//        selatan: tidak diisi (Lapangan: hampir tidak terlihat kamera; Kali: kali)

/** Tema lingkungan yang memakai properti pinggir. Gang Kampung memakai rumah. */
export type EdgeTheme = "lapangan" | "pinggirKali";

export type EdgePropKind =
  // Lapangan
  | "pineTree"
  | "roundTree"
  | "bush"
  | "stall"
  | "baksoCart"
  | "motorbike"
  | "banner"
  | "lampPost"
  | "bench"
  // Pinggir Kali
  | "bananaTree"
  | "bambooClump"
  | "hut"
  | "clothesline"
  | "rock";

/**
 * Satu properti: jenis, posisi, putaran (radian, 0 = menghadap +z), dan pembesaran.
 * `facing` diisi supaya properti yang punya depan (tenda, gerobak, gubuk) menghadap arena.
 */
export interface EdgeProp {
  kind: EdgePropKind;
  x: number;
  z: number;
  facing: number;
  scale: number;
}

/** Jenis dan bobot undian per tema. Bobot besar = lebih sering muncul. */
const THEME_WEIGHTS: Readonly<Record<EdgeTheme, readonly { kind: EdgePropKind; weight: number }[]>> = {
  lapangan: [
    { kind: "pineTree", weight: 3 },
    { kind: "roundTree", weight: 3 },
    { kind: "bush", weight: 2 },
    { kind: "stall", weight: 2 },
    { kind: "baksoCart", weight: 1 },
    { kind: "motorbike", weight: 2 },
    { kind: "banner", weight: 2 },
    { kind: "lampPost", weight: 1 },
    { kind: "bench", weight: 1 },
  ],
  pinggirKali: [
    { kind: "bananaTree", weight: 3 },
    { kind: "bambooClump", weight: 3 },
    { kind: "bush", weight: 2 },
    { kind: "hut", weight: 2 },
    { kind: "clothesline", weight: 1 },
    { kind: "rock", weight: 2 },
  ],
};

/**
 * Jenis yang hanya boleh di lapis terdepan (paling dekat gang), karena kecil dan akan
 * tertutup kalau di belakang. Pohon dan gubuk boleh di lapis mana saja.
 */
const FRONT_ONLY: ReadonlySet<EdgePropKind> = new Set(["bench", "motorbike", "lampPost", "rock", "baksoCart"]);

/** Jarak lapis dari tepi gang, dan jarak antar slot sepanjang sisi. */
const LAYER_OFFSETS = [0.9, 2.4, 3.9] as const;
const SLOT_SPACING = 1.6;
/** Geseran acak maksimal posisi slot, supaya barisannya tidak kaku. */
const JITTER = 0.35;
/** Jarak slot pertama dan terakhir di sisi utara dari pojok gang. */
const CORNER_GAP = 0.8;
/** Lebar bagian tengah sisi utara Lapangan yang dikosongkan untuk masjid. */
export const MOSQUE_CLEARANCE = 8;

/**
 * Membuat rencana properti pinggir untuk satu tema. Seed yang sama memberi susunan yang
 * sama. Dipanggil GameView lewat buildThemedSurroundings setiap ronde.
 */
export function planEdgeProps(theme: EdgeTheme, street: Rect, seed: number): EdgeProp[] {
  const rng = new Rng(seed ^ 0x6a09e667);
  const props: EdgeProp[] = [];
  const middleX = (street.minX + street.maxX) / 2;

  LAYER_OFFSETS.forEach((offset, layer) => {
    // Barat dan timur: sepanjang gang ditambah sedikit melewati pojok.
    for (const side of [-1, 1] as const) {
      const x = side < 0 ? street.minX - offset : street.maxX + offset;
      const facing = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      let previous: EdgePropKind | null = null;
      for (let z = street.minZ - 1; z <= street.maxZ + 1; z += SLOT_SPACING) {
        previous = addProp(props, rng, theme, layer, previous, x, z, facing);
      }
    }
    // Utara: selebar gang, dengan jarak CORNER_GAP dari pojok supaya tidak bertumpuk
    // dengan slot barat dan timur. Lapangan mengosongkan tengahnya untuk masjid. Pinggir
    // Kali tidak memakai sisi utara karena di sana ada deretan rumah kampung.
    if (theme === "pinggirKali") {
      return;
    }
    let previous: EdgePropKind | null = null;
    for (let x = street.minX + CORNER_GAP; x <= street.maxX - CORNER_GAP; x += SLOT_SPACING) {
      if (theme === "lapangan" && Math.abs(x - middleX) < MOSQUE_CLEARANCE / 2) {
        previous = null;
        continue;
      }
      previous = addProp(props, rng, theme, layer, previous, x, street.minZ - offset, 0);
    }
  });
  return props;
}

/**
 * Mengundi satu properti untuk slot (x, z) dan menambahkannya. Output: jenis yang dipakai,
 * untuk dibandingkan dengan slot berikutnya.
 */
function addProp(
  props: EdgeProp[],
  rng: Rng,
  theme: EdgeTheme,
  layer: number,
  previous: EdgePropKind | null,
  x: number,
  z: number,
  facing: number,
): EdgePropKind {
  const kind = pickKind(rng, theme, layer, previous);
  props.push({
    kind,
    x: x + (rng.nextFloat() * 2 - 1) * JITTER,
    z: z + (rng.nextFloat() * 2 - 1) * JITTER,
    facing: facing + (rng.nextFloat() * 2 - 1) * 0.25,
    scale: 0.85 + rng.nextFloat() * 0.3,
  });
  return kind;
}

/**
 * Mengundi jenis sesuai bobot tema, tanpa jenis yang sama dengan `previous` dan tanpa
 * jenis FRONT_ONLY di lapis belakang. Caranya sama dengan pickWeightedKind di game:
 * angka 0 sampai total bobot - 1, dikurangi bobot setiap jenis sampai jatuh di satu jenis.
 */
function pickKind(rng: Rng, theme: EdgeTheme, layer: number, previous: EdgePropKind | null): EdgePropKind {
  const allowed = THEME_WEIGHTS[theme].filter(
    (entry) => entry.kind !== previous && (layer === 0 || !FRONT_ONLY.has(entry.kind)),
  );
  const total = allowed.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = rng.nextInt(total);
  for (const entry of allowed) {
    if (roll < entry.weight) {
      return entry.kind;
    }
    roll -= entry.weight;
  }
  throw new Error(`No edge prop could be picked for theme ${theme}`);
}

/** Semua jenis yang mungkin muncul di sebuah tema. Dipakai test. */
export function themeKinds(theme: EdgeTheme): EdgePropKind[] {
  return THEME_WEIGHTS[theme].map((entry) => entry.kind);
}
