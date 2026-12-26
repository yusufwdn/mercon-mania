import { isDecidingRound, type SeriesState } from "@mercon-mania/game";

/**
 * Nama pemain di HUD dan layar hasil. Pemain keyboard selalu di slot depan (id 0 dan 1),
 * jadi pemain dengan id >= jumlah manusia adalah bot.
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
