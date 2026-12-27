// Layar penuh untuk HP (keputusan v0.6 4A). Di Android, halaman web boleh masuk layar penuh
// dan mengunci orientasi landscape, asalkan dipicu langsung dari ketukan pemain. Safari di
// iPhone tidak menyediakan requestFullscreen untuk halaman biasa, jadi tombolnya
// disembunyikan di sana dan game tetap jalan dengan bar browser.

/** true kalau browser ini bisa membuat halaman jadi layar penuh. */
export function canGoFullscreen(): boolean {
  return typeof document.documentElement.requestFullscreen === "function" && document.fullscreenEnabled;
}

/** true kalau halaman sedang layar penuh. */
export function isFullscreen(): boolean {
  return document.fullscreenElement !== null;
}

/**
 * Masuk layar penuh, lalu mencoba mengunci layar ke landscape.
 *
 * Dipanggil dari: listener klik tombol Layar penuh di layar judul. Harus dipanggil langsung
 * di dalam listener (bukan di frame berikutnya), karena browser hanya mengizinkan layar
 * penuh sebagai jawaban atas ketukan pemain.
 *
 * Kegagalan tidak dilempar: kalau browser menolak, game tetap bisa dimainkan tanpa layar
 * penuh, jadi cukup dicatat di console.
 */
export async function enterFullscreen(): Promise<void> {
  try {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
  } catch (error: unknown) {
    console.warn("Fullscreen request was refused", error);
    return;
  }
  await lockLandscape();
}

/**
 * Mengunci orientasi ke landscape. screen.orientation.lock belum ada di tipe DOM bawaan
 * TypeScript dan tidak ada di semua browser, jadi diperiksa dulu sebelum dipanggil.
 */
async function lockLandscape(): Promise<void> {
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (orientation: "landscape") => Promise<void>;
  };
  if (typeof orientation.lock !== "function") {
    return;
  }
  try {
    await orientation.lock("landscape");
  } catch (error: unknown) {
    console.warn("Screen orientation lock was refused", error);
  }
}
