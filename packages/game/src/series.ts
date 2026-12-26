import type { RoundResult } from "./state";

// Skor beberapa ronde (keputusan v0.3 5B): siapa yang lebih dulu menang lebih dari
// setengah jumlah ronde jadi juara. Kalau semua ronde sudah dimainkan tapi skor teratas
// masih seri, dimainkan ronde penentuan sampai ada satu pemimpin.
//
// Contoh 3 ronde (perlu 2 kemenangan):
//   P1 menang, P2 menang, seri    -> 1-1 setelah 3 ronde -> ronde penentuan
//   P1 menang, seri, seri         -> P1 satu-satunya pemimpin setelah 3 ronde -> juara
//   P1 menang, P1 menang          -> P1 sudah 2 -> juara, ronde ketiga tidak dimainkan
//
// Modul ini murni: tidak tahu soal tampilan. Mode online nanti memakai aturan yang sama.

/**
 * Skor satu rangkaian ronde.
 * - totalRounds: jumlah ronde yang dipilih di pengaturan (1, 3, atau 5).
 * - wins: jumlah kemenangan per pemain, wins[i] untuk pemain id i.
 * - roundsPlayed: ronde yang sudah selesai, termasuk ronde seri.
 */
export interface SeriesState {
  totalRounds: number;
  wins: number[];
  roundsPlayed: number;
}

/**
 * Membuat skor kosong. Dipanggil web saat pemain menekan Main.
 * Melempar Error kalau jumlah ronde atau pemain tidak valid.
 */
export function createSeries(totalRounds: number, playerCount: number): SeriesState {
  if (!Number.isInteger(totalRounds) || totalRounds < 1) {
    throw new Error(`totalRounds must be a positive integer, got ${totalRounds}`);
  }
  if (!Number.isInteger(playerCount) || playerCount < 1) {
    throw new Error(`playerCount must be a positive integer, got ${playerCount}`);
  }
  return { totalRounds, wins: new Array<number>(playerCount).fill(0), roundsPlayed: 0 };
}

/** Kemenangan yang dibutuhkan untuk juara: lebih dari setengah. 1 -> 1, 3 -> 2, 5 -> 3. */
export function winsNeeded(totalRounds: number): number {
  return Math.floor(totalRounds / 2) + 1;
}

/**
 * Pemain yang mendapat poin dari hasil ronde, atau null kalau seri.
 * Waktu habis dengan tepat satu pemain hidup dihitung sebagai kemenangan pemain itu;
 * waktu habis dengan beberapa pemain hidup, atau semua gosong, dihitung seri.
 * Mode THR: satu-satunya pemilik amplop terbanyak menang; kalau terbanyaknya dimiliki
 * lebih dari satu pemain, seri.
 */
export function roundWinner(result: RoundResult): number | null {
  switch (result.reason) {
    case "lastStanding":
      return result.winnerId;
    case "timeUp":
      return result.survivorIds.length === 1 ? (result.survivorIds[0] ?? null) : null;
    case "allBurned":
      return null;
    case "mostEnvelopes":
      return result.leaderIds.length === 1 ? (result.leaderIds[0] ?? null) : null;
  }
}

/** Skor baru setelah satu ronde selesai. Skor lama tidak diubah. Dipanggil web saat event roundEnded. */
export function recordRound(series: SeriesState, result: RoundResult): SeriesState {
  const winner = roundWinner(result);
  const wins = series.wins.map((count, playerId) => (playerId === winner ? count + 1 : count));
  return { ...series, wins, roundsPlayed: series.roundsPlayed + 1 };
}

/**
 * Juara rangkaian ronde, atau null kalau masih perlu ronde lagi.
 * Juara = pemain yang sudah mencapai winsNeeded, atau, setelah semua ronde dimainkan,
 * satu-satunya pemain dengan kemenangan terbanyak.
 */
export function seriesChampion(series: SeriesState): number | null {
  const best = Math.max(...series.wins);
  const leaders = series.wins.flatMap((count, playerId) => (count === best ? [playerId] : []));
  const onlyLeader = leaders.length === 1 ? (leaders[0] ?? null) : null;
  if (best >= winsNeeded(series.totalRounds)) {
    return onlyLeader;
  }
  if (series.roundsPlayed >= series.totalRounds && best > 0) {
    return onlyLeader;
  }
  return null;
}

/** true kalau ronde berikutnya adalah ronde penentuan (melewati jumlah ronde yang dipilih). */
export function isDecidingRound(series: SeriesState): boolean {
  return series.roundsPlayed >= series.totalRounds;
}
