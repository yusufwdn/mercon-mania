import { mapConfigById, type BotDifficulty, type GameMode, type MatchConfig } from "@mercon-mania/game";
import {
  DIFFICULTY_CHOICES,
  MAP_CHOICES,
  mapForRound,
  MODE_CHOICES,
  pickFrom,
  POWER_UP_CHANCES,
  POWER_UP_CHOICES,
  ROUND_SECONDS_CHOICES,
  TOTAL_ROUNDS_CHOICES,
  type MapChoice,
  type PowerUpFrequency,
  type RoomSettings,
} from "@mercon-mania/protocol";

// Pengaturan ronde lokal (docs/design/game-design.md Bagian 10): diatur di layar Atur
// ronde, disimpan di browser (settingsStorage.ts), dan bisa ditimpa lewat URL untuk dev
// (urlOverrides.ts). Pilihan yang juga dipakai room online (daftar peta, durasi, peluang
// power-up, dan lain-lain) ada di @mercon-mania/protocol supaya klien dan server sama;
// diekspor ulang di sini supaya layar lokal cukup mengimpor dari satu tempat.

export {
  DIFFICULTY_CHOICES,
  MAP_CHOICES,
  mapForRound,
  MODE_CHOICES,
  POWER_UP_CHANCES,
  POWER_UP_CHOICES,
  ROUND_SECONDS_CHOICES,
  TOTAL_ROUNDS_CHOICES,
  type MapChoice,
  type PowerUpFrequency,
};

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

/** Pilihan khusus mode lokal yang tampil di layar Atur ronde. URL boleh memakai nilai di luar daftar ini. */
export const HUMAN_COUNT_CHOICES = [1, 2] as const;
export const PLAYER_COUNT_CHOICES = [2, 3, 4, 5, 6, 7, 8] as const;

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
  return [
    describeMapAndMode(settings.map, settings.mode),
    `${settings.humanCount} pemain${opponents}`,
    `${settings.totalRounds} ronde x ${formatDuration(settings.roundSeconds)}`,
    describeTwists(settings),
  ].join("  |  ");
}

/**
 * Ringkasan pengaturan room online untuk lobby, misalnya
 * "peta acak  |  slot kosong diisi bot normal  |  3 ronde x 3 menit  |  pocong + ...".
 */
export function describeRoomSettings(settings: RoomSettings): string {
  const bots = settings.fillWithBots
    ? `slot kosong diisi bot ${DIFFICULTY_LABELS[settings.botDifficulty]}`
    : "tanpa bot";
  return [
    describeMapAndMode(settings.map, settings.mode),
    bots,
    `${settings.totalRounds} ronde x ${formatDuration(settings.roundSeconds)}`,
    describeTwists(settings),
  ].join("  |  ");
}

/** "Gang Kampung", "peta acak", atau "THR di Lapangan" kalau mode THR. */
function describeMapAndMode(map: MapChoice, mode: GameMode): string {
  const mapName = map === "acak" ? "peta acak" : mapConfigById(map).name;
  return mode === "thr" ? `THR di ${mapName}` : mapName;
}

/** Twist yang menyala, digabung dengan " + ". Pocong tidak disebut di mode THR karena tidak dipakai. */
function describeTwists(settings: {
  mode: GameMode;
  pocong: boolean;
  spectatorThrows: boolean;
  arenaHazards: boolean;
}): string {
  const twists = [
    settings.pocong && settings.mode !== "thr" ? "pocong" : "",
    settings.spectatorThrows ? "lemparan penonton" : "",
    settings.arenaHazards ? "bahaya arena" : "",
  ]
    .filter((name) => name !== "")
    .join(" + ");
  return twists === "" ? "tanpa twist" : twists;
}

/** Durasi untuk ditampilkan: 180 -> "3 menit", 70 -> "1:10". */
export function formatDuration(seconds: number): string {
  if (seconds % 60 === 0) {
    return `${seconds / 60} menit`;
  }
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
