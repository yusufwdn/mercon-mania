import {
  MAP_CONFIGS,
  mapConfigById,
  type BotDifficulty,
  type GameMode,
  type MapConfig,
  type MapId,
  type MatchConfig,
} from "@mercon-mania/game";

// Pengaturan ronde yang dipakai bersama oleh mode lokal (layar Atur ronde di web) dan
// room online (diatur host, disimpan dan dipakai server). Ditaruh di sini supaya pilihan
// dan cara membacanya sama persis di klien dan server.

/** Frekuensi power-up: seberapa sering kardus berisi power-up. */
export type PowerUpFrequency = "sedikit" | "normal" | "banyak";

/** Pilihan peta: satu peta tertentu, atau "acak" (peta diundi dari seed setiap ronde). */
export type MapChoice = MapId | "acak";

/** Pilihan yang tampil di layar Atur ronde dan lobby. */
export const MAP_CHOICES: readonly MapChoice[] = [...MAP_CONFIGS.map((config) => config.id), "acak"];
export const MODE_CHOICES: readonly GameMode[] = ["survival", "thr"];
export const DIFFICULTY_CHOICES: readonly BotDifficulty[] = ["easy", "normal", "hard"];
export const ROUND_SECONDS_CHOICES = [180, 240, 300] as const;
export const TOTAL_ROUNDS_CHOICES = [1, 3, 5] as const;
export const POWER_UP_CHOICES: readonly PowerUpFrequency[] = ["sedikit", "normal", "banyak"];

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
 * Peta untuk satu ronde. Pilihan "acak" diundi dari seed ronde, jadi seed yang sama
 * memberi peta yang sama.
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

/**
 * Pengaturan room online, diatur host di lobby (docs/design/game-design.md Bagian 10).
 * Bedanya dengan pengaturan lokal: tidak ada jumlah pemain keyboard, dan jumlah pemain
 * diganti `fillWithBots` (ya: slot kosong sampai 8 diisi bot, tidak: hanya manusia).
 */
export interface RoomSettings {
  map: MapChoice;
  mode: GameMode;
  roundSeconds: number;
  totalRounds: number;
  fillWithBots: boolean;
  botDifficulty: BotDifficulty;
  powerUps: PowerUpFrequency;
  pocong: boolean;
  spectatorThrows: boolean;
  arenaHazards: boolean;
}

export const DEFAULT_ROOM_SETTINGS: Readonly<RoomSettings> = {
  map: "acak",
  mode: "survival",
  roundSeconds: 180,
  totalRounds: 3,
  fillWithBots: true,
  botDifficulty: "normal",
  powerUps: "normal",
  pocong: true,
  spectatorThrows: true,
  arenaHazards: true,
};

/**
 * Membaca pengaturan room dari data apa pun (isi pesan dari jaringan). Isian yang hilang
 * atau tidak valid diganti nilai bawaan, sama seperti pengaturan lokal yang dibaca dari
 * localStorage. Output: pengaturan yang pasti valid.
 */
export function parseRoomSettings(raw: unknown): RoomSettings {
  const data = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const fallback = DEFAULT_ROOM_SETTINGS;
  return {
    map: pickFrom(data["map"], MAP_CHOICES, fallback.map),
    mode: pickFrom(data["mode"], MODE_CHOICES, fallback.mode),
    roundSeconds: pickFrom(data["roundSeconds"], ROUND_SECONDS_CHOICES, fallback.roundSeconds),
    totalRounds: pickFrom(data["totalRounds"], TOTAL_ROUNDS_CHOICES, fallback.totalRounds),
    fillWithBots: readBoolean(data["fillWithBots"], fallback.fillWithBots),
    botDifficulty: pickFrom(data["botDifficulty"], DIFFICULTY_CHOICES, fallback.botDifficulty),
    powerUps: pickFrom(data["powerUps"], POWER_UP_CHOICES, fallback.powerUps),
    pocong: readBoolean(data["pocong"], fallback.pocong),
    spectatorThrows: readBoolean(data["spectatorThrows"], fallback.spectatorThrows),
    arenaHazards: readBoolean(data["arenaHazards"], fallback.arenaHazards),
  };
}

/**
 * Konfigurasi createMatch() untuk satu ronde room online. Dipanggil server setiap ronde
 * dimulai. `playerCount` dihitung server: 8 kalau slot kosong diisi bot, selain itu
 * jumlah anggota room.
 */
export function matchConfigForRoom(settings: RoomSettings, seed: number, playerCount: number): MatchConfig {
  return {
    map: mapForRound(settings.map, seed),
    playerCount,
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

/** Nilai `value` kalau ada di daftar pilihan, selain itu `fallback`. */
export function pickFrom<T>(value: unknown, choices: readonly T[], fallback: T): T {
  return choices.includes(value as T) ? (value as T) : fallback;
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}
