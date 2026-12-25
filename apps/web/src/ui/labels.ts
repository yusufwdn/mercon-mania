/**
 * Nama pemain di HUD dan layar hasil. Pemain keyboard selalu di slot depan (id 0 dan 1),
 * jadi pemain dengan id >= jumlah manusia adalah bot.
 * Contoh dengan 1 manusia: id 0 -> "P1", id 2 -> "P3 (bot)".
 */
export function playerLabel(playerId: number, humanCount: number): string {
  const name = `P${playerId + 1}`;
  return playerId < humanCount ? name : `${name} (bot)`;
}
