import { Rng } from "@mercon-mania/game";

// Rencana susunan kampung di luar arena: rumah, tali lampu hias, dan penonton beserta
// aktivitasnya. Murni angka (tanpa Three.js), supaya aturannya bisa dites: rumah tidak
// menimpa gang, penonton tidak saling tumpuk, dan yang mondar-mandir punya ruang jalan.
// Digambar oleh buildSurroundings.ts dan SpectatorCrowd.ts.
//
// Koordinat sama dengan Group peta: tengah petak (x, y) ada di (x, z = y). Tembok pinggir
// menempati petak 0 dan width - 1, jadi tepi luar arena ada di -0,5 dan width - 0,5.
//
//            rumah (2 baris)
//   +-----------------------------+
//   |  gang penonton              |
//   |   +---------------------+   |
//   | r |        arena        | r |
//   | u |                     | u |
//   | m +---------------------+ m |
//   | a  gang penonton          a |
//   +-----------------------------+
//            rumah (1 baris)

/** Sisi arena tempat sebuah benda berada. Bagian depannya menghadap arena. */
export type Side = "north" | "south" | "west" | "east";

/** Rotasi y (radian) supaya bagian depan (+z lokal) menghadap arena dari sisi itu. */
export const SIDE_ROTATION: Record<Side, number> = {
  north: 0,
  south: Math.PI,
  west: Math.PI / 2,
  east: -Math.PI / 2,
};

export type Activity = "watch" | "bedug" | "sparkler" | "torch" | "pace";

export interface HousePlan {
  side: Side;
  x: number;
  z: number;
  /** Lebar sepanjang gang (sisi depan). */
  width: number;
  /** Kedalaman menjauhi gang. */
  depth: number;
  wallHeight: number;
  roofHeight: number;
  /** Indeks ke palet warna tembok dan atap di buildSurroundings.ts. */
  wallColor: number;
  roofColor: number;
}

export interface SpectatorPlan {
  side: Side;
  x: number;
  z: number;
  activity: Activity;
  /** Pembesaran badan: di bawah 1 anak-anak, di atas 1 orang dewasa. */
  scale: number;
  /** Seed untuk baju acak penonton ini. */
  lookSeed: number;
  /** Untuk "pace": jarak mondar-mandir ke kiri dan kanan dari titik awal. 0 untuk lainnya. */
  paceRange: number;
}

/** Satu tali lampu hias, dari titik ke titik, menggantung melengkung. */
export interface LightStrand {
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
}

export interface SurroundingsPlan {
  houses: HousePlan[];
  spectators: SpectatorPlan[];
  strands: LightStrand[];
}

/** Lebar gang tempat penonton berdiri, di antara tembok arena dan rumah. */
export const STREET_WIDTH = 1.4;
/** Ukuran kavling rumah. Rumah mengisi sebagian kavling, sisanya jadi celah antar rumah. */
const LOT_SIZE = 3;
/** Jumlah baris rumah per sisi. Utara dan samping lebih banyak karena terlihat kamera. */
const HOUSE_ROWS: Record<Side, number> = { north: 2, south: 1, west: 3, east: 3 };
/** Peluang kavling dibiarkan kosong, supaya deretan rumah tidak terlalu rapi. */
const EMPTY_LOT_CHANCE = 0.12;

/** Jumlah penonton per sisi. Gang selatan hampir tidak terlihat kamera. */
const SPECTATORS_PER_SIDE: Record<Side, number> = { north: 8, south: 2, west: 5, east: 5 };
/** Jarak antar titik calon penonton di sepanjang gang. */
const SPOT_SPACING = 0.9;
/** Jarak minimum ke tetangga untuk penabuh bedug (bedugnya butuh tempat). */
const BEDUG_CLEARANCE = 1.8;
const MAX_PACE_RANGE = 1.5;
const MIN_PACE_RANGE = 0.4;

/** Peluang aktivitas untuk penonton selain penabuh bedug. Sisanya "watch". */
const ACTIVITY_CHANCES: readonly { activity: Activity; chance: number }[] = [
  { activity: "sparkler", chance: 0.2 },
  { activity: "torch", chance: 0.15 },
  { activity: "pace", chance: 0.2 },
];

export const WALL_COLOR_COUNT = 6;
export const ROOF_COLOR_COUNT = 4;

/**
 * Membuat rencana kampung untuk peta berukuran mapWidth x mapHeight. Seed yang sama
 * memberi susunan yang sama. Dipanggil GameView.showMatch() setiap ronde.
 */
export function planSurroundings(mapWidth: number, mapHeight: number, seed: number): SurroundingsPlan {
  const rng = new Rng(seed ^ 0x27d4eb2f);
  const street = streetRect(mapWidth, mapHeight);
  return {
    houses: planHouses(street, rng),
    spectators: planSpectators(street, rng, seed),
    strands: planStrands(street),
  };
}

/** Kotak batas luar gang penonton (= batas dalam deretan rumah). */
export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Batas luar gang: tepi luar arena ditambah lebar gang di keempat sisi. */
export function streetRect(mapWidth: number, mapHeight: number): Rect {
  return {
    minX: -0.5 - STREET_WIDTH,
    maxX: mapWidth - 0.5 + STREET_WIDTH,
    minZ: -0.5 - STREET_WIDTH,
    maxZ: mapHeight - 0.5 + STREET_WIDTH,
  };
}

/**
 * Rumah di kavling-kavling LOT_SIZE x LOT_SIZE di luar gang. Utara dan selatan memanjang
 * selebar seluruh kampung (termasuk pojok), barat dan timur hanya sepanjang gang.
 */
function planHouses(street: Rect, rng: Rng): HousePlan[] {
  const houses: HousePlan[] = [];
  const westEdge = street.minX - HOUSE_ROWS.west * LOT_SIZE;
  const eastEdge = street.maxX + HOUSE_ROWS.east * LOT_SIZE;

  for (let row = 0; row < HOUSE_ROWS.north; row++) {
    for (let x = westEdge; x < eastEdge; x += LOT_SIZE) {
      addHouse(houses, rng, "north", x + LOT_SIZE / 2, street.minZ - row * LOT_SIZE - LOT_SIZE / 2);
    }
  }
  for (let row = 0; row < HOUSE_ROWS.south; row++) {
    for (let x = westEdge; x < eastEdge; x += LOT_SIZE) {
      addHouse(houses, rng, "south", x + LOT_SIZE / 2, street.maxZ + row * LOT_SIZE + LOT_SIZE / 2);
    }
  }
  for (let row = 0; row < HOUSE_ROWS.west; row++) {
    for (let z = street.minZ; z < street.maxZ; z += LOT_SIZE) {
      const lotDepth = Math.min(LOT_SIZE, street.maxZ - z);
      addHouse(houses, rng, "west", street.minX - row * LOT_SIZE - LOT_SIZE / 2, z + lotDepth / 2, lotDepth);
    }
  }
  for (let row = 0; row < HOUSE_ROWS.east; row++) {
    for (let z = street.minZ; z < street.maxZ; z += LOT_SIZE) {
      const lotDepth = Math.min(LOT_SIZE, street.maxZ - z);
      addHouse(houses, rng, "east", street.maxX + row * LOT_SIZE + LOT_SIZE / 2, z + lotDepth / 2, lotDepth);
    }
  }
  return houses;
}

/**
 * Menambahkan satu rumah di tengah kavling (x, z), atau tidak sama sekali kalau kavling
 * dibiarkan kosong. `lotLength` adalah panjang kavling sepanjang gang (kavling terakhir
 * di sisi barat dan timur bisa lebih pendek).
 */
function addHouse(houses: HousePlan[], rng: Rng, side: Side, x: number, z: number, lotLength = LOT_SIZE): void {
  if (rng.chance(EMPTY_LOT_CHANCE)) {
    return;
  }
  houses.push({
    side,
    x,
    z,
    width: lotLength * (0.7 + rng.nextFloat() * 0.25),
    depth: LOT_SIZE * (0.7 + rng.nextFloat() * 0.25),
    wallHeight: 0.9 + rng.nextFloat() * 0.5,
    roofHeight: 0.5 + rng.nextFloat() * 0.35,
    wallColor: rng.nextInt(WALL_COLOR_COUNT),
    roofColor: rng.nextInt(ROOF_COLOR_COUNT),
  });
}

/**
 * Penonton di tengah gang. Per sisi: buat titik calon setiap SPOT_SPACING, acak urutannya,
 * ambil sejumlah SPECTATORS_PER_SIDE. Setelah semua ditempatkan, aktivitas dibagi: satu
 * penabuh bedug (kalau ada yang cukup lega, tidak di sisi selatan yang tertutup tembok
 * dari sudut kamera), sisanya diundi.
 *
 * Titik calon hanya sepanjang sisi arena, tidak masuk kotak pojok gang. Kalau masuk, titik
 * dari gang utara dan gang barat bisa berimpit di pojok yang sama.
 */
function planSpectators(street: Rect, rng: Rng, seed: number): SpectatorPlan[] {
  const middle = STREET_WIDTH / 2;
  const arenaMaxX = street.maxX - STREET_WIDTH;
  const arenaMaxZ = street.maxZ - STREET_WIDTH;
  const arenaMinX = street.minX + STREET_WIDTH;
  const arenaMinZ = street.minZ + STREET_WIDTH;
  const sides: { side: Side; spots: { x: number; z: number }[] }[] = [
    { side: "north", spots: spotsAlong(arenaMinX + 0.3, arenaMaxX - 0.3, (x) => ({ x, z: street.minZ + middle })) },
    { side: "south", spots: spotsAlong(arenaMinX + 0.3, arenaMaxX - 0.3, (x) => ({ x, z: street.maxZ - middle })) },
    { side: "west", spots: spotsAlong(arenaMinZ + 0.3, arenaMaxZ - 0.3, (z) => ({ x: street.minX + middle, z })) },
    { side: "east", spots: spotsAlong(arenaMinZ + 0.3, arenaMaxZ - 0.3, (z) => ({ x: street.maxX - middle, z })) },
  ];

  const spectators: SpectatorPlan[] = [];
  for (const { side, spots } of sides) {
    const chosen = shuffle(spots, rng).slice(0, SPECTATORS_PER_SIDE[side]);
    chosen.forEach((spot) => {
      spectators.push({
        side,
        x: spot.x,
        z: spot.z,
        activity: "watch",
        scale: 0.75 + rng.nextFloat() * 0.3,
        lookSeed: seed + 1000 + spectators.length,
        paceRange: 0,
      });
    });
  }
  assignActivities(spectators, rng);
  return spectators;
}

/**
 * Mengundi aktivitas semua penonton. Ruang gerak dihitung terhadap semua penonton, bukan
 * hanya yang satu sisi, supaya penonton di dekat pojok juga diperhitungkan.
 *
 * Penabuh bedug dipilih acak dari penonton yang cukup lega dan tidak di sisi selatan
 * (gang selatan tertutup tembok dari sudut kamera). Kalau tidak ada yang lega, ronde itu
 * tanpa bedug.
 */
function assignActivities(spectators: SpectatorPlan[], rng: Rng): void {
  const drummerCandidates = spectators.filter(
    (spectator) => spectator.side !== "south" && distanceToNearest(spectator, spectators) >= BEDUG_CLEARANCE,
  );
  const drummer = drummerCandidates.length > 0 ? drummerCandidates[rng.nextInt(drummerCandidates.length)] : undefined;

  for (const spectator of spectators) {
    if (spectator === drummer) {
      spectator.activity = "bedug";
      continue;
    }
    const room = distanceToNearest(spectator, spectators);
    spectator.activity = rollActivity(rng);
    if (spectator.activity === "pace") {
      // Mondar-mandir sejauh mungkin tanpa menabrak tetangga terdekat (sisakan 0,8 untuk badan).
      const range = Math.min(MAX_PACE_RANGE, (room - 0.8) / 2);
      if (range < MIN_PACE_RANGE) {
        spectator.activity = "watch";
      } else {
        spectator.paceRange = range;
      }
    }
  }
}

function rollActivity(rng: Rng): Activity {
  let roll = rng.nextFloat();
  for (const { activity, chance } of ACTIVITY_CHANCES) {
    if (roll < chance) {
      return activity;
    }
    roll -= chance;
  }
  return "watch";
}

/** Jarak ke penonton lain terdekat di kelompok yang sama. Tak hingga kalau sendirian. */
export function distanceToNearest(spectator: SpectatorPlan, group: readonly SpectatorPlan[]): number {
  let nearest = Infinity;
  for (const other of group) {
    if (other !== spectator) {
      nearest = Math.min(nearest, Math.hypot(other.x - spectator.x, other.z - spectator.z));
    }
  }
  return nearest;
}

/** Titik-titik setiap SPOT_SPACING dari `from` sampai `to`, diubah ke koordinat oleh `toPoint`. */
function spotsAlong(from: number, to: number, toPoint: (value: number) => { x: number; z: number }) {
  const spots: { x: number; z: number }[] = [];
  for (let value = from; value <= to; value += SPOT_SPACING) {
    spots.push(toPoint(value));
  }
  return spots;
}

/** Salinan `items` dengan urutan diacak (Fisher-Yates) memakai Rng ber-seed. */
function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = rng.nextInt(i + 1);
    const a = result[i];
    const b = result[j];
    if (a !== undefined && b !== undefined) {
      result[i] = b;
      result[j] = a;
    }
  }
  return result;
}

/**
 * Tali lampu hias di atas gang utara, barat, dan timur, dipotong per 5 satuan supaya
 * setiap potong melengkung sendiri seperti lampu yang diikat di tiang-tiang.
 */
function planStrands(street: Rect): LightStrand[] {
  const strands: LightStrand[] = [];
  const inset = STREET_WIDTH * 0.75;
  const segment = 5;
  const north = street.minZ + inset;
  for (let x = street.minX; x < street.maxX; x += segment) {
    strands.push({ fromX: x, fromZ: north, toX: Math.min(x + segment, street.maxX), toZ: north });
  }
  for (const sideX of [street.minX + inset, street.maxX - inset]) {
    for (let z = street.minZ; z < street.maxZ; z += segment) {
      strands.push({ fromX: sideX, fromZ: z, toX: sideX, toZ: Math.min(z + segment, street.maxZ) });
    }
  }
  return strands;
}
