import { computeBlastArea } from "../bombs";
import { tileIndex, type GameMap } from "../map";
import type { BombState, FlameState } from "../state";

/** Nilai untuk petak yang tidak akan terkena api dari mercon yang ada sekarang. */
export const SAFE = Number.POSITIVE_INFINITY;

/**
 * Peta bahaya: untuk setiap petak, berapa tick lagi petak itu terbakar.
 * - 0: sedang berapi sekarang.
 * - 1, 2, ...: akan terkena ledakan dalam sekian tick.
 * - SAFE: tidak terkena mercon mana pun yang ada sekarang.
 *
 * Indeks memakai tileIndex (y * width + x), sama seperti GameMap.tiles.
 */
export interface DangerMap {
  ticksUntilFire: number[];
}

/**
 * Menghitung peta bahaya dari mercon dan api yang ada.
 *
 * Dipanggil dari: Bot, setiap tick, dan saat bot "membayangkan" menaruh mercon
 * (mercon khayalan ditambahkan ke daftar bombs).
 * Input:
 * - includeChains: kalau true, ledakan berantai ikut dihitung. Bot level mudah memakai
 *   false, jadi ia tidak sadar mercon di dekatnya bisa meledak lebih cepat karena terpicu.
 *
 * Langkah:
 * 1. Sumbu efektif setiap mercon = sisa sumbunya. Mercon yang berdiri di api meledak
 *    di tick berikutnya (sama dengan aturan updateBombs).
 * 2. Berantai: kalau ledakan A mengenai mercon B dan A meledak lebih dulu, sumbu efektif
 *    B diturunkan menjadi sumbu A. Diulang sampai tidak ada yang berubah, karena
 *    penurunan B bisa ikut menurunkan C, dan seterusnya.
 * 3. Setiap petak di area ledakan mendapat nilai terkecil dari sumbu efektif mercon yang
 *    mengenainya. Petak yang sedang berapi bernilai 0.
 *
 * Contoh: mercon A sumbu 10 di (2, 1), mercon B sumbu 100 di (4, 1), jangkauan 2.
 * A mengenai B, jadi B ikut meledak di tick 10. Petak (6, 1) yang hanya terkena B
 * bernilai 10, bukan 100.
 */
export function computeDangerMap(
  map: GameMap,
  bombs: readonly BombState[],
  flames: readonly FlameState[],
  includeChains: boolean,
): DangerMap {
  const ticksUntilFire: number[] = new Array<number>(map.width * map.height).fill(SAFE);
  for (const flame of flames) {
    ticksUntilFire[tileIndex(map.width, flame.tileX, flame.tileY)] = 0;
  }

  // Langkah 1.
  const fuses = bombs.map((bomb) => {
    const onFire = ticksUntilFire[tileIndex(map.width, bomb.tileX, bomb.tileY)] === 0;
    return onFire ? Math.min(bomb.fuseTicks, 1) : bomb.fuseTicks;
  });
  const areas = bombs.map((bomb) =>
    computeBlastArea(map, bomb).flameTiles.map((tile) => tileIndex(map.width, tile.x, tile.y)),
  );

  // Langkah 2.
  if (includeChains) {
    lowerChainedFuses(map.width, bombs, areas, fuses);
  }

  // Langkah 3.
  areas.forEach((area, bombIndex) => {
    const fuse = fuses[bombIndex] ?? SAFE;
    for (const index of area) {
      const current = ticksUntilFire[index] ?? SAFE;
      ticksUntilFire[index] = Math.min(current, fuse);
    }
  });

  return { ticksUntilFire };
}

/**
 * Menurunkan sumbu efektif mercon yang akan terpicu ledakan mercon lain.
 * Mengubah array `fuses` langsung (milik computeDangerMap, tidak keluar dari sana).
 * Jumlah mercon paling banyak puluhan, jadi perulangan sampai stabil ini murah.
 */
function lowerChainedFuses(
  width: number,
  bombs: readonly BombState[],
  areas: readonly number[][],
  fuses: number[],
): void {
  const bombTiles = bombs.map((bomb) => tileIndex(width, bomb.tileX, bomb.tileY));
  let changed = true;
  while (changed) {
    changed = false;
    areas.forEach((area, source) => {
      const sourceFuse = fuses[source] ?? SAFE;
      bombTiles.forEach((tile, target) => {
        const targetFuse = fuses[target] ?? SAFE;
        if (target !== source && sourceFuse < targetFuse && area.includes(tile)) {
          fuses[target] = sourceFuse;
          changed = true;
        }
      });
    });
  }
}

/** true kalau petak aman dari semua mercon dan api yang ada. */
export function isSafe(danger: DangerMap, index: number): boolean {
  return danger.ticksUntilFire[index] === SAFE;
}
