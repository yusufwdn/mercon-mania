import { TICKS_PER_SECOND, type GameState, type PlayerStatus } from "@mercon-mania/game";
import type { PlayerNamer } from "./labels";

/**
 * Satu baris list pemain di samping arena (PlayerList.ts).
 * - status: dipakai untuk gaya baris (redup kalau tidak "alive").
 * - detail: teks kecil di kanan nama. Bertahan Hidup: "" (hidup), "gosong", atau
 *   "pocong". THR: hitung mundur muncul kembali ("muncul 2") selama gosong.
 * - envelopes: amplop yang dipegang, null di Bertahan Hidup (kolomnya tidak ditampilkan).
 * - wins: jumlah kemenangan di rangkaian ronde ini.
 * - isLocal: pemain di perangkat ini, ditebalkan supaya mudah dicari.
 */
export interface PlayerListRow {
  playerId: number;
  name: string;
  status: PlayerStatus;
  detail: string;
  envelopes: number | null;
  wins: number;
  isLocal: boolean;
}

/**
 * Bahan list pemain selama satu ronde: pemberi nama, id pemain di perangkat ini, skor
 * rangkaian saat ronde dimulai (wins[i] untuk pemain id i, kosong kalau tidak ada
 * rangkaian), dan keterangan tambahan per pemain (ronde online: "terputus"). Fungsi
 * nameOf dan noteOf dipanggil setiap frame, jadi perubahan di tengah ronde ikut tampil.
 */
export interface PlayerListContext {
  nameOf: PlayerNamer;
  localIds: readonly number[];
  wins: readonly number[];
  noteOf?: (playerId: number) => string;
}

/**
 * Menyusun baris list pemain dari state. Dipanggil Hud.update() setiap frame.
 *
 * Urutan baris:
 * - Bertahan Hidup: tetap urut id. Status pemain berubah terus, dan baris yang
 *   berpindah-pindah tempat malah susah diikuti. Yang gosong cukup diredupkan.
 * - THR: urut amplop terbanyak, karena peringkat itulah yang menentukan pemenang. Kalau
 *   seri, id kecil di atas (sort di JavaScript stabil, jadi urutan id dipertahankan).
 *
 * Contoh THR: P1 3 amplop, P2 7, P3 3 -> P2, P1, P3.
 */
export function buildPlayerListRows(state: GameState, context: PlayerListContext): PlayerListRow[] {
  const isThr = state.mode === "thr";
  const rows = state.players.map((player): PlayerListRow => ({
    playerId: player.id,
    name: context.nameOf(player.id),
    status: player.status,
    detail: joinDetails(describeStatus(player.status, player.riseTicks, isThr), context.noteOf?.(player.id) ?? ""),
    envelopes: isThr ? player.envelopes : null,
    wins: context.wins[player.id] ?? 0,
    isLocal: context.localIds.includes(player.id),
  }));
  if (isThr) {
    rows.sort((a, b) => (b.envelopes ?? 0) - (a.envelopes ?? 0));
  }
  return rows;
}

/** Menggabungkan status dan keterangan, misalnya "gosong" + "terputus" -> "gosong, terputus". */
function joinDetails(status: string, note: string): string {
  return [status, note].filter((text) => text !== "").join(", ");
}

/**
 * Teks status satu pemain. Di THR pemain gosong selalu muncul kembali, jadi yang berguna
 * adalah hitung mundurnya: riseTicks 100 -> 1,67 detik -> dibulatkan ke atas -> "muncul 2".
 */
function describeStatus(status: PlayerStatus, riseTicks: number, isThr: boolean): string {
  if (status === "alive") {
    return "";
  }
  if (status === "pocong") {
    return "pocong";
  }
  if (isThr) {
    return `muncul ${Math.ceil(riseTicks / TICKS_PER_SECOND)}`;
  }
  return "gosong";
}
