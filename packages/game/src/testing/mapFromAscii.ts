import type { GameMap, TileKind } from "../map";

/**
 * Helper khusus test: membuat GameMap dari gambar ASCII supaya skenario test mudah
 * dibaca. Tidak diekspor dari index.ts.
 *
 * Simbol: "#" = wall, "c" = crate, "." = floor.
 * Titik muncul tidak dipakai di test gerak, jadi diisi kosong.
 *
 * Contoh:
 *   mapFromAscii([
 *     "#####",
 *     "#..c#",
 *     "#####",
 *   ])
 *
 * Melempar Error kalau baris tidak sama panjang atau ada simbol yang tidak dikenal.
 */
export function mapFromAscii(rows: string[]): GameMap {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const tiles: TileKind[] = [];

  rows.forEach((row, y) => {
    if (row.length !== width) {
      throw new Error(`Row ${y} has length ${row.length}, expected ${width}`);
    }
    for (const symbol of row) {
      tiles.push(symbolToTile(symbol));
    }
  });

  return { id: "gangKampung", width, height, tiles, spawns: [] };
}

function symbolToTile(symbol: string): TileKind {
  switch (symbol) {
    case "#":
      return "wall";
    case "c":
      return "crate";
    case ".":
      return "floor";
    default:
      throw new Error(`Unknown map symbol "${symbol}"`);
  }
}
