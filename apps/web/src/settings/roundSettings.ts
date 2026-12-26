import {
  MAP_CONFIGS,
  mapConfigById,
  type BotDifficulty,
  type GameMode,
  type MapConfig,
  type MapId,
  type MatchConfig,
} from "@mercon-mania/game";

// Pengaturan ronde lokal (docs/design/game-design.md Bagian 10): diatur di layar Atur
// ronde, disimpan di browser (settingsStorage.ts), dan bisa ditimpa lewat URL untuk dev
// (urlOverrides.ts). Mode online (v0.5) memakai isi yang sama sebagai pengaturan lobby.

/** Frekuensi power-up: seberapa sering kardus berisi power-up. */
export type PowerUpFrequency = "sedikit" | "normal" | "banyak";

/** Pilihan peta: satu peta tertentu, atau "acak" (peta diundi dari seed setiap ronde). */
export type MapChoice = MapId | "acak";

/**
 * Semua pengaturan ronde lokal.
 * - map: peta yang dimainkan, atau "acak" setiap ronde.
 * - mode: Bertahan Hidup atau THR.
 * - humanCount: pemain keyboard, 1 atau 2. Selalu di slot depan (P1, P2).
 * - playerCount: jumlah pemain total; slot setelah pemain keyboard diisi bot.
 * - botDifficulty: level semua bot.
 * - roundSeconds: durasi satu ronde.
 * - totalRounds: jumlah ronde dalam satu rangkaian (skor best-of, series.ts di game).
 * - powerUps: frekuensi power-up.
 * - pocong, spectatorThrows: twist yang menyala. Pocong tidak dipakai di mode THR walau
 *   menyala di sini (keputusan v0.4 6A); pilihannya tetap disimpan untuk Bertahan Hidup.
 * - arenaHazards: bahaya arena milik peta (motor, mati lampu, air pasang).
 */
export interface RoundSettings {
  map: MapChoice;
  mode: GameMode;
  humanCount: number;
  playerCount: number;
  botDifficulty: BotDifficulty;
  roundSeconds: number;
  totalRounds: number;
  powerUps: PowerUpFrequency;
  pocong: boolean;
  spectatorThrows: boolean;
  arenaHazards: boolean;
}

export const DEFAULT_SETTINGS: Readonly<RoundSettings> = {
  map: "acak",
  mode: "survival",
  humanCount: 1,
  playerCount: 8,
  botDifficulty: "normal",
  roundSeconds: 180,
  totalRounds: 3,
  powerUps: "normal",
  pocong: true,
  spectatorThrows: true,
  arenaHazards: true,
};

/** Pilihan yang tampil di layar Atur ronde. URL boleh memakai nilai di luar daftar ini. */
export const MAP_CHOICES: readonly MapChoice[] = [...MAP_CONFIGS.map((config) => config.id), "acak"];
export const MODE_CHOICES: readonly GameMode[] = ["survival", "thr"];
export const HUMAN_COUNT_CHOICES = [1, 2] as const;
export const PLAYER_COUNT_CHOICES = [2, 3, 4, 5, 6, 7, 8] as const;
export const DIFFICULTY_CHOICES: readonly BotDifficulty[] = ["easy", "normal", "hard"];
export const ROUND_SECONDS_CHOICES = [180, 240, 300] as const;
export const TOTAL_ROUNDS_CHOICES = [1, 3, 5] as const;
export const POWER_UP_CHOICES: readonly PowerUpFrequency[] = ["sedikit", "normal", "banyak"];

/** Batas yang diterima dari URL dan data tersimpan. */
export const MAX_PLAYERS = 8;
export const MAX_HUMANS = 2;

/** Nama level untuk ditampilkan dan dipakai di URL (bahasa Indonesia). */
export const DIFFICULTY_LABELS: Readonly<Record<BotDifficulty, string>> = {
  easy: "mudah",
  normal: "normal",
  hard: "susah",
};

/** Nama mode untuk ditampilkan. */
export const MODE_LABELS: Readonly<Record<GameMode, string>> = {
  survival: "Bertahan Hidup",
  thr: "THR",
};

/**
 * Peluang kardus berisi power-up untuk setiap frekuensi. Normal = acuan GDD (30%);
 * sedikit dan banyak setengah kali lebih jarang atau lebih sering.
 */
export const POWER_UP_CHANCES: Readonly<Record<PowerUpFrequency, number>> = {
  sedikit: 0.15,
  normal: 0.3,
  banyak: 0.45,
};

/**
 * Membaca pengaturan dari data apa pun (hasil JSON.parse dari localStorage). Setiap isian
 * diperiksa sendiri: isian yang hilang atau tidak valid diganti nilai bawaan, isian lain
 * tetap dipakai. Jadi data lama yang belum punya isian baru tetap terbaca.
 * Output: pengaturan yang pasti valid, dengan humanCount tidak melebihi playerCount.
 */
export function parseSettings(raw: unknown): RoundSettings {
  const data = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const settings: RoundSettings = {
    map: pickFrom(data.map, MAP_CHOICES, DEFAULT_SETTINGS.map),
    mode: pickFrom(data.mode, MODE_CHOICES, DEFAULT_SETTINGS.mode),
    humanCount: pickFrom(data.humanCount, HUMAN_COUNT_CHOICES, DEFAULT_SETTINGS.humanCount),
    playerCount: pickFrom(data.playerCount, PLAYER_COUNT_CHOICES, DEFAULT_SETTINGS.playerCount),
    botDifficulty: pickFrom(data.botDifficulty, DIFFICULTY_CHOICES, DEFAULT_SETTINGS.botDifficulty),
    roundSeconds: pickFrom(data.roundSeconds, ROUND_SECONDS_CHOICES, DEFAULT_SETTINGS.roundSeconds),
    totalRounds: pickFrom(data.totalRounds, TOTAL_ROUNDS_CHOICES, DEFAULT_SETTINGS.totalRounds),
    powerUps: pickFrom(data.powerUps, POWER_UP_CHOICES, DEFAULT_SETTINGS.powerUps),
    pocong: typeof data.pocong === "boolean" ? data.pocong : DEFAULT_SETTINGS.pocong,
    spectatorThrows:
      typeof data.spectatorThrows === "boolean" ? data.spectatorThrows : DEFAULT_SETTINGS.spectatorThrows,
    arenaHazards: typeof data.arenaHazards === "boolean" ? data.arenaHazards : DEFAULT_SETTINGS.arenaHazards,
  };
  return withValidHumanCount(settings);
}

/**
 * Memotong jumlah pemain keyboard supaya tidak melebihi jumlah pemain total.
 * Contoh: 2 pemain keyboard, total 1 -> 1 pemain keyboard.
 */
export function withValidHumanCount(settings: RoundSettings): RoundSettings {
  return { ...settings, humanCount: Math.min(settings.humanCount, settings.playerCount) };
}

/**
 * Peta untuk satu ronde. Pilihan "acak" diundi dari seed ronde, jadi membuka ulang
 * ?seed= yang sama memberi peta yang sama.
 * Contoh dengan 3 peta: seed 7 -> 7 % 3 = 1 -> peta kedua (Lapangan).
 */
export function mapForRound(choice: MapChoice, seed: number): MapConfig {
  if (choice !== "acak") {
    return mapConfigById(choice);
  }
  const config = MAP_CONFIGS[Math.abs(Math.trunc(seed)) % MAP_CONFIGS.length];
  if (config === undefined) {
    throw new Error("No maps are available");
  }
  return config;
}

/** Nama pilihan peta untuk ditampilkan: nama peta, atau "Acak". */
export function mapChoiceLabel(choice: MapChoice): string {
  return choice === "acak" ? "Acak tiap ronde" : mapConfigById(choice).name;
}

/**
 * Konfigurasi ronde untuk createMatch() dari pengaturan dan seed ronde. Dipanggil main.ts
 * setiap ronde dibuat, termasuk ronde bot di belakang menu.
 */
export function matchConfigFor(settings: RoundSettings, seed: number): MatchConfig {
  return {
    map: mapForRound(settings.map, seed),
    playerCount: settings.playerCount,
    roundSeconds: settings.roundSeconds,
    rules: {
      pocong: settings.pocong,
      spectatorThrows: settings.spectatorThrows,
      arenaHazards: settings.arenaHazards,
    },
    powerUpDropChance: POWER_UP_CHANCES[settings.powerUps],
    mode: settings.mode,
  };
}

/**
 * Ringkasan untuk layar judul, misalnya "1 pemain lawan 7 bot normal  |  3 ronde x 3 menit".
 * Mode THR ditulis di depan nama peta, dan pocong tidak disebut karena tidak dipakai.
 */
export function describeSettings(settings: RoundSettings): string {
  const botCount = settings.playerCount - settings.humanCount;
  const opponents = botCount > 0 ? ` lawan ${botCount} bot ${DIFFICULTY_LABELS[settings.botDifficulty]}` : "";
  const twists = [
    settings.pocong && settings.mode !== "thr" ? "pocong" : "",
    settings.spectatorThrows ? "lemparan penonton" : "",
    settings.arenaHazards ? "bahaya arena" : "",
  ]
    .filter((name) => name !== "")
    .join(" + ");
  const mapName = settings.map === "acak" ? "peta acak" : mapConfigById(settings.map).name;
  const map = settings.mode === "thr" ? `THR di ${mapName}` : mapName;
  return [
    map,
    `${settings.humanCount} pemain${opponents}`,
    `${settings.totalRounds} ronde x ${formatDuration(settings.roundSeconds)}`,
    twists === "" ? "tanpa twist" : twists,
  ].join("  |  ");
}

/** Durasi untuk ditampilkan: 180 -> "3 menit", 70 -> "1:10". */
export function formatDuration(seconds: number): string {
  if (seconds % 60 === 0) {
    return `${seconds / 60} menit`;
  }
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Nilai `value` kalau ada di daftar pilihan, selain itu `fallback`. */
function pickFrom<T>(value: unknown, choices: readonly T[], fallback: T): T {
  return choices.includes(value as T) ? (value as T) : fallback;
}
