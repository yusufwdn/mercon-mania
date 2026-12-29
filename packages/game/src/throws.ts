import { PLUS_BLAST } from "./bombs";
import { getTile, type GameMap } from "./map";
import { isAlive } from "./pocong";
import { Rng } from "./rng";
import type { BombState, GameEvent, GameState, IncomingThrow, PlayerState } from "./state";
import { TICKS_PER_SECOND, unitsToTile } from "./units";

// Twist Lemparan Penonton (keputusan v0.3 8A): di menit terakhir, penonton di luar arena
// melempar mercon ke arena. Lemparannya makin rapat mendekati akhir ronde, supaya pemain
// yang main aman tidak bisa menunggu waktu habis di satu tempat.
//
// Sejak v0.6 petak tujuannya diundi di sekitar pemain yang masih hidup, bukan di seluruh
// arena: di peta besar dengan sedikit pemain, lemparan acak lebih sering jatuh di pojok
// kosong dan tidak terasa sebagai ancaman.
//
// Alurnya per lemparan:
//   jadwal tiba -> undi pemain hidup -> undi petak sejauh 0-5 petak darinya
//   -> event throwIncoming (tampilan: penanda + mercon terbang)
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
/**
 * Jarak terjauh petak tujuan dari pemain incaran, dihitung Manhattan (selisih kolom +
 * selisih baris). 0 berarti petak tempat pemain itu berdiri.
 */
export const THROW_NEAR_PLAYER_RADIUS = 5;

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
 * 2. Kalau jadwal lemparan berikutnya sudah tiba, petak tujuan diundi (pickThrowTarget)
 *    dan lemparan baru mulai terbang. Jadwal berikutnya = sekarang + jeda yang makin pendek.
 *
 * Dipanggil dari: tick() di match.ts, setelah mercon pemain ditaruh. `bombs` adalah daftar
 * mercon setelah langkah itu, `players` posisi pemain setelah bergerak di tick ini.
 * Kalau twist mati, tidak ada yang berubah.
 */
export function updateThrows(
  state: GameState,
  bombs: readonly BombState[],
  players: readonly PlayerState[],
  tickNumber: number,
): ThrowUpdate {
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
      ...PLUS_BLAST,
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
  const target = pickThrowTarget(
    state.map,
    players,
    result.bombs,
    result.incomingThrows,
    state.throwSeed,
    result.throwCount,
  );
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
 * Mengundi petak tujuan satu lemparan.
 *
 * 1. Kumpulkan petak bebas: lantai yang belum berisi mercon dan belum jadi tujuan
 *    lemparan lain.
 * 2. Undi satu pemain yang masih hidup (pocong dan pemain gosong tidak diincar).
 * 3. Undi satu petak bebas yang jaraknya 0 sampai THROW_NEAR_PLAYER_RADIUS dari petak
 *    pemain itu. Pemain boleh berada di petak tujuan, justru itu bahayanya.
 * 4. Kalau tidak ada pemain hidup, atau semua petak di sekitarnya tidak bebas, undi dari
 *    seluruh petak bebas seperti sebelum v0.6.
 *
 * Contoh: pemain di petak (3, 3), radius 5. Petak (8, 3) jaraknya 5 + 0 = 5, boleh.
 * Petak (7, 5) jaraknya 4 + 2 = 6, terlalu jauh. Karena petak berjarak 4-5 jauh lebih
 * banyak daripada petak berjarak 0-1, lemparan biasanya jatuh beberapa petak dari pemain,
 * jarang tepat di kakinya.
 *
 * Setiap lemparan memakai Rng sendiri dari (seed lemparan, nomor lemparan), jadi hasilnya
 * tidak bergantung pada urutan kejadian lain di ronde, dan state tidak perlu menyimpan
 * isi Rng. Dipanggil dari updateThrows, diekspor untuk test.
 * Output: petak, atau null kalau tidak ada petak bebas sama sekali.
 */
export function pickThrowTarget(
  map: GameMap,
  players: readonly PlayerState[],
  bombs: readonly BombState[],
  incoming: readonly IncomingThrow[],
  throwSeed: number,
  throwNumber: number,
): { x: number; y: number } | null {
  const freeTiles = collectFreeTiles(map, bombs, incoming);
  if (freeTiles.length === 0) {
    return null;
  }
  const rng = new Rng(throwSeed ^ Math.imul(throwNumber + 1, THROW_SEED_SALT));

  const alivePlayers = players.filter(isAlive);
  const victim = alivePlayers.length > 0 ? alivePlayers[rng.nextInt(alivePlayers.length)] : undefined;
  if (victim !== undefined) {
    const playerX = unitsToTile(victim.x);
    const playerY = unitsToTile(victim.y);
    const nearTiles = freeTiles.filter(
      (tile) => Math.abs(tile.x - playerX) + Math.abs(tile.y - playerY) <= THROW_NEAR_PLAYER_RADIUS,
    );
    if (nearTiles.length > 0) {
      return nearTiles[rng.nextInt(nearTiles.length)] ?? null;
    }
  }
  return freeTiles[rng.nextInt(freeTiles.length)] ?? null;
}

/**
 * Semua petak lantai yang belum berisi mercon dan belum jadi tujuan lemparan lain,
 * urut baris lalu kolom (urutan tetap supaya hasil undian bisa diulang dari seed).
 * Dipanggil dari pickThrowTarget.
 */
function collectFreeTiles(
  map: GameMap,
  bombs: readonly BombState[],
  incoming: readonly IncomingThrow[],
): { x: number; y: number }[] {
  const tiles: { x: number; y: number }[] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const hasBomb = bombs.some((bomb) => bomb.tileX === x && bomb.tileY === y);
      const targeted = incoming.some((throwing) => throwing.tileX === x && throwing.tileY === y);
      if (getTile(map, x, y) === "floor" && !hasBomb && !targeted) {
        tiles.push({ x, y });
      }
    }
  }
  return tiles;
}
