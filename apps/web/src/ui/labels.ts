import { isDecidingRound, type HazardKind, type SeriesState } from "@mercon-mania/game";

/**
 * Teks bahaya arena: nama untuk banner awal ronde, dan teks peringatan saat bahaya
 * datang (2 detik sebelum aktif).
 */
export const HAZARD_TEXT: Readonly<Record<HazardKind, { intro: string; warning: string; hint: string }>> = {
  motorcade: {
    intro: "Awas rombongan takbir bermotor lewat!",
    warning: "Rombongan motor datang!",
    hint: "Minggir dari lorong yang bergaris merah",
  },
  blackout: {
    intro: "Listrik di sini suka padam",
    warning: "Listrik mau padam!",
    hint: "Ingat posisi mercon sebelum gelap",
  },
  tide: {
    intro: "Air kali bisa pasang",
    warning: "Air pasang datang!",
    hint: "Di air jalan lambat dan mercon melempem",
  },
};

/** Keterangan mode THR di banner awal ronde. */
export const THR_INTRO = "Kumpulkan amplop THR sebanyak-banyaknya";

/**
 * Fungsi pemberi nama pemain untuk HUD dan layar hasil. Mode lokal memakai playerLabel
 * ("P3 (bot)"), mode online memakai nama dari lobby ("Sari").
 */
export type PlayerNamer = (playerId: number) => string;

/**
 * Nama pemain di mode lokal. Pemain keyboard selalu di slot depan (id 0 dan 1), jadi
 * pemain dengan id >= jumlah manusia adalah bot.
 * Contoh dengan 1 manusia: id 0 -> "P1", id 2 -> "P3 (bot)".
 */
export function playerLabel(playerId: number, humanCount: number): string {
  const name = `P${playerId + 1}`;
  return playerId < humanCount ? name : `${name} (bot)`;
}

/**
 * Nama ronde berikutnya (atau yang sedang dimainkan) dari skor sejauh ini.
 * Contoh 3 ronde: belum ada yang selesai -> "Ronde 1 dari 3"; 3 selesai tapi seri ->
 * "Ronde penentuan". Dipakai HUD dan layar hasil.
 */
export function roundLabel(series: SeriesState): string {
  if (isDecidingRound(series)) {
    return "Ronde penentuan";
  }
  return `Ronde ${series.roundsPlayed + 1} dari ${series.totalRounds}`;
}
