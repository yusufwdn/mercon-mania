// Ukuran dan posisi dasar karakter, dalam satuan model sebelum diperbesar
// CHARACTER_SCALE. Dipakai bersama oleh semua bagian (kepala, rambut, pakaian), supaya
// rambut dan penutup kepala selalu pas di kepala walau ukurannya diubah.
//
// Susunan dari bawah: bawahan (0 sampai 0,3) -> badan (0,13 sampai 0,71) -> kepala
// (pusat 0,7, puncak 0,89).

export const HEAD_Y = 0.7;
export const HEAD_RADIUS = 0.19;

export const BODY_Y = 0.42;
export const BODY_RADIUS = 0.2;
export const BODY_LENGTH = 0.18;

/** Tinggi mata, sedikit di atas pusat kepala, di sisi depan (+z, menghadap kamera). */
export const EYE_Y = 0.72;
export const EYE_SPREAD = 0.07;
export const EYE_FORWARD = 0.17;
