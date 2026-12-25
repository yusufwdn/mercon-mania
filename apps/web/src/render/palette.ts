// Warna placeholder untuk v0.1, sebelum tekstur dan latar dari Google Flow masuk (v0.2).
// Disimpan di satu tempat supaya mudah diganti tanpa mencari di banyak file.
// Format 0xRRGGBB untuk material Three.js, format "#rrggbb" untuk canvas 2D.

export const COLORS = {
  background: 0x1b1220,
  ground: 0x2b2030,
  floorLight: 0x6b5a46,
  floorDark: 0x5e4f3d,
  borderBrick: "#5b4a5f",
  borderBrickLine: "#3b2f3f",
  pillarBrick: "#a7a2ad",
  pillarBrickLine: "#7d7884",
  crate: "#c89a5a",
  crateEdge: "#8f6a35",
  crateTape: "#e2c48a",
} as const;

/**
 * Warna slot 8 pemain, urutannya sama dengan urutan titik muncul. Dipakai cincin dan label
 * penanda di arena (playerMarker.ts), HUD, dan layar hasil. Bukan warna baju: baju dipilih
 * sendiri (character/look.ts).
 */
export const PLAYER_COLORS: readonly number[] = [
  0xe74c3c, // merah
  0x3498db, // biru
  0x2ecc71, // hijau
  0xf1c40f, // kuning
  0x9b59b6, // ungu
  0xe67e22, // oranye
  0x1abc9c, // toska
  0xff7eb6, // merah muda
];

/** Warna angka Three.js (0xe74c3c) menjadi warna CSS ("#e74c3c"), untuk HUD dan layar hasil. */
export function colorToCss(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}
