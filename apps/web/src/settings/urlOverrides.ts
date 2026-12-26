import type { BotDifficulty, GameMode } from "@mercon-mania/game";
import {
  DIFFICULTY_LABELS,
  MAX_HUMANS,
  MAX_PLAYERS,
  withValidHumanCount,
  type MapChoice,
  type RoundSettings,
} from "./roundSettings";

/** Nama peta pendek di URL -> pilihan peta di kode. */
const MAP_NAMES: Readonly<Record<string, MapChoice>> = {
  gang: "gangKampung",
  lapangan: "lapangan",
  kali: "pinggirKali",
  acak: "acak",
};

/** Nama mode pendek di URL -> mode di kode. */
const MODE_NAMES: Readonly<Record<string, GameMode>> = {
  bertahan: "survival",
  thr: "thr",
};

// Penimpa pengaturan dari URL, untuk dev dan uji cepat tanpa membuka layar Atur ronde:
//   ?players=8   jumlah pemain total, 1 sampai 8
//   ?humans=2    jumlah pemain keyboard, 1 atau 2
//   ?bots=susah  level bot: mudah, normal, susah
//   ?time=70     durasi ronde dalam detik, 10 sampai 600. Berguna untuk langsung
//                mencoba menit terakhir (lemparan penonton).
//   ?rounds=1    jumlah ronde, 1 sampai 9
//   ?map=kali    peta: gang, lapangan, kali, acak
//   ?hazards=0   bahaya arena: 0 mati, 1 menyala
//   ?mode=thr    mode: bertahan, thr
// Nilai dari URL tidak disimpan. Setelah layar Atur ronde ditutup, yang dipakai adalah
// pengaturan dari layar itu.

/**
 * Pengaturan setelah ditimpa isi URL. Nilai yang tidak valid diabaikan dengan peringatan
 * di console. Input `search` adalah window.location.search, misalnya "?players=4&bots=susah".
 */
export function applyUrlOverrides(settings: RoundSettings, search: string): RoundSettings {
  const params = new URLSearchParams(search);
  return withValidHumanCount({
    ...settings,
    playerCount: readInteger(params, "players", 1, MAX_PLAYERS) ?? settings.playerCount,
    humanCount: readInteger(params, "humans", 1, MAX_HUMANS) ?? settings.humanCount,
    botDifficulty: readDifficulty(params) ?? settings.botDifficulty,
    roundSeconds: readInteger(params, "time", 10, 600) ?? settings.roundSeconds,
    totalRounds: readInteger(params, "rounds", 1, 9) ?? settings.totalRounds,
    map: readName(params, "map", MAP_NAMES) ?? settings.map,
    mode: readName(params, "mode", MODE_NAMES) ?? settings.mode,
    arenaHazards: readSwitch(params, "hazards") ?? settings.arenaHazards,
  });
}

/** Bilangan bulat dalam rentang [min, max] dari URL, atau null kalau tidak ada atau tidak valid. */
function readInteger(params: URLSearchParams, name: string, min: number, max: number): number | null {
  const raw = params.get(name);
  if (raw === null) {
    return null;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    console.warn(`Ignoring invalid ?${name}= in URL: "${raw}"`);
    return null;
  }
  return value;
}

/** Saklar 0 atau 1 dari URL -> false atau true, atau null kalau tidak ada atau tidak valid. */
function readSwitch(params: URLSearchParams, name: string): boolean | null {
  const value = readInteger(params, name, 0, 1);
  return value === null ? null : value === 1;
}

/**
 * Pilihan dari nama pendeknya di URL lewat tabel `names` (misalnya ?map=kali ->
 * "pinggirKali"), atau null kalau tidak ada atau tidak dikenal.
 */
function readName<T>(params: URLSearchParams, name: string, names: Readonly<Record<string, T>>): T | null {
  const raw = params.get(name);
  if (raw === null) {
    return null;
  }
  const choice = names[raw];
  if (choice === undefined) {
    console.warn(`Ignoring invalid ?${name}= in URL: "${raw}"`);
    return null;
  }
  return choice;
}

/** Level bot dari nama Indonesianya di URL, atau null. */
function readDifficulty(params: URLSearchParams): BotDifficulty | null {
  const raw = params.get("bots");
  if (raw === null) {
    return null;
  }
  const entry = Object.entries(DIFFICULTY_LABELS).find(([, label]) => label === raw);
  if (entry === undefined) {
    console.warn(`Ignoring invalid ?bots= in URL: "${raw}"`);
    return null;
  }
  return entry[0] as BotDifficulty;
}
