import type { PlayerState, RoundRules } from "./state";
import { TICKS_PER_SECOND, tilesPerSecondToUnitsPerTick } from "./units";

// Aturan twist pocong (docs/design/game-design.md Bagian 7): pemain yang gosong bangkit
// sebagai pocong. Angka di sini angka awal untuk playtest.

/** Jeda dari gosong sampai bangkit: 2 detik, sedikit lebih lama dari animasi gosong. */
export const POCONG_RISE_TICKS = 2 * TICKS_PER_SECOND;
/** Kecepatan pocong, tetap, tidak dipengaruhi power-up yang dikumpulkan saat hidup. */
export const POCONG_SPEED_TILES_PER_SECOND = 3;
/** Jangkauan ledakan cabe rawit. */
export const CABE_RAWIT_RANGE = 1;
/** Jeda antar cabe rawit: 8 detik, dihitung sejak cabe rawit ditaruh. */
export const CABE_RAWIT_COOLDOWN_TICKS = 8 * TICKS_PER_SECOND;

/** true kalau pemain masih bertanding (belum gosong). */
export function isAlive(player: PlayerState): boolean {
  return player.status === "alive";
}

/** true kalau pemain boleh bergerak dan menaruh mercon: yang hidup dan pocong. */
export function canAct(player: PlayerState): boolean {
  return player.status === "alive" || player.status === "pocong";
}

/**
 * Mengubah pemain hidup yang kena ledakan menjadi gosong, dan memasang hitung mundur
 * bangkitnya. Dipanggil dari tick() di match.ts, langkah gosong.
 */
export function burnPlayer(player: PlayerState): PlayerState {
  return { ...player, status: "burned", riseTicks: POCONG_RISE_TICKS };
}

/** Hasil memajukan hitungan mundur satu pemain. `rose` true di tick pemain jadi pocong. */
export interface PocongTimerResult {
  player: PlayerState;
  rose: boolean;
}

/**
 * Memajukan hitungan mundur pemain yang sudah kalah, satu tick:
 * - gosong: riseTicks berkurang. Saat habis, pemain bangkit jadi pocong di tempatnya,
 *   dengan kecepatan pocong dan cabe rawit siap dipakai. Kalau twist pocong mati, tidak
 *   ada yang berubah (pemain tetap gosong sampai ronde selesai).
 * - pocong: jeda cabe rawit berkurang sampai 0.
 *
 * Dipanggil dari tick() di match.ts, paling awal, sebelum pemain bergerak.
 * Contoh: gosong di tick 100 -> riseTicks 120 -> bangkit di tick 220.
 */
export function advancePocongTimers(player: PlayerState, rules: RoundRules): PocongTimerResult {
  if (player.status === "burned" && rules.pocong) {
    const riseTicks = player.riseTicks - 1;
    if (riseTicks > 0) {
      return { player: { ...player, riseTicks }, rose: false };
    }
    const pocong: PlayerState = {
      ...player,
      status: "pocong",
      riseTicks: 0,
      cabeCooldownTicks: 0,
      speed: tilesPerSecondToUnitsPerTick(POCONG_SPEED_TILES_PER_SECOND),
    };
    return { player: pocong, rose: true };
  }
  if (player.status === "pocong" && player.cabeCooldownTicks > 0) {
    return { player: { ...player, cabeCooldownTicks: player.cabeCooldownTicks - 1 }, rose: false };
  }
  return { player, rose: false };
}
