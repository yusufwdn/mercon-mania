// Jumlah pemain diambil dari URL (?players=4), supaya mudah dicoba tanpa mengubah kode.
// Sampai bot ada (langkah 6), bawaannya 2: pemain yang diam tidak pernah gosong sendiri,
// jadi dengan 8 pemain ronde hampir selalu berakhir karena waktu habis.

const PLAYERS_PARAM = "players";
const DEFAULT_PLAYER_COUNT = 2;
const MAX_PLAYER_COUNT = 8;

/**
 * Membaca jumlah pemain dari URL. Kalau tidak ada atau tidak valid (bukan bilangan bulat
 * 1 sampai 8), memakai DEFAULT_PLAYER_COUNT.
 */
export function readPlayerCountFromUrl(): number {
  const raw = new URLSearchParams(window.location.search).get(PLAYERS_PARAM);
  if (raw === null) {
    return DEFAULT_PLAYER_COUNT;
  }
  const count = Number(raw);
  if (!Number.isInteger(count) || count < 1 || count > MAX_PLAYER_COUNT) {
    console.warn(`Ignoring invalid player count in URL: "${raw}"`);
    return DEFAULT_PLAYER_COUNT;
  }
  return count;
}
