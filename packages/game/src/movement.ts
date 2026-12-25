import { getTile, type GameMap } from "./map";
import type { Direction, PlayerState } from "./state";
import { tileCenterUnits, unitsToTile } from "./units";

/**
 * Seberapa jauh (dalam unit) pemain boleh meleset dari garis tengah lajur tujuan supaya
 * masih bisa berbelok. 480 unit = 0,4 petak (ADR-0005). Angka awal, disetel saat playtest.
 */
export const CORNER_TOLERANCE_UNITS = 480;

/**
 * Menggerakkan satu pemain selama satu tick, mengikuti aturan gerak berbasis lajur.
 *
 * Dipanggil dari: tick() di match.ts, sekali per pemain per tick.
 * Input: pemain, arah yang ditekan (null = diam), dan peta.
 * Output: salinan pemain dengan posisi dan arah hadap baru. Pemain asli tidak diubah.
 *
 * Supaya logic yang sama berlaku untuk keempat arah, posisi diubah ke dua koordinat:
 * - along: koordinat di sumbu gerak (x untuk kiri/kanan, y untuk atas/bawah)
 * - across: koordinat di sumbu tegak lurus
 *
 * Langkahnya:
 * 1. Kalau across belum di garis tengah lajur, coba corner sliding: geser across ke garis
 *    tengah, asalkan melesetnya masih dalam toleransi dan petak tujuan terbuka. Kalau
 *    tidak memenuhi, pemain diam (hanya arah hadap yang berubah).
 * 2. Sisa jatah gerak tick ini dipakai untuk maju di sepanjang lajur sampai mentok.
 *
 * Contoh: pemain di (x 4500, y 1800) menekan "bawah". x meleset 300 dari tengah kolom 3
 * (4200), masih di bawah 480. Kalau petak (3, 2) terbuka, x digeser 80 ke 4420. Setelah
 * beberapa tick x tepat 4200, lalu pemain mulai turun.
 */
export function movePlayer(
  player: PlayerState,
  direction: Direction | null,
  map: GameMap,
): PlayerState {
  if (direction === null) {
    return player;
  }

  const isHorizontal = direction === "left" || direction === "right";
  const sign = direction === "left" || direction === "up" ? -1 : 1;
  let along = isHorizontal ? player.x : player.y;
  let across = isHorizontal ? player.y : player.x;
  let budget = player.speed;

  /** Cek petak berdasarkan koordinat along/across, diubah kembali ke (x, y) peta. */
  const isOpen = (alongTile: number, acrossTile: number): boolean =>
    isHorizontal ? isWalkable(map, alongTile, acrossTile) : isWalkable(map, acrossTile, alongTile);

  const acrossTile = unitsToTile(across);
  const offset = across - tileCenterUnits(acrossTile);

  // Langkah 1: corner sliding.
  if (offset !== 0) {
    const tooFar = Math.abs(offset) > CORNER_TOLERANCE_UNITS;
    const targetOpen = isOpen(unitsToTile(along) + sign, acrossTile);
    if (tooFar || !targetOpen) {
      return { ...player, facing: direction };
    }
    const slide = Math.min(budget, Math.abs(offset));
    across -= Math.sign(offset) * slide;
    budget -= slide;
  }

  // Langkah 2: maju di sepanjang lajur.
  if (budget > 0) {
    const nextOpen = isOpen(unitsToTile(along) + sign, acrossTile);
    along = moveAlongLane(along, sign, budget, nextOpen);
  }

  return isHorizontal
    ? { ...player, x: along, y: across, facing: direction }
    : { ...player, x: across, y: along, facing: direction };
}

/**
 * Menghitung posisi baru di sepanjang lajur.
 *
 * Kalau petak berikutnya terbuka, pemain maju sejauh `budget`. Kalau tertutup, pemain
 * boleh maju paling jauh sampai titik tengah petak saat ini, tidak boleh melewatinya.
 * Kecepatan maksimal (140) selalu di bawah setengah petak (600), jadi dalam satu tick
 * pemain tidak mungkin melompati titik tengah petak berikutnya.
 *
 * Contoh, maju ke kanan (sign +1) dengan budget 80 dan petak kanan tertutup:
 * - along 4150 -> 4200 (berhenti tepat di tengah petak 3)
 * - along 4200 -> 4200 (sudah mentok, diam)
 */
function moveAlongLane(along: number, sign: number, budget: number, nextOpen: boolean): number {
  const target = along + sign * budget;
  if (nextOpen) {
    return target;
  }
  const center = tileCenterUnits(unitsToTile(along));
  if (sign > 0) {
    return Math.min(target, Math.max(center, along));
  }
  return Math.max(target, Math.min(center, along));
}

/**
 * true kalau petak bisa diinjak. Untuk sekarang hanya lantai. Mulai langkah 4, mercon
 * juga akan menghalangi.
 */
function isWalkable(map: GameMap, x: number, y: number): boolean {
  return getTile(map, x, y) === "floor";
}
