import { getTile, tileIndex, type GameMap, type MapId, type TilePos } from "./map";
import { Rng } from "./rng";
import type { BombState, FlameState, GameEvent } from "./state";
import { TICKS_PER_SECOND } from "./units";

// Bahaya arena (keputusan v0.4 2A, 3A, 4A): setiap peta punya satu bahaya yang datang
// berkala. Kemunculan pertama di detik acak 15-30 (dari seed), lalu setiap 20 detik
// dihitung dari awal kemunculan sebelumnya.
//
//   Gang Kampung  motorcade  rombongan takbir bermotor melintasi satu baris ganjil.
//                            Meninggalkan api: membakar pemain, memicu mercon, dan
//                            menabrak kardus sampai hancur (isinya jatuh).
//   Lapangan      blackout   mati lampu 6 detik. Hanya tampilan; bot tidak terpengaruh.
//   Pinggir Kali  tide       air pasang naik dari bawah sampai 3 baris lalu surut.
//                            Pemain di air berjalan setengah kecepatan, mercon di air
//                            melempem (hilang tanpa meledak).
//
// Satu kemunculan:
//
//   startTick              + WARNING            + durasi aktif
//   |---- peringatan 2 dtk ----|------- aktif -------|
//   hazardWarning              hazardStarted         hazardEnded
//
// Semua posisi (baris motor, tinggi air) dihitung dari tick, bukan disimpan per tick,
// jadi tampilan dan bot memakai fungsi yang sama dan hasilnya pasti sama.

export type HazardKind = "motorcade" | "blackout" | "tide";

/** Bahaya setiap peta. */
export const HAZARD_BY_MAP: Readonly<Record<MapId, HazardKind>> = {
  gangKampung: "motorcade",
  lapangan: "blackout",
  pinggirKali: "tide",
};

/** Peringatan sebelum bahaya aktif: 2 detik. */
export const HAZARD_WARNING_TICKS = 2 * TICKS_PER_SECOND;
/** Jarak antar awal kemunculan: 20 detik. */
export const HAZARD_PERIOD_TICKS = 20 * TICKS_PER_SECOND;
/** Rentang kemunculan pertama: detik 15 sampai 30. */
export const FIRST_HAZARD_MIN_TICKS = 15 * TICKS_PER_SECOND;
export const FIRST_HAZARD_MAX_TICKS = 30 * TICKS_PER_SECOND;

/** Mati lampu: 6 detik. */
export const BLACKOUT_TICKS = 6 * TICKS_PER_SECOND;

/** Motor melaju 10 petak per detik = maju satu petak setiap 6 tick. */
export const MOTORCADE_TICKS_PER_TILE = 6;
/** Api di petak yang dilewati motor menyala 18 tick, jadi jejak apinya kira-kira 3 petak. */
export const MOTORCADE_FIRE_TICKS = 18;

/** Air pasang paling tinggi 3 baris, naik dan surut 1,5 detik per baris, bertahan 3 detik. */
export const TIDE_MAX_ROWS = 3;
export const TIDE_TICKS_PER_ROW = 1.5 * TICKS_PER_SECOND;
export const TIDE_HOLD_TICKS = 3 * TICKS_PER_SECOND;

/** Pencampur seed supaya undian bahaya tidak berpola sama dengan peta atau lemparan. */
const HAZARD_SEED_SALT = 0x3c6ef372;

/**
 * Satu kemunculan bahaya yang sedang berjalan.
 * - startTick: tick peringatan dimulai.
 * - row, direction: baris dan arah rombongan motor (1 = ke kanan, -1 = ke kiri). Untuk
 *   bahaya lain row 0 dan direction 1, tidak dipakai.
 */
export interface HazardOccurrence {
  startTick: number;
  row: number;
  direction: 1 | -1;
}

/**
 * Jadwal dan keadaan bahaya arena dalam satu ronde. null di GameState kalau pengaturan
 * "Bahaya arena" mati.
 * - nextTick: tick awal peringatan kemunculan berikutnya.
 * - current: kemunculan yang sedang berjalan, null di antara dua kemunculan.
 * - count: jumlah kemunculan yang sudah dimulai, dipakai sebagai nomor undian.
 */
export interface HazardState {
  kind: HazardKind;
  seed: number;
  nextTick: number;
  current: HazardOccurrence | null;
  count: number;
}

/** Tahap kemunculan: peringatan atau aktif. */
export type HazardPhase = "warning" | "active";

/**
 * Membuat jadwal bahaya untuk satu ronde. Dipanggil createMatch() kalau bahaya menyala.
 * Contoh: Rng memberi 600 -> kemunculan pertama di tick 900 + 600 = 1500 (detik 25),
 * berikutnya detik 45, 65, dan seterusnya.
 */
export function createHazard(mapId: MapId, seed: number): HazardState {
  const rng = new Rng(seed ^ HAZARD_SEED_SALT);
  const firstTick = FIRST_HAZARD_MIN_TICKS + rng.nextInt(FIRST_HAZARD_MAX_TICKS - FIRST_HAZARD_MIN_TICKS + 1);
  return { kind: HAZARD_BY_MAP[mapId], seed, nextTick: firstTick, current: null, count: 0 };
}

/** Lama tahap aktif satu kemunculan, dalam tick. Motor bergantung pada lebar peta. */
export function activeTicks(kind: HazardKind, mapWidth: number): number {
  switch (kind) {
    case "motorcade":
      return interiorWidth(mapWidth) * MOTORCADE_TICKS_PER_TILE + MOTORCADE_FIRE_TICKS;
    case "blackout":
      return BLACKOUT_TICKS;
    case "tide":
      return TIDE_MAX_ROWS * TIDE_TICKS_PER_ROW * 2 + TIDE_HOLD_TICKS;
  }
}

/**
 * Tahap kemunculan di tick `tickNumber`, atau null kalau tidak ada bahaya berjalan.
 * Dipanggil tick(), bot, dan tampilan.
 */
export function hazardPhase(hazard: HazardState | null, tickNumber: number): HazardPhase | null {
  if (hazard === null || hazard.current === null) {
    return null;
  }
  return tickNumber - hazard.current.startTick < HAZARD_WARNING_TICKS ? "warning" : "active";
}

/** Tick yang sudah berjalan sejak tahap aktif dimulai. Negatif selama peringatan. */
export function activeElapsed(occurrence: HazardOccurrence, tickNumber: number): number {
  return tickNumber - occurrence.startTick - HAZARD_WARNING_TICKS;
}

/** Hasil satu langkah jadwal bahaya. */
export interface HazardUpdate {
  hazard: HazardState | null;
  events: GameEvent[];
}

/**
 * Memajukan jadwal bahaya ke tick `tickNumber`: memulai peringatan, menyalakan tahap
 * aktif, atau mengakhiri kemunculan. Efeknya (api motor, air) dihitung terpisah oleh
 * applyMotorcade() dan floodedRows().
 *
 * Dipanggil dari: tick() di match.ts, paling awal, dengan nomor tick baru.
 */
export function updateHazard(hazard: HazardState | null, map: GameMap, tickNumber: number): HazardUpdate {
  if (hazard === null) {
    return { hazard, events: [] };
  }
  const events: GameEvent[] = [];
  let next = hazard;

  if (next.current !== null) {
    const elapsed = activeElapsed(next.current, tickNumber);
    if (elapsed === 0) {
      events.push({ type: "hazardStarted", kind: next.kind });
    } else if (elapsed >= activeTicks(next.kind, map.width)) {
      events.push({ type: "hazardEnded", kind: next.kind });
      next = { ...next, current: null };
    }
  }

  if (next.current === null && tickNumber >= next.nextTick) {
    const occurrence = rollOccurrence(next, map, tickNumber);
    next = {
      ...next,
      current: occurrence,
      count: next.count + 1,
      nextTick: next.nextTick + HAZARD_PERIOD_TICKS,
    };
    events.push({ type: "hazardWarning", kind: next.kind, row: occurrence.row });
  }
  return { hazard: next, events };
}

/**
 * Mengundi detail satu kemunculan. Setiap kemunculan memakai Rng sendiri dari
 * (seed, nomor kemunculan), cara yang sama dengan lemparan penonton (throws.ts).
 * Motor memilih baris ganjil di dalam arena, yaitu lorong panjang di Gang Kampung.
 */
function rollOccurrence(hazard: HazardState, map: GameMap, tickNumber: number): HazardOccurrence {
  if (hazard.kind !== "motorcade") {
    return { startTick: tickNumber, row: 0, direction: 1 };
  }
  const rng = new Rng(hazard.seed ^ Math.imul(hazard.count + 1, HAZARD_SEED_SALT));
  const oddRows: number[] = [];
  for (let y = 1; y < map.height - 1; y += 2) {
    oddRows.push(y);
  }
  const row = oddRows[rng.nextInt(oddRows.length)] ?? 1;
  return { startTick: tickNumber, row, direction: rng.chance(0.5) ? 1 : -1 };
}

/** Jumlah kolom di dalam tembok tepi: lebar peta dikurangi dua tembok. */
function interiorWidth(mapWidth: number): number {
  return mapWidth - 2;
}

/**
 * Kolom petak ke-`step` yang dilewati motor (0 = petak pertama dari arah datangnya).
 * Contoh peta selebar 21, arah ke kiri: step 0 -> kolom 19, step 18 -> kolom 1.
 */
export function motorcadeColumn(occurrence: HazardOccurrence, mapWidth: number, step: number): number {
  return occurrence.direction > 0 ? 1 + step : mapWidth - 2 - step;
}

/**
 * Posisi kepala rombongan dalam petak (boleh pecahan, untuk tampilan yang halus), atau
 * null kalau motor tidak sedang melintas. Contoh: 15 tick setelah aktif dengan arah ke
 * kanan -> step 2,5 -> kolom 3,5.
 */
export function motorcadeHead(hazard: HazardState | null, mapWidth: number, tickNumber: number): number | null {
  if (hazard === null || hazard.kind !== "motorcade" || hazard.current === null) {
    return null;
  }
  const elapsed = activeElapsed(hazard.current, tickNumber);
  const step = elapsed / MOTORCADE_TICKS_PER_TILE;
  if (elapsed < 0 || step > interiorWidth(mapWidth)) {
    return null;
  }
  return hazard.current.direction > 0 ? 1 + step : mapWidth - 2 - step;
}

/** Hasil efek motor di satu tick. */
export interface MotorcadeEffect {
  map: GameMap;
  flames: FlameState[];
  destroyedCrates: TilePos[];
  events: GameEvent[];
}

/**
 * Efek rombongan motor di tick `tickNumber`: setiap 6 tick motor masuk ke petak baru.
 * Petak itu diberi api (MOTORCADE_FIRE_TICKS), dan kalau berisi kardus, kardusnya hancur.
 * Api itulah yang membakar pemain dan memicu mercon, lewat aturan api yang sudah ada.
 *
 * Dipanggil dari: tick() di match.ts, sebelum mercon dan api dimajukan.
 * Output: peta (kardus yang ditabrak sudah jadi lantai), api baru, kardus yang hancur
 * (untuk memunculkan isinya), dan event crateDestroyed.
 */
export function applyMotorcade(
  hazard: HazardState | null,
  map: GameMap,
  flames: readonly FlameState[],
  tickNumber: number,
): MotorcadeEffect {
  const unchanged: MotorcadeEffect = { map, flames: [...flames], destroyedCrates: [], events: [] };
  if (hazard === null || hazard.kind !== "motorcade" || hazard.current === null) {
    return unchanged;
  }
  const elapsed = activeElapsed(hazard.current, tickNumber);
  const step = elapsed / MOTORCADE_TICKS_PER_TILE;
  if (elapsed < 0 || !Number.isInteger(step) || step >= interiorWidth(map.width)) {
    return unchanged;
  }

  const x = motorcadeColumn(hazard.current, map.width, step);
  const y = hazard.current.row;
  const tile = getTile(map, x, y);
  if (tile === "wall") {
    return unchanged;
  }
  const result: MotorcadeEffect = {
    map,
    flames: [...flames.filter((flame) => flame.tileX !== x || flame.tileY !== y), fireAt(flames, x, y)],
    destroyedCrates: [],
    events: [],
  };
  if (tile === "crate") {
    const tiles = [...map.tiles];
    tiles[tileIndex(map.width, x, y)] = "floor";
    result.map = { ...map, tiles };
    result.destroyedCrates.push({ x, y });
    result.events.push({ type: "crateDestroyed", tileX: x, tileY: y });
  }
  return result;
}

/** Api motor di (x, y). Kalau di sana sudah ada api yang lebih lama, yang lebih lama dipakai. */
function fireAt(flames: readonly FlameState[], x: number, y: number): FlameState {
  const existing = flames.find((flame) => flame.tileX === x && flame.tileY === y);
  return { tileX: x, tileY: y, ticksLeft: Math.max(MOTORCADE_FIRE_TICKS, existing?.ticksLeft ?? 0) };
}

/**
 * Tinggi air pasang dalam baris (boleh pecahan, untuk tampilan yang halus), 0 kalau
 * tidak pasang. Naik dari 0 ke TIDE_MAX_ROWS, bertahan, lalu turun lagi ke 0.
 * Contoh: 135 tick setelah aktif -> 135 / 90 = 1,5 baris.
 */
export function tideLevel(hazard: HazardState | null, tickNumber: number): number {
  if (hazard === null || hazard.kind !== "tide" || hazard.current === null) {
    return 0;
  }
  const elapsed = activeElapsed(hazard.current, tickNumber);
  const riseTicks = TIDE_MAX_ROWS * TIDE_TICKS_PER_ROW;
  if (elapsed <= 0) {
    return 0;
  }
  if (elapsed < riseTicks) {
    return elapsed / TIDE_TICKS_PER_ROW;
  }
  if (elapsed < riseTicks + TIDE_HOLD_TICKS) {
    return TIDE_MAX_ROWS;
  }
  return Math.max(0, TIDE_MAX_ROWS - (elapsed - riseTicks - TIDE_HOLD_TICKS) / TIDE_TICKS_PER_ROW);
}

/**
 * Jumlah baris yang benar-benar tergenang untuk aturan game: baris dihitung tergenang
 * kalau air sudah menutupi lebih dari separuhnya. Contoh: tinggi 1,5 -> 1 baris,
 * tinggi 1,6 -> 2 baris.
 */
export function floodedRows(hazard: HazardState | null, tickNumber: number): number {
  return Math.min(TIDE_MAX_ROWS, Math.floor(tideLevel(hazard, tickNumber) + 0.5));
}

/**
 * true kalau baris `tileY` tergenang. Baris paling bawah di dalam arena (height - 2)
 * tergenang pertama.
 */
export function isRowFlooded(hazard: HazardState | null, map: GameMap, tickNumber: number, tileY: number): boolean {
  const rows = floodedRows(hazard, tickNumber);
  return rows > 0 && tileY >= map.height - 1 - rows && tileY < map.height - 1;
}

/** Hasil mercon yang melempem di air dalam satu tick. */
export interface FizzleResult {
  bombs: BombState[];
  events: GameEvent[];
}

/**
 * Mercon di petak yang tergenang melempem: hilang tanpa meledak, dan jatah mercon
 * pemiliknya kembali. Dipanggil tick() sebelum mercon dimajukan.
 */
export function fizzleFloodedBombs(
  hazard: HazardState | null,
  map: GameMap,
  bombs: readonly BombState[],
  tickNumber: number,
): FizzleResult {
  const result: FizzleResult = { bombs: [], events: [] };
  for (const bomb of bombs) {
    if (isRowFlooded(hazard, map, tickNumber, bomb.tileY)) {
      result.events.push({ type: "bombFizzled", bombId: bomb.id, tileX: bomb.tileX, tileY: bomb.tileY });
    } else {
      result.bombs.push(bomb);
    }
  }
  return result;
}

/**
 * Petak yang akan dilalap api motor, dengan berapa tick lagi apinya datang. Dipakai bot
 * supaya menyingkir dari baris itu begitu peringatan muncul.
 * Contoh: peringatan baru mulai (sisa 120 tick), petak ke-3 dari arah datang -> 120 + 18.
 */
export function motorcadeDanger(
  hazard: HazardState | null,
  map: GameMap,
  tickNumber: number,
): { index: number; ticksUntilFire: number }[] {
  if (hazard === null || hazard.kind !== "motorcade" || hazard.current === null) {
    return [];
  }
  const elapsed = activeElapsed(hazard.current, tickNumber);
  const danger: { index: number; ticksUntilFire: number }[] = [];
  for (let step = 0; step < interiorWidth(map.width); step++) {
    const fireStart = step * MOTORCADE_TICKS_PER_TILE;
    if (fireStart + MOTORCADE_FIRE_TICKS <= elapsed) {
      continue;
    }
    const x = motorcadeColumn(hazard.current, map.width, step);
    danger.push({
      index: tileIndex(map.width, x, hazard.current.row),
      ticksUntilFire: Math.max(0, fireStart - elapsed),
    });
  }
  return danger;
}
