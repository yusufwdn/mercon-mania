import {
  activeTicks,
  HAZARD_WARNING_TICKS,
  type HazardOccurrence,
  type HazardState,
} from "@mercon-mania/game";

// Hitungan murni untuk tampilan bahaya arena: seberapa gelap saat mati lampu, dan di
// mana rombongan motor berada (termasuk saat masih di gang luar arena). Dipisah dari
// HazardView supaya bisa dites tanpa Three.js.

/** Lama lampu meredup atau menyala lagi di awal dan akhir mati lampu, dalam tick. */
const BLACKOUT_FADE_TICKS = 15;
/** Motor sudah terlihat sekian petak sebelum masuk arena, dan masih terlihat setelah keluar. */
export const MOTORCADE_OUTSIDE_TILES = 3;
/** Jarak antar motor dalam rombongan, dalam petak. */
export const MOTORCADE_GAP_TILES = 0.9;
/** Jumlah motor dalam rombongan. */
export const MOTORCADE_BIKES = 3;

/**
 * Tingkat gelap untuk mati lampu: 0 = terang biasa, 1 = gelap penuh.
 * - Peringatan: lampu berkedip (kadang meredup 60 persen), pola dari waktu frame.
 * - Aktif: meredup selama BLACKOUT_FADE_TICKS, gelap, lalu terang lagi di akhir.
 * `tick` boleh pecahan (tick sebelumnya + alpha) supaya peredupan halus.
 *
 * Contoh: 5 tick setelah aktif -> 5 / 15 = 0,33.
 */
export function blackoutDarkness(hazard: HazardState | null, tick: number, timeMs: number, mapWidth: number): number {
  if (hazard === null || hazard.kind !== "blackout" || hazard.current === null) {
    return 0;
  }
  const elapsed = tick - hazard.current.startTick - HAZARD_WARNING_TICKS;
  if (elapsed < 0) {
    return isFlickerDim(timeMs) ? 0.6 : 0;
  }
  const remaining = activeTicks("blackout", mapWidth) - elapsed;
  return Math.max(0, Math.min(1, elapsed / BLACKOUT_FADE_TICKS, remaining / BLACKOUT_FADE_TICKS));
}

/**
 * Pola kedip lampu saat peringatan: dua gelombang dengan kecepatan berbeda dijumlahkan,
 * jadi kedipnya terasa tidak teratur seperti listrik yang mau putus.
 */
function isFlickerDim(timeMs: number): boolean {
  return Math.sin(timeMs * 0.021) + Math.sin(timeMs * 0.057) > 1.1;
}

/**
 * Kolom (pecahan) motor ke-`bike` dalam rombongan, atau null kalau motor itu sedang
 * tidak terlihat. Motor pertama berada di kepala rombongan, sama dengan motorcadeHead()
 * di game, tetapi di sini rombongan juga digambar saat masih di gang sebelum dan sesudah
 * arena, supaya tidak muncul tiba-tiba.
 *
 * Contoh peta selebar 21, arah ke kanan, 12 tick setelah aktif: kepala di kolom
 * 1 + 12 / 6 = 3, motor kedua di 3 - 0,9 = 2,1.
 */
export function motorcadeBikeColumn(
  occurrence: HazardOccurrence,
  mapWidth: number,
  tick: number,
  ticksPerTile: number,
  bike: number,
): number | null {
  const elapsed = tick - occurrence.startTick - HAZARD_WARNING_TICKS;
  const startColumn = occurrence.direction > 0 ? 1 : mapWidth - 2;
  const head = startColumn + (occurrence.direction * elapsed) / ticksPerTile;
  const column = head - occurrence.direction * bike * MOTORCADE_GAP_TILES;
  const inView = column >= -MOTORCADE_OUTSIDE_TILES && column <= mapWidth - 1 + MOTORCADE_OUTSIDE_TILES;
  const started = (column - startColumn) * occurrence.direction >= -MOTORCADE_OUTSIDE_TILES;
  return inView && started ? column : null;
}

/**
 * Tinggi lompatan motor saat melewati tembok tepi (kolom 0 dan kolom terakhir), supaya
 * motor terlihat melompati tembok, bukan menembusnya. Bentuknya lengkung setengah
 * lingkaran selebar 2 petak dengan puncak 0,9 di atas tembok.
 */
export function wallJumpHeight(column: number, mapWidth: number): number {
  const distance = Math.min(Math.abs(column), Math.abs(column - (mapWidth - 1)));
  if (distance >= 1) {
    return 0;
  }
  return 0.9 * Math.cos((distance * Math.PI) / 2);
}
