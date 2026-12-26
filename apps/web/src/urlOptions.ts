import { DEFAULT_ROUND_SECONDS, type BotDifficulty } from "@mercon-mania/game";

// Pengaturan ronde yang dibaca dari URL, supaya mudah dicoba tanpa mengubah kode:
//   ?players=8        jumlah pemain total, 1 sampai 8 (bawaan 8)
//   ?humans=2         jumlah pemain keyboard, 1 atau 2 (bawaan 1); sisanya bot
//   ?bots=susah       tingkat kesulitan bot: mudah, normal, susah (bawaan normal)
//   ?time=70          durasi ronde dalam detik, 10 sampai 600 (bawaan 180). Berguna untuk
//                     langsung mencoba menit terakhir (lemparan penonton).
// Ini hanya untuk mode lokal. Mode online (v0.5) memakai room dan lobby.

/** Pengaturan ronde lokal. */
export interface LocalOptions {
  playerCount: number;
  humanCount: number;
  botDifficulty: BotDifficulty;
  roundSeconds: number;
}

const MAX_PLAYERS = 8;
const MAX_HUMANS = 2;

/** Nama level di URL (bahasa Indonesia) -> nama di kode. */
const DIFFICULTY_NAMES: Record<string, BotDifficulty> = {
  mudah: "easy",
  normal: "normal",
  susah: "hard",
};

/** Nama level untuk ditampilkan di HUD. */
export const DIFFICULTY_LABELS: Record<BotDifficulty, string> = {
  easy: "mudah",
  normal: "normal",
  hard: "susah",
};

/**
 * Membaca semua pengaturan dari URL. Nilai yang tidak valid diabaikan dengan peringatan
 * di console dan diganti nilai bawaan. Jumlah manusia dipotong supaya tidak melebihi
 * jumlah pemain (misalnya ?players=1&humans=2 -> 1 manusia).
 */
export function readLocalOptions(): LocalOptions {
  const params = new URLSearchParams(window.location.search);
  const playerCount = readInteger(params, "players", 1, MAX_PLAYERS, MAX_PLAYERS);
  const humanCount = Math.min(readInteger(params, "humans", 1, MAX_HUMANS, 1), playerCount);
  const roundSeconds = readInteger(params, "time", 10, 600, DEFAULT_ROUND_SECONDS);
  return { playerCount, humanCount, botDifficulty: readDifficulty(params), roundSeconds };
}

/** Membaca bilangan bulat dalam rentang [min, max], atau fallback. */
function readInteger(
  params: URLSearchParams,
  name: string,
  min: number,
  max: number,
  fallback: number,
): number {
  const raw = params.get(name);
  if (raw === null) {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    console.warn(`Ignoring invalid ?${name}= in URL: "${raw}"`);
    return fallback;
  }
  return value;
}

function readDifficulty(params: URLSearchParams): BotDifficulty {
  const raw = params.get("bots");
  if (raw === null) {
    return "normal";
  }
  const difficulty = DIFFICULTY_NAMES[raw];
  if (difficulty === undefined) {
    console.warn(`Ignoring invalid ?bots= in URL: "${raw}"`);
    return "normal";
  }
  return difficulty;
}
