// Warna placeholder untuk v0.1, sebelum aset dari Google Flow masuk (v0.2).
// Disimpan di satu tempat supaya mudah diganti tanpa mencari di banyak file.

export const COLORS = {
  background: 0x1b1220,
  hud: 0x2a1c30,
  floorLight: 0x6b5a46,
  floorDark: 0x625240,
  borderWall: 0x3b2f3f,
  borderWallTop: 0x544458,
  pillar: 0x8a8590,
  pillarTop: 0xb3aeb8,
  crate: 0xc89a5a,
  crateEdge: 0x8f6a35,
} as const;

/** Warna 8 pemain, urutannya sama dengan urutan titik muncul. */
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
