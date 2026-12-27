import type { Direction } from "@mercon-mania/game";

// Logika joystick layar sentuh tanpa DOM, supaya bisa dites. TouchInput.ts memberi
// geseran jempol dari titik sentuh awal (dalam piksel CSS), fungsi di sini mengubahnya
// menjadi salah satu dari empat arah game.
//
// Sumbu layar sama dengan sumbu peta di kedua mode kamera: geser ke atas layar = "up"
// (ke arah -y peta), geser ke kanan = "right". Piksel layar bertambah ke bawah, jadi
// dy positif berarti "down".

/** Jari-jari lingkaran joystick dalam piksel CSS. Tombol kecil tidak bisa keluar dari sini. */
export const JOYSTICK_RADIUS_PX = 56;

/**
 * Geseran minimal sebelum joystick dianggap menunjuk arah: 30% jari-jari, sekitar 17 px.
 * Jempol yang baru menempel selalu bergeser sedikit; tanpa zona mati, karakter langsung
 * jalan ke arah acak.
 */
export const DEAD_ZONE_PX = JOYSTICK_RADIUS_PX * 0.3;

/**
 * Seberapa jauh sumbu lain harus lebih besar sebelum arah berpindah. 1,25 berarti arah
 * baru dipakai setelah sudut jempol lewat sekitar 51 derajat, bukan tepat di 45 derajat.
 * Tanpa jarak ini, jempol yang diam di dekat diagonal membuat arah berkedip
 * kanan-atas-kanan-atas setiap frame.
 */
export const AXIS_SWITCH_RATIO = 1.25;

/**
 * Arah joystick dari geseran jempol.
 *
 * Dipanggil dari: TouchInput setiap kali jempol joystick bergerak.
 * Input: geseran (dx, dy) dari titik sentuh awal dalam piksel CSS, dan arah sebelumnya
 * (null kalau sebelumnya diam atau baru menyentuh).
 * Output: arah baru, atau null kalau jempol masih di zona mati.
 *
 * Contoh dengan arah sebelumnya "right":
 * - (40, 30): |dy| 30 < 40 x 1,25 -> tetap "right"
 * - (40, 55): |dy| 55 > 40 x 1,25 = 50 -> pindah ke "down"
 * Tanpa arah sebelumnya, sumbu yang lebih besar langsung menang: (40, 45) -> "down".
 */
export function joystickDirection(dx: number, dy: number, previous: Direction | null): Direction | null {
  if (Math.hypot(dx, dy) < DEAD_ZONE_PX) {
    return null;
  }
  const horizontal: Direction = dx > 0 ? "right" : "left";
  const vertical: Direction = dy > 0 ? "down" : "up";
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);

  if (previous === horizontal) {
    return absY > absX * AXIS_SWITCH_RATIO ? vertical : horizontal;
  }
  if (previous === vertical) {
    return absX > absY * AXIS_SWITCH_RATIO ? horizontal : vertical;
  }
  return absX >= absY ? horizontal : vertical;
}

/**
 * Posisi tombol kecil joystick relatif terhadap pusat lingkaran, dibatasi jari-jari.
 * Dipakai TouchInput untuk menggambar tombol kecil; arah tetap dihitung dari geseran asli.
 * Contoh: geseran (112, 0) dengan jari-jari 56 -> (56, 0).
 */
export function clampToRadius(dx: number, dy: number, radius = JOYSTICK_RADIUS_PX): { x: number; y: number } {
  const distance = Math.hypot(dx, dy);
  if (distance <= radius) {
    return { x: dx, y: dy };
  }
  const scale = radius / distance;
  return { x: dx * scale, y: dy * scale };
}
