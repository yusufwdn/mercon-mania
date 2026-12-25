// Mengelola seed peta di sisi tampilan. Seed disimpan di URL (?seed=12345) supaya peta
// yang menarik atau yang memicu bug bisa dibuka ulang persis sama, cukup dengan
// membagikan link-nya.
//
// Math.random() boleh dipakai di sini karena ini lapisan tampilan. Logic game di
// packages/game tetap hanya memakai Rng ber-seed.

const SEED_PARAM = "seed";
const MAX_SEED = 2147483647;

/**
 * Membaca seed dari URL. Mengembalikan null kalau tidak ada atau bukan bilangan bulat
 * yang valid, supaya pemanggil bisa memutuskan memakai seed acak.
 */
export function readSeedFromUrl(): number | null {
  const raw = new URLSearchParams(window.location.search).get(SEED_PARAM);
  if (raw === null) {
    return null;
  }
  const seed = Number(raw);
  if (!Number.isInteger(seed) || seed < 0 || seed > MAX_SEED) {
    console.warn(`Ignoring invalid seed in URL: "${raw}"`);
    return null;
  }
  return seed;
}

/** Membuat seed acak baru di rentang 0 sampai MAX_SEED. */
export function createRandomSeed(): number {
  return Math.floor(Math.random() * MAX_SEED);
}

/**
 * Menghapus seed dari URL. Dipanggil saat kembali ke layar judul, supaya refresh membuka
 * layar judul lagi, bukan langsung masuk arena.
 */
export function clearSeedFromUrl(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete(SEED_PARAM);
  window.history.replaceState(null, "", url);
}

/**
 * Menulis seed ke URL tanpa memuat ulang halaman, supaya refresh tetap memberi peta
 * yang sama.
 */
export function writeSeedToUrl(seed: number): void {
  const url = new URL(window.location.href);
  url.searchParams.set(SEED_PARAM, String(seed));
  window.history.replaceState(null, "", url);
}
