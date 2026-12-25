import { getTile, tileIndex, type GameMap, type TilePos } from "../map";

/** Penanda petak yang tidak terjangkau di SearchResult. */
export const UNREACHABLE = -1;

/**
 * Hasil pencarian jalan dari satu petak awal ke seluruh peta.
 * - distance[i]: jumlah langkah dari petak awal ke petak i, atau UNREACHABLE.
 * - previous[i]: petak sebelum i di jalur terpendek, untuk menyusun ulang jalurnya.
 * - order: petak terjangkau urut dari yang terdekat (termasuk petak awal di posisi 0).
 */
export interface SearchResult {
  width: number;
  start: number;
  distance: number[];
  previous: number[];
  order: number[];
}

/**
 * Fungsi yang memutuskan apakah petak boleh dimasuki.
 * - index: petak yang mau dimasuki.
 * - steps: langkah ke berapa petak itu akan dicapai (1 = tetangga petak awal).
 * Dipakai bot untuk menolak petak bermercon, berapi, atau yang terbakar sebelum sempat
 * dilewati.
 */
export type CanEnter = (index: number, steps: number) => boolean;

/** Urutan tetangga tetap, supaya hasil pencarian selalu sama untuk input yang sama. */
const NEIGHBORS: readonly TilePos[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

/**
 * Pencarian melebar (BFS) dari petak awal. Karena setiap langkah sama mahalnya (satu
 * petak), BFS selalu menemukan jalur terpendek, dan petak ditemukan urut dari yang
 * terdekat.
 *
 * Dipanggil dari: Bot, untuk mencari petak aman terdekat, power-up, dan tempat menaruh
 * mercon.
 * Input: peta, petak awal, batas langkah (supaya pencarian tidak terlalu jauh), dan
 * aturan canEnter. Hanya lantai yang pernah dimasuki; canEnter menambah larangan lain.
 */
export function searchFrom(
  map: GameMap,
  start: TilePos,
  maxSteps: number,
  canEnter: CanEnter,
): SearchResult {
  const size = map.width * map.height;
  const distance: number[] = new Array<number>(size).fill(UNREACHABLE);
  const previous: number[] = new Array<number>(size).fill(UNREACHABLE);
  const startIndex = tileIndex(map.width, start.x, start.y);
  distance[startIndex] = 0;
  const order = [startIndex];

  // `order` sekaligus menjadi antrean BFS: dibaca dari depan, ditambah di belakang.
  for (let head = 0; head < order.length; head++) {
    const current = order[head] ?? startIndex;
    const steps = (distance[current] ?? 0) + 1;
    if (steps > maxSteps) {
      continue;
    }
    const x = current % map.width;
    const y = Math.floor(current / map.width);
    for (const offset of NEIGHBORS) {
      const nextX = x + offset.x;
      const nextY = y + offset.y;
      const next = tileIndex(map.width, nextX, nextY);
      if (distance[next] !== UNREACHABLE || getTile(map, nextX, nextY) !== "floor") {
        continue;
      }
      if (!canEnter(next, steps)) {
        continue;
      }
      distance[next] = steps;
      previous[next] = current;
      order.push(next);
    }
  }
  return { width: map.width, start: startIndex, distance, previous, order };
}

/**
 * Menyusun jalur dari petak awal ke target, tanpa petak awal itu sendiri.
 * Contoh: awal (1, 1), target (3, 1) -> [(2, 1), (3, 1)]. Target = petak awal -> [].
 * Melempar Error kalau target tidak terjangkau; pemanggil wajib memeriksa distance dulu.
 */
export function pathTo(result: SearchResult, target: number): TilePos[] {
  if (result.distance[target] === UNREACHABLE) {
    throw new Error(`Tile ${target} is not reachable from ${result.start}`);
  }
  const path: TilePos[] = [];
  let current = target;
  while (current !== result.start) {
    path.push({ x: current % result.width, y: Math.floor(current / result.width) });
    current = result.previous[current] ?? result.start;
  }
  return path.reverse();
}

/** Jumlah tetangga lantai sebuah petak. 1 berarti ujung lorong buntu. */
export function countFloorNeighbors(map: GameMap, index: number): number {
  const x = index % map.width;
  const y = Math.floor(index / map.width);
  return NEIGHBORS.filter((offset) => getTile(map, x + offset.x, y + offset.y) === "floor").length;
}
