// Mode kamera arena: "miring" (sudut 65 derajat, bawaan sejak v0.1) atau "atas" (tepat
// dari atas, 90 derajat). Diganti dengan tombol V selama ronde, dan pilihannya disimpan
// di localStorage. Bagian ini murni angka supaya bisa dites tanpa Three.js; GameView yang
// memakainya untuk menempatkan kamera.
//
// Kamera hanya miring maju-mundur (berputar di sumbu x), tidak pernah berputar ke kiri
// atau kanan. Karena itu W tetap berarti "ke atas layar" di kedua mode, termasuk saat dua
// pemain berbagi satu layar.

/** Mode kamera yang bisa dipilih pemain. */
export type CameraMode = "tilted" | "top";

/** Sudut kamera dari lantai untuk setiap mode, dalam derajat. 90 = tepat dari atas. */
export const CAMERA_ANGLE_DEG: Readonly<Record<CameraMode, number>> = {
  tilted: 65,
  top: 90,
};

/** Lama perpindahan halus dari satu mode ke mode lain. */
export const CAMERA_SWITCH_MS = 400;

const CAMERA_STORAGE_KEY = "mercon-mania:camera";

/** Mode berikutnya saat tombol V ditekan: miring -> atas -> miring. */
export function nextCameraMode(mode: CameraMode): CameraMode {
  return mode === "tilted" ? "top" : "tilted";
}

/**
 * Nilai campuran tujuan untuk satu mode: 0 = miring penuh, 1 = atas penuh. GameView
 * menyimpan nilai campuran sekarang dan menggesernya ke tujuan ini setiap frame.
 */
export function cameraBlendTarget(mode: CameraMode): number {
  return mode === "top" ? 1 : 0;
}

/**
 * Menggeser nilai campuran menuju tujuan dengan kecepatan tetap, sehingga perpindahan
 * penuh (0 -> 1) memakan CAMERA_SWITCH_MS. Dipanggil GameView.draw() setiap frame.
 * Input: campuran sekarang, tujuan (0 atau 1), dan waktu sejak frame sebelumnya.
 * Contoh: campuran 0, tujuan 1, lewat 100 ms -> 0,25.
 */
export function advanceCameraBlend(blend: number, target: number, elapsedMs: number): number {
  const step = Math.max(0, elapsedMs) / CAMERA_SWITCH_MS;
  if (blend < target) {
    return Math.min(target, blend + step);
  }
  return Math.max(target, blend - step);
}

/**
 * Sudut kamera untuk satu nilai campuran. Campuran diperhalus dulu (smoothstep: pelan di
 * awal dan di akhir) supaya kamera tidak berhenti mendadak.
 * Contoh: campuran 0 -> 65, campuran 0,5 -> 77,5, campuran 1 -> 90.
 */
export function cameraAngleDeg(blend: number): number {
  const t = Math.min(1, Math.max(0, blend));
  const eased = t * t * (3 - 2 * t);
  return CAMERA_ANGLE_DEG.tilted + (CAMERA_ANGLE_DEG.top - CAMERA_ANGLE_DEG.tilted) * eased;
}

/**
 * Mode kamera tersimpan, atau "tilted" kalau belum pernah dipilih, isinya tidak dikenal,
 * atau localStorage diblokir browser. Dipanggil main.ts sekali saat halaman dibuka.
 */
export function loadCameraMode(): CameraMode {
  try {
    return window.localStorage.getItem(CAMERA_STORAGE_KEY) === "top" ? "top" : "tilted";
  } catch {
    return "tilted";
  }
}

/** Menyimpan mode kamera. Gagal simpan hanya dicatat di console. */
export function saveCameraMode(mode: CameraMode): void {
  try {
    window.localStorage.setItem(CAMERA_STORAGE_KEY, mode);
  } catch (error: unknown) {
    console.warn("Camera mode could not be saved", error);
  }
}
