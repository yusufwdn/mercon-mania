// Satuan ruang dan waktu di logic game (ADR-0004).
//
// Posisi memakai bilangan bulat: 1 petak = 1200 unit. Waktu memakai tick: 1 detik = 60
// tick. Angka 1200 dipilih supaya semua kecepatan di dokumen desain menjadi bilangan
// bulat per tick, contoh 4 petak/detik = 4 x 1200 / 60 = 80 unit per tick.

export const TILE_UNITS = 1200;
export const HALF_TILE_UNITS = TILE_UNITS / 2;
export const TICKS_PER_SECOND = 60;

/**
 * Posisi titik tengah petak ke-n dalam unit.
 * Contoh: petak 0 -> 600, petak 1 -> 1800, petak 3 -> 4200.
 */
export function tileCenterUnits(tile: number): number {
  return tile * TILE_UNITS + HALF_TILE_UNITS;
}

/**
 * Petak yang memuat posisi tertentu.
 * Contoh: 1799 -> petak 1, 2400 -> petak 2.
 */
export function unitsToTile(units: number): number {
  return Math.floor(units / TILE_UNITS);
}

/**
 * Mengubah kecepatan dari petak/detik (satuan dokumen desain) ke unit/tick (satuan
 * logic). Melempar Error kalau hasilnya bukan bilangan bulat, supaya angka desain yang
 * tidak cocok dengan sistem unit langsung ketahuan.
 */
export function tilesPerSecondToUnitsPerTick(tilesPerSecond: number): number {
  const unitsPerTick = (tilesPerSecond * TILE_UNITS) / TICKS_PER_SECOND;
  if (!Number.isInteger(unitsPerTick)) {
    throw new Error(
      `${tilesPerSecond} tiles/s gives ${unitsPerTick} units/tick, which is not an integer`,
    );
  }
  return unitsPerTick;
}
