/** Tingkat kesulitan bot. Di tampilan: mudah, normal, susah. */
export type BotDifficulty = "easy" | "normal" | "hard";

export const BOT_DIFFICULTIES: readonly BotDifficulty[] = ["easy", "normal", "hard"];

/**
 * Angka-angka yang membedakan tingkat kesulitan. Logic bot sama untuk semua level; hanya
 * angka ini yang berbeda, jadi menyetel bot saat playtest cukup mengubah tabel di bawah.
 *
 * - thinkIntervalTicks: bot memikirkan ulang rencananya setiap sekian tick. Makin besar,
 *   makin lambat bereaksi (misalnya terlambat sadar ada mercon baru di dekatnya).
 * - hesitateChance: peluang bot melewatkan satu kesempatan berpikir (ragu-ragu).
 * - attackChance: peluang bot menaruh mercon saat musuh berada di jalur ledakannya.
 * - powerUpSearchSteps: seberapa jauh (dalam langkah) bot mau berjalan demi power-up.
 * - understandsChains: sadar ledakan berantai atau tidak (lihat computeDangerMap).
 * - safetyMarginTicks: cadangan waktu saat menilai apakah sempat melewati petak yang
 *   akan terbakar. 0 berarti nekat, dan kadang tersambar.
 * - lookahead: memeriksa apakah musuh masih punya jalan kabur sebelum menyerang, dan
 *   menghindari lorong buntu saat ada musuh di dekatnya.
 */
export interface BotSettings {
  thinkIntervalTicks: number;
  hesitateChance: number;
  attackChance: number;
  powerUpSearchSteps: number;
  understandsChains: boolean;
  safetyMarginTicks: number;
  lookahead: boolean;
}

export const BOT_SETTINGS: Record<BotDifficulty, BotSettings> = {
  easy: {
    thinkIntervalTicks: 24,
    hesitateChance: 0.25,
    attackChance: 0.2,
    powerUpSearchSteps: 4,
    understandsChains: false,
    safetyMarginTicks: 0,
    lookahead: false,
  },
  normal: {
    thinkIntervalTicks: 12,
    hesitateChance: 0.08,
    attackChance: 0.5,
    powerUpSearchSteps: 8,
    understandsChains: true,
    safetyMarginTicks: 6,
    lookahead: false,
  },
  hard: {
    thinkIntervalTicks: 6,
    hesitateChance: 0,
    attackChance: 0.35,
    powerUpSearchSteps: 12,
    understandsChains: true,
    safetyMarginTicks: 8,
    lookahead: true,
  },
};
