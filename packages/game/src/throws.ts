import { getTile, type GameMap } from "./map";
import { Rng } from "./rng";
import type { BombState, GameEvent, GameState, IncomingThrow } from "./state";
import { TICKS_PER_SECOND } from "./units";

// Twist Lemparan Penonton (keputusan v0.3 8A): di menit terakhir, penonton di luar arena
// melempar mercon ke petak lantai acak. Lemparannya makin rapat mendekati akhir ronde,
// supaya pemain yang main aman tidak bisa menunggu waktu habis di satu tempat.
//
// Alurnya per lemparan:
//   jadwal tiba -> petak diundi -> event throwIncoming (tampilan: penanda + mercon terbang)
//   -> THROW_FLIGHT_TICKS kemudian mendarat jadi mercon biasa bersumbu pendek.

/** Lemparan dimulai 60 detik sebelum waktu habis. */
export const THROW_START_TICKS_BEFORE_END = 60 * TICKS_PER_SECOND;
/** Jeda antar lemparan di awal (3 detik) dan di akhir (0,5 detik), bergeser lurus di antaranya. */
export const THROW_INTERVAL_START_TICKS = 3 * TICKS_PER_SECOND;
export const THROW_INTERVAL_END_TICKS = 0.5 * TICKS_PER_SECOND;
/** Lama mercon terbang: 1 detik. Selama itu petak tujuan sudah ditandai. */
export const THROW_FLIGHT_TICKS = TICKS_PER_SECOND;
/** Sumbu mercon lemparan setelah mendarat: 1,5 detik, lebih pendek dari mercon pemain. */
export const THROWN_FUSE_TICKS = 1.5 * TICKS_PER_SECOND;
export const THROWN_RANGE = 2;
/** Pemilik mercon lemparan. Bukan id pemain mana pun, jadi tidak memakan jatah siapa-siapa. */
export const SPECTATOR_OWNER_ID = -1;

/** Angka pencampur seed supaya urutan lemparan tidak berkorelasi dengan peta atau isi kardus. */
const THROW_SEED_SALT = 0x2c1b3c6d;

/** Bagian state yang diubah langkah lemparan. */
export interface ThrowUpdate {
  bombs: BombState[];
  nextBombId: number;
  incomingThrows: IncomingThrow[];
  nextThrowTick: number | null;
  throwCount: number;
  events: GameEvent[];
}

/**
 * Langkah lemparan penonton untuk satu tick.
 *
 * 1. Lemparan yang waktunya mendarat jadi mercon (kecuali petaknya sudah berisi mercon;
 *    lemparan itu batal).
 * 2. Kalau jadwal lemparan berikutnya sudah tiba, petak tujuan diundi dan lemparan baru
 *    mulai terbang. Jadwal berikutnya = sekarang + jeda yang makin pendek.
 *
 * Dipanggil dari: tick() di match.ts, setelah mercon pemain ditaruh. `bombs` adalah daftar
 * mercon setelah langkah itu. Kalau twist mati, tidak ada yang berubah.
 */
export function updateThrows(state: GameState, bombs: readonly BombState[], tickNumber: number): ThrowUpdate {
  const result: ThrowUpdate = {
    bombs: [...bombs],
    nextBombId: state.nextBombId,
    incomingThrows: [],
    nextThrowTick: state.nextThrowTick,
    throwCount: state.throwCount,
    events: [],
  };
  if (!state.rules.spectatorThrows) {
    return result;
  }

  // Langkah 1.
  for (const incoming of state.incomingThrows) {
    if (incoming.landTick > tickNumber) {
      result.incomingThrows.push(incoming);
      continue;
    }
    const occupied = result.bombs.some((bomb) => bomb.tileX === incoming.tileX && bomb.tileY === incoming.tileY);
    if (occupied) {
      continue;
    }
    const bomb: BombState = {
      id: result.nextBombId,
      ownerId: SPECTATOR_OWNER_ID,
      kind: "mercon",
      tileX: incoming.tileX,
      tileY: incoming.tileY,
      fuseTicks: THROWN_FUSE_TICKS,
      range: THROWN_RANGE,
      slide: null,
      slideTicks: 0,
    };
    result.bombs.push(bomb);
    result.nextBombId++;
    result.events.push({ type: "bombPlaced", bombId: bomb.id, kind: "mercon", tileX: bomb.tileX, tileY: bomb.tileY });
  }

  // Langkah 2.
  const startTick = Math.max(0, state.timeLimitTicks - THROW_START_TICKS_BEFORE_END);
  const dueTick = result.nextThrowTick ?? startTick;
  if (tickNumber < dueTick) {
    return result;
  }
  const target = pickTarget(state.map, result.bombs, result.incomingThrows, state.throwSeed, result.throwCount);
  if (target !== null) {
    const incoming: IncomingThrow = {
      id: result.throwCount,
      tileX: target.x,
      tileY: target.y,
      landTick: tickNumber + THROW_FLIGHT_TICKS,
    };
    result.incomingThrows.push(incoming);
    result.events.push({ type: "throwIncoming", throwId: incoming.id, tileX: target.x, tileY: target.y });
  }
  result.throwCount++;
  result.nextThrowTick = tickNumber + throwInterval(state.timeLimitTicks - tickNumber);
  return result;
}

/**
 * Jeda sampai lemparan berikutnya, dari sisa tick ronde. Bergeser lurus dari
 * THROW_INTERVAL_START_TICKS (sisa 60 detik) ke THROW_INTERVAL_END_TICKS (sisa 0).
 * Contoh: sisa 30 detik -> tengah-tengah -> (180 + 30) / 2 = 105 tick = 1,75 detik.
 */
export function throwInterval(ticksLeft: number): number {
  const progress = 1 - Math.min(1, Math.max(0, ticksLeft / THROW_START_TICKS_BEFORE_END));
  const interval = THROW_INTERVAL_START_TICKS + (THROW_INTERVAL_END_TICKS - THROW_INTERVAL_START_TICKS) * progress;
  return Math.max(1, Math.round(interval));
}

/**
 * Mengundi petak tujuan: petak lantai acak yang belum berisi mercon dan belum jadi
 * tujuan lemparan lain. Pemain boleh berada di sana, justru itu bahayanya.
 *
 * Setiap lemparan memakai Rng sendiri dari (seed lemparan, nomor lemparan), jadi hasilnya
 * tidak bergantung pada urutan kejadian lain di ronde, dan state tidak perlu menyimpan
 * isi Rng. Output: petak, atau null kalau tidak ada petak yang memenuhi.
 */
function pickTarget(
  map: GameMap,
  bombs: readonly BombState[],
  incoming: readonly IncomingThrow[],
  throwSeed: number,
  throwNumber: number,
): { x: number; y: number } | null {
  const candidates: { x: number; y: number }[] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const hasBomb = bombs.some((bomb) => bomb.tileX === x && bomb.tileY === y);
      const targeted = incoming.some((throwing) => throwing.tileX === x && throwing.tileY === y);
      if (getTile(map, x, y) === "floor" && !hasBomb && !targeted) {
        candidates.push({ x, y });
      }
    }
  }
  if (candidates.length === 0) {
    return null;
  }
  const rng = new Rng(throwSeed ^ Math.imul(throwNumber + 1, THROW_SEED_SALT));
  return candidates[rng.nextInt(candidates.length)] ?? null;
}
