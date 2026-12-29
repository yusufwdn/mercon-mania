import { getTile, isInsideMap, isMapBorder, tileIndex, type GameMap, type TileKind, type TilePos } from "./map";
import { CABE_RAWIT_RANGE } from "./pocong";
import type { BlastAxis, BlastType, BombState, Direction, FlameState, GameEvent, PlayerState } from "./state";
import { TICKS_PER_SECOND, unitsToTile } from "./units";

/** Sumbu mercon: 2,5 detik (docs/design/game-design.md Bagian 4.3). */
export const FUSE_TICKS = 2.5 * TICKS_PER_SECOND;

/** Lama api menyala: 0,5 detik. */
export const FLAME_TICKS = 0.5 * TICKS_PER_SECOND;

/** Tambahan jangkauan Kembang Api Roket dibanding jangkauan pemain. */
export const ROKET_RANGE_BONUS = 2;

/** Jangkauan Kembang Api Roket paling jauh, setelah tambahan. */
export const MAX_ROKET_RANGE = 9;

/** Empat arah lurus: bentuk plus dan tembus. */
const STRAIGHT_DIRECTIONS: readonly TilePos[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/** Dua arah roket untuk setiap sumbu. */
const AXIS_DIRECTIONS: Readonly<Record<BlastAxis, readonly TilePos[]>> = {
  horizontal: [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
  ],
  vertical: [
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ],
};

/** Empat arah diagonal: bentuk kincir. */
const DIAGONAL_DIRECTIONS: readonly TilePos[] = [
  { x: 1, y: 1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: -1, y: -1 },
];

/**
 * Aturan satu bentuk ledakan, dibaca computeBlastArea.
 * - directions: arah penjalaran. "axis" berarti dua arah di sumbu mercon (roket).
 * - rangeBonus: tambahan jangkauan dari jangkauan mercon.
 * - maxRange: jangkauan paling jauh setelah tambahan.
 * - passesCrates: kardus hancur tetapi api jalan terus di belakangnya.
 * - jumpsInnerWalls: dinding di dalam arena (tiang) dilewati tanpa jadi api; pagar arena
 *   tetap menghentikan.
 *
 * Bentuk baru cukup menambah satu baris di tabel ini (ADR-0021).
 */
interface BlastRule {
  directions: readonly TilePos[] | "axis";
  rangeBonus: number;
  maxRange: number;
  passesCrates: boolean;
  jumpsInnerWalls: boolean;
}

const BLAST_RULES: Readonly<Record<BlastType, BlastRule>> = {
  plus: { directions: STRAIGHT_DIRECTIONS, rangeBonus: 0, maxRange: Infinity, passesCrates: false, jumpsInnerWalls: false },
  roket: { directions: "axis", rangeBonus: ROKET_RANGE_BONUS, maxRange: MAX_ROKET_RANGE, passesCrates: false, jumpsInnerWalls: false },
  kincir: { directions: DIAGONAL_DIRECTIONS, rangeBonus: 0, maxRange: Infinity, passesCrates: false, jumpsInnerWalls: true },
  tembus: { directions: STRAIGHT_DIRECTIONS, rangeBonus: 0, maxRange: Infinity, passesCrates: true, jumpsInnerWalls: false },
};

/**
 * Bentuk ledakan mercon yang tidak ikut power-up: cabe rawit pocong dan lemparan
 * penonton. Sumbunya tidak dipakai oleh bentuk plus.
 */
export const PLUS_BLAST: Readonly<{ blastType: BlastType; axis: BlastAxis }> = {
  blastType: "plus",
  axis: "horizontal",
};

/** Sumbu dari arah hadap: kiri dan kanan -> horizontal, atas dan bawah -> vertical. */
export function axisOf(direction: Direction): BlastAxis {
  return direction === "left" || direction === "right" ? "horizontal" : "vertical";
}

/**
 * Bentuk ledakan yang disalin ke mercon baru milik pemain ini: pocong selalu plus (cabe
 * rawit), pemain lain memakai blastType-nya, dengan sumbu dari arah hadap terakhir. Pemain
 * yang diam memakai arah hadap terakhirnya juga.
 *
 * Dipanggil dari: tryPlaceBomb, dan Bot untuk mercon khayalannya, supaya keduanya sama.
 */
export function blastShapeFor(player: PlayerState): { blastType: BlastType; axis: BlastAxis } {
  if (player.status === "pocong") {
    return PLUS_BLAST;
  }
  return { blastType: player.blastType, axis: axisOf(player.facing) };
}

/**
 * Mencoba menaruh mercon untuk satu pemain di petak tempat titik tengahnya berada.
 *
 * - Pemain hidup menaruh mercon biasa, selama jatah mercon aktifnya belum habis.
 * - Pocong menaruh cabe rawit (jangkauan CABE_RAWIT_RANGE), selama jedanya sudah habis.
 *   Jeda dipasang oleh tick() setelah cabe rawit berhasil ditaruh.
 * - Pemain gosong tidak bisa menaruh apa pun.
 *
 * Dipanggil dari: tick() di match.ts untuk setiap pemain yang menekan tombol mercon, dan
 * dari Bot untuk mengecek "bisakah aku menaruh mercon sekarang".
 * Output: mercon baru, atau null kalau tidak boleh (aturan di atas, atau petak itu sudah
 * berisi mercon).
 */
export function tryPlaceBomb(
  player: PlayerState,
  bombs: readonly BombState[],
  bombId: number,
): BombState | null {
  if (player.status === "burned") {
    return null;
  }
  const isPocong = player.status === "pocong";
  if (isPocong && player.cabeCooldownTicks > 0) {
    return null;
  }
  const activeBombs = bombs.filter((bomb) => bomb.ownerId === player.id).length;
  if (!isPocong && activeBombs >= player.bombCapacity) {
    return null;
  }
  const tileX = unitsToTile(player.x);
  const tileY = unitsToTile(player.y);
  const occupied = bombs.some((bomb) => bomb.tileX === tileX && bomb.tileY === tileY);
  if (occupied) {
    return null;
  }
  return {
    id: bombId,
    ownerId: player.id,
    kind: isPocong ? "cabeRawit" : "mercon",
    tileX,
    tileY,
    fuseTicks: FUSE_TICKS,
    range: isPocong ? CABE_RAWIT_RANGE : player.bombRange,
    ...blastShapeFor(player),
    slide: null,
    slideTicks: 0,
  };
}

/**
 * Petak-petak yang terkena satu ledakan, dihitung dari petak mercon ke setiap arah
 * bentuknya.
 * - flameTiles: petak yang menjadi api (termasuk petak mercon itu sendiri).
 * - crateTiles: kardus yang terkena. Kardus tidak ikut menjadi api, juga untuk Mercon
 *   Tembus, supaya power-up yang muncul dari kardus tidak langsung terbakar api yang sama.
 */
export interface BlastArea {
  flameTiles: TilePos[];
  crateTiles: TilePos[];
}

/**
 * Menghitung area satu ledakan sesuai bentuknya (BLAST_RULES).
 *
 * Untuk setiap arah bentuk itu, petak diperiksa dari yang terdekat sampai sejauh
 * jangkauannya (range + rangeBonus, paling jauh maxRange):
 * 1. dinding keras -> berhenti, petak itu tidak kena. Kincir melewati dinding di dalam
 *    arena (tiang) dan lanjut ke petak berikutnya; pagar arena tetap menghentikannya.
 * 2. kardus        -> kardus kena, lalu berhenti. Tembus lanjut ke petak berikutnya.
 * 3. lainnya       -> jadi api, lanjut (mercon dan pemain tidak menghentikan api)
 *
 * Contoh jangkauan 2 di tempat terbuka:
 * - plus: 1 + 4 x 2 = 9 petak api.
 * - roket: jangkauan 4 ke dua arah, 1 + 2 x 4 = 9 petak api dalam satu garis.
 * - kincir: 1 + 4 x 2 = 9 petak api di dua garis diagonal yang bersilangan.
 *
 * Diekspor supaya bot bisa memperkirakan ledakan dengan aturan yang sama persis
 * (bot/danger.ts), bukan salinan yang bisa berbeda diam-diam.
 *
 * Peta yang dipakai adalah peta di awal tick. Kardus yang hancur oleh ledakan lain di tick
 * yang sama tetap menghalangi, jadi dua mercon yang meledak bersamaan tidak bisa
 * "menembus" kardus yang sama.
 */
export function computeBlastArea(map: GameMap, bomb: BombState): BlastArea {
  const rule = BLAST_RULES[bomb.blastType];
  const directions = rule.directions === "axis" ? AXIS_DIRECTIONS[bomb.axis] : rule.directions;
  const reach = Math.min(bomb.range + rule.rangeBonus, rule.maxRange);
  const flameTiles: TilePos[] = [{ x: bomb.tileX, y: bomb.tileY }];
  const crateTiles: TilePos[] = [];

  for (const direction of directions) {
    for (let step = 1; step <= reach; step++) {
      const x = bomb.tileX + direction.x * step;
      const y = bomb.tileY + direction.y * step;
      // Pagar arena selalu dinding, jadi ini hanya jaga-jaga untuk peta yang salah bentuk.
      if (!isInsideMap(map, x, y)) {
        break;
      }
      const tile: TileKind = getTile(map, x, y);
      if (tile === "wall") {
        if (rule.jumpsInnerWalls && !isMapBorder(map, x, y)) {
          continue;
        }
        break;
      }
      if (tile === "crate") {
        crateTiles.push({ x, y });
        if (rule.passesCrates) {
          continue;
        }
        break;
      }
      flameTiles.push({ x, y });
    }
  }
  return { flameTiles, crateTiles };
}

/**
 * Hasil pembaruan mercon dan api dalam satu tick.
 * - blastTiles: petak yang terkena ledakan di tick ini (bukan api sisa tick sebelumnya).
 *   Dipakai untuk menghancurkan power-up yang tergeletak.
 * - destroyedCrates: kardus yang hancur di tick ini. Dipakai untuk memunculkan isinya.
 */
export interface BombUpdate {
  map: GameMap;
  bombs: BombState[];
  flames: FlameState[];
  blastTiles: TilePos[];
  destroyedCrates: TilePos[];
  events: GameEvent[];
}

/**
 * Memajukan semua mercon dan api satu tick, termasuk ledakan berantai.
 *
 * Dipanggil dari: tick() di match.ts, sekali per tick.
 * Input: peta, mercon, dan api dari state sekarang. Tidak ada yang diubah langsung.
 * Output: peta (kardus yang hancur sudah jadi lantai), mercon yang tersisa, api, petak
 * yang baru terkena ledakan, kardus yang hancur, dan event.
 *
 * Urutan:
 * 1. Kurangi sisa waktu api, buang yang habis.
 * 2. Kurangi sumbu semua mercon.
 * 3. Antrekan mercon yang sumbunya habis atau berada di petak yang masih berapi.
 * 4. Ledakkan antrean satu per satu. Kalau api sebuah ledakan mengenai mercon lain, mercon
 *    itu ikut masuk antrean (berantai) dan meledak di tick yang sama.
 * 5. Ubah kardus yang terkena menjadi lantai.
 */
export function updateBombs(
  map: GameMap,
  bombs: readonly BombState[],
  flames: readonly FlameState[],
): BombUpdate {
  const events: GameEvent[] = [];

  // Langkah 1. Api disimpan per indeks petak supaya api yang bertumpuk tidak dobel.
  const flamesByTile = new Map<number, FlameState>();
  for (const flame of flames) {
    if (flame.ticksLeft > 1) {
      const index = tileIndex(map.width, flame.tileX, flame.tileY);
      flamesByTile.set(index, { ...flame, ticksLeft: flame.ticksLeft - 1 });
    }
  }

  // Langkah 2.
  const tickedBombs = bombs.map((bomb) => ({ ...bomb, fuseTicks: bomb.fuseTicks - 1 }));
  const bombsByTile = new Map<number, BombState>();
  for (const bomb of tickedBombs) {
    bombsByTile.set(tileIndex(map.width, bomb.tileX, bomb.tileY), bomb);
  }

  // Langkah 3.
  const queue = tickedBombs.filter(
    (bomb) =>
      bomb.fuseTicks <= 0 || flamesByTile.has(tileIndex(map.width, bomb.tileX, bomb.tileY)),
  );

  // Langkah 4.
  const explodedIds = new Set<number>();
  const crateIndices = new Set<number>();
  const blastTiles: TilePos[] = [];
  while (queue.length > 0) {
    const bomb = queue.shift();
    if (bomb === undefined || explodedIds.has(bomb.id)) {
      continue;
    }
    explodedIds.add(bomb.id);
    events.push({ type: "bombExploded", bombId: bomb.id, tileX: bomb.tileX, tileY: bomb.tileY });

    const blast = computeBlastArea(map, bomb);
    for (const tile of blast.flameTiles) {
      blastTiles.push(tile);
      const index = tileIndex(map.width, tile.x, tile.y);
      flamesByTile.set(index, { tileX: tile.x, tileY: tile.y, ticksLeft: FLAME_TICKS });
      const hitBomb = bombsByTile.get(index);
      if (hitBomb !== undefined && !explodedIds.has(hitBomb.id)) {
        queue.push(hitBomb);
      }
    }
    for (const tile of blast.crateTiles) {
      crateIndices.add(tileIndex(map.width, tile.x, tile.y));
    }
  }

  // Langkah 5.
  const destroyedCrates = [...crateIndices].map((index) => ({
    x: index % map.width,
    y: Math.floor(index / map.width),
  }));
  for (const crate of destroyedCrates) {
    events.push({ type: "crateDestroyed", tileX: crate.x, tileY: crate.y });
  }

  return {
    map: destroyCrates(map, crateIndices),
    bombs: tickedBombs.filter((bomb) => !explodedIds.has(bomb.id)),
    flames: [...flamesByTile.values()],
    blastTiles,
    destroyedCrates,
    events,
  };
}

/**
 * Mengubah kardus di indeks yang diberikan menjadi lantai.
 * Kalau tidak ada kardus yang hancur, peta lama dikembalikan apa adanya (tanpa disalin),
 * karena peta adalah objek terbesar di state.
 */
function destroyCrates(map: GameMap, crateIndices: Set<number>): GameMap {
  if (crateIndices.size === 0) {
    return map;
  }
  const tiles = [...map.tiles];
  for (const index of crateIndices) {
    tiles[index] = "floor";
  }
  return { ...map, tiles };
}

/**
 * true kalau titik tengah pemain berada di petak yang sedang berapi.
 * Dipanggil dari tick() untuk menentukan siapa yang gosong.
 */
export function isInFlames(player: PlayerState, flames: readonly FlameState[]): boolean {
  const tileX = unitsToTile(player.x);
  const tileY = unitsToTile(player.y);
  return flames.some((flame) => flame.tileX === tileX && flame.tileY === tileY);
}
