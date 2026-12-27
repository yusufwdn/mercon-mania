import type { BombState } from "./state";
import { isRowFlooded, type HazardState } from "./hazards";
import { tileIndex, type GameMap } from "./map";
import { movePlayer } from "./movement";
import { canAct } from "./pocong";
import type { Direction, PlayerState } from "./state";
import { unitsToTile } from "./units";

/**
 * Indeks petak yang berisi mercon, untuk pemeriksaan "petak bisa dilewati" di movePlayer.
 * Contoh: peta lebar 21, mercon di (3, 2) -> indeks 2 * 21 + 3 = 45.
 */
export function bombTileIndices(mapWidth: number, bombs: readonly BombState[]): Set<number> {
  return new Set(bombs.map((bomb) => tileIndex(mapWidth, bomb.tileX, bomb.tileY)));
}

/**
 * Gerak satu pemain selama satu tick, lengkap dengan aturan yang memengaruhi gerak:
 * pemain yang gosong tidak bergerak, dan pemain di baris yang tergenang air pasang
 * bergerak setengah kecepatan.
 *
 * Dipanggil dari dua tempat, supaya hasilnya pasti sama:
 * - tick() di match.ts, untuk semua pemain (server dan mode lokal).
 * - prediksi gerak di klien online (apps/web/src/online/Predictor.ts), untuk karakter
 *   pemain itu sendiri, supaya karakternya langsung bergerak tanpa menunggu server.
 *
 * Input: pemain, arah (null = diam), peta, indeks petak bermercon (bombTileIndices),
 * bahaya arena ronde ini, dan nomor tick yang sedang dihitung (untuk tinggi air pasang).
 * Output: salinan pemain dengan posisi dan arah hadap baru. Kecepatan asli dipertahankan,
 * karena air hanya memperlambat selama pemain berada di dalamnya.
 */
export function stepPlayerMovement(
  player: PlayerState,
  move: Direction | null,
  map: GameMap,
  bombTiles: ReadonlySet<number>,
  hazard: HazardState | null,
  tickNumber: number,
): PlayerState {
  if (!canAct(player)) {
    return player;
  }
  if (!isRowFlooded(hazard, map, tickNumber, unitsToTile(player.y))) {
    return movePlayer(player, move, map, bombTiles);
  }
  const moved = movePlayer({ ...player, speed: Math.floor(player.speed / 2) }, move, map, bombTiles);
  return { ...moved, speed: player.speed };
}
