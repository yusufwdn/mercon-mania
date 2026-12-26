import { getTile, isInsideMap, tileIndex, type GameMap, type TilePos } from "./map";
import { burnPlayer } from "./pocong";
import type { Rng } from "./rng";
import type { EnvelopeState, GameEvent, PlayerState, PowerUpState, RoundResult } from "./state";
import { TICKS_PER_SECOND, tileCenterUnits, unitsToTile } from "./units";

// Aturan mode THR (docs/design/game-design.md Bagian 9, keputusan v0.4 5A dan 6A):
// - Amplop keluar dari kardus yang hancur. Kardus yang berisi power-up tidak berisi amplop.
// - Pemain yang gosong menumpahkan separuh amplopnya ke petak sekitar, lalu muncul kembali
//   di titik muncul sendiri setelah 3 detik, kebal api 2 detik.
// - Ronde selalu berjalan sampai waktu habis. Amplop terbanyak menang.
// - Pocong tidak dipakai. Lemparan penonton dan bahaya arena tetap jalan.
// Angka di sini angka awal untuk playtest.

/** Jeda dari gosong sampai muncul kembali. */
export const RESPAWN_TICKS = 3 * TICKS_PER_SECOND;
/** Lama kebal api setelah muncul kembali, supaya tidak langsung gosong lagi di titik muncul. */
export const INVULNERABLE_TICKS = 2 * TICKS_PER_SECOND;
/** Peluang kardus tanpa power-up berisi satu amplop. */
export const ENVELOPE_CHANCE = 0.5;
/** Jarak terjauh (langkah) petak tempat amplop tumpahan jatuh dari pemain yang gosong. */
export const SPILL_RADIUS = 2;

/** Arah tetangga untuk pencarian petak tumpahan, urutannya tetap supaya hasilnya pasti. */
const NEIGHBOR_STEPS: readonly TilePos[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

/**
 * Mengundi isi amplop setiap kardus, sekali di awal ronde mode THR.
 *
 * Dipanggil dari: createMatch() di match.ts, setelah isi power-up diundi.
 * Input: peta, power-up tersembunyi (kardusnya dilewati), dan Rng khusus amplop.
 * Output: satu tumpukan berisi 1 amplop untuk setiap kardus yang kebagian.
 * Kardus diperiksa urut baris demi baris, jadi seed yang sama memberi hasil yang sama.
 */
export function rollHiddenEnvelopes(
  map: GameMap,
  hiddenPowerUps: readonly PowerUpState[],
  rng: Rng,
): EnvelopeState[] {
  const powerUpTiles = new Set(hiddenPowerUps.map((powerUp) => tileIndex(map.width, powerUp.tileX, powerUp.tileY)));
  const hidden: EnvelopeState[] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (getTile(map, x, y) !== "crate" || powerUpTiles.has(tileIndex(map.width, x, y))) {
        continue;
      }
      if (rng.chance(ENVELOPE_CHANCE)) {
        hidden.push({ tileX: x, tileY: y, amount: 1 });
      }
    }
  }
  return hidden;
}

/** Hasil memunculkan amplop dari kardus yang hancur. */
export interface EnvelopeReveal {
  envelopes: EnvelopeState[];
  hiddenEnvelopes: EnvelopeState[];
  events: GameEvent[];
}

/**
 * Amplop di dalam kardus yang hancur di tick ini pindah ke lantai. Ledakan tidak
 * menghancurkan amplop (beda dengan power-up), supaya jumlah amplop di arena tidak
 * berkurang dan rebutan tetap ramai sampai akhir.
 *
 * Dipanggil dari: advanceWorld() di match.ts, bersama updatePowerUps().
 */
export function revealEnvelopes(
  envelopes: readonly EnvelopeState[],
  hiddenEnvelopes: readonly EnvelopeState[],
  destroyedCrates: readonly TilePos[],
): EnvelopeReveal {
  if (hiddenEnvelopes.length === 0 || destroyedCrates.length === 0) {
    return { envelopes: [...envelopes], hiddenEnvelopes: [...hiddenEnvelopes], events: [] };
  }
  const events: GameEvent[] = [];
  let floor = [...envelopes];
  const stillHidden: EnvelopeState[] = [];
  for (const envelope of hiddenEnvelopes) {
    const destroyed = destroyedCrates.some((tile) => tile.x === envelope.tileX && tile.y === envelope.tileY);
    if (!destroyed) {
      stillHidden.push(envelope);
      continue;
    }
    floor = addToPile(floor, envelope.tileX, envelope.tileY, envelope.amount);
    events.push({ type: "envelopeSpawned", ...envelope });
  }
  return { envelopes: floor, hiddenEnvelopes: stillHidden, events };
}

/** Hasil satu pemain gosong di mode THR. */
export interface BurnResult {
  player: PlayerState;
  envelopes: EnvelopeState[];
  events: GameEvent[];
}

/**
 * Membuat pemain gosong di mode THR: hitung mundur muncul kembali dipasang, lalu separuh
 * amplopnya (dibulatkan ke atas) tumpah ke petak lantai di sekitarnya.
 *
 * Dipanggil dari: tick() di match.ts, langkah gosong.
 * Contoh: pegang 5 amplop -> tumpah 3, sisa 2. Pegang 1 -> tumpah 1, sisa 0.
 *
 * Petak tumpahan = petak lantai yang bisa dicapai dalam SPILL_RADIUS langkah, urut dari yang
 * terdekat. Amplop dibagi bergiliran: amplop ke-i jatuh di petak ke-(i mod jumlah petak).
 * Jadi 3 amplop dengan 9 petak calon -> 3 petak berisi 1 amplop; 12 amplop dengan 9 petak
 * -> 3 petak pertama berisi 2 amplop.
 */
export function burnAndSpill(player: PlayerState, map: GameMap, envelopes: readonly EnvelopeState[]): BurnResult {
  const burned: PlayerState = { ...burnPlayer(player), riseTicks: RESPAWN_TICKS };
  const spilled = Math.ceil(player.envelopes / 2);
  if (spilled === 0) {
    return { player: burned, envelopes: [...envelopes], events: [] };
  }
  const origin = { x: unitsToTile(player.x), y: unitsToTile(player.y) };
  const tiles = spillTiles(map, origin);
  let floor = [...envelopes];
  tiles.forEach((tile, index) => {
    // Petak ke-index kebagian satu amplop per putaran pembagian.
    const share = Math.floor(spilled / tiles.length) + (index < spilled % tiles.length ? 1 : 0);
    if (share > 0) {
      floor = addToPile(floor, tile.x, tile.y, share);
    }
  });
  const event: GameEvent = { type: "envelopesSpilled", playerId: player.id, amount: spilled, tileX: origin.x, tileY: origin.y };
  return { player: { ...burned, envelopes: player.envelopes - spilled }, envelopes: floor, events: [event] };
}

/**
 * Petak lantai dalam SPILL_RADIUS langkah dari `origin`, termasuk origin sendiri, urut dari
 * yang terdekat (pencarian melebar, arah atas, kanan, bawah, kiri). Tembok dan kardus tidak
 * bisa dilewati, jadi amplop tidak pernah jatuh di balik tembok.
 */
export function spillTiles(map: GameMap, origin: TilePos): TilePos[] {
  const visited = new Set<number>([tileIndex(map.width, origin.x, origin.y)]);
  const result: TilePos[] = [origin];
  let frontier: TilePos[] = [origin];
  for (let step = 1; step <= SPILL_RADIUS; step++) {
    const next: TilePos[] = [];
    for (const tile of frontier) {
      for (const offset of NEIGHBOR_STEPS) {
        const x = tile.x + offset.x;
        const y = tile.y + offset.y;
        const index = tileIndex(map.width, x, y);
        if (!isInsideMap(map, x, y) || visited.has(index) || getTile(map, x, y) !== "floor") {
          continue;
        }
        visited.add(index);
        next.push({ x, y });
      }
    }
    result.push(...next);
    frontier = next;
  }
  return result;
}

/** Hasil pengambilan amplop dalam satu tick. */
export interface EnvelopeCollectResult {
  players: PlayerState[];
  envelopes: EnvelopeState[];
  events: GameEvent[];
}

/**
 * Pemain hidup yang titik tengahnya berada di petak amplop mengambil seluruh tumpukannya.
 * Sama seperti power-up: pemain diproses urut id, jadi kalau dua pemain di petak yang sama,
 * id lebih kecil yang dapat.
 *
 * Dipanggil dari: tick() di match.ts, langkah ambil barang, setelah langkah gosong.
 */
export function collectEnvelopes(
  players: readonly PlayerState[],
  envelopes: readonly EnvelopeState[],
): EnvelopeCollectResult {
  if (envelopes.length === 0) {
    return { players: [...players], envelopes: [], events: [] };
  }
  const events: GameEvent[] = [];
  let remaining = [...envelopes];
  const updated = players.map((player) => {
    if (player.status !== "alive") {
      return player;
    }
    const tileX = unitsToTile(player.x);
    const tileY = unitsToTile(player.y);
    const pile = remaining.find((envelope) => envelope.tileX === tileX && envelope.tileY === tileY);
    if (pile === undefined) {
      return player;
    }
    remaining = remaining.filter((envelope) => envelope !== pile);
    events.push({ type: "envelopeCollected", playerId: player.id, ...pile });
    return { ...player, envelopes: player.envelopes + pile.amount };
  });
  return { players: updated, envelopes: remaining, events };
}

/** Hasil memajukan hitung mundur satu pemain di mode THR. */
export interface RespawnTimerResult {
  player: PlayerState;
  respawned: boolean;
}

/**
 * Memajukan hitung mundur satu pemain di mode THR, satu tick:
 * - gosong: riseTicks berkurang. Saat habis, pemain muncul kembali di titik muncul
 *   miliknya (spawn), menghadap ke bawah, kebal api INVULNERABLE_TICKS. Power-up yang
 *   sudah dikumpulkan tetap dipegang; hukumannya amplop yang tumpah.
 * - hidup dan masih kebal: invulnerableTicks berkurang sampai 0.
 *
 * Dipanggil dari: tick() di match.ts, paling awal, sebelum pemain bergerak.
 * Melempar Error kalau pemain harus muncul kembali tetapi tidak punya titik muncul.
 * Contoh: gosong di tick 100 -> riseTicks 180 -> muncul di tick 280 -> kebal sampai tick 400.
 */
export function advanceRespawnTimer(player: PlayerState, spawn: TilePos | undefined): RespawnTimerResult {
  if (player.status === "burned") {
    const riseTicks = player.riseTicks - 1;
    if (riseTicks > 0) {
      return { player: { ...player, riseTicks }, respawned: false };
    }
    if (spawn === undefined) {
      throw new Error(`Player ${player.id} has no spawn point to respawn at`);
    }
    const respawned: PlayerState = {
      ...player,
      x: tileCenterUnits(spawn.x),
      y: tileCenterUnits(spawn.y),
      facing: "down",
      status: "alive",
      riseTicks: 0,
      invulnerableTicks: INVULNERABLE_TICKS,
    };
    return { player: respawned, respawned: true };
  }
  if (player.invulnerableTicks > 0) {
    return { player: { ...player, invulnerableTicks: player.invulnerableTicks - 1 }, respawned: false };
  }
  return { player, respawned: false };
}

/**
 * Hasil ronde mode THR saat waktu habis: pemain dengan amplop terbanyak. Pemain yang
 * sedang gosong tetap dihitung, karena amplop yang tersisa di tangannya tetap miliknya.
 * Kalau semua pemain 0 amplop, semuanya pemimpin, jadi seri.
 *
 * Dipanggil dari: checkRoundEnd() di match.ts.
 */
export function envelopeResult(players: readonly PlayerState[]): RoundResult {
  const envelopes = players.map((player) => player.envelopes);
  const best = Math.max(...envelopes);
  const leaderIds = players.filter((player) => player.envelopes === best).map((player) => player.id);
  return { reason: "mostEnvelopes", leaderIds, envelopes };
}

/**
 * Menambah `amount` amplop ke tumpukan di petak (x, y), atau membuat tumpukan baru.
 * Daftar lama tidak diubah.
 */
function addToPile(envelopes: readonly EnvelopeState[], x: number, y: number, amount: number): EnvelopeState[] {
  const existing = envelopes.find((envelope) => envelope.tileX === x && envelope.tileY === y);
  if (existing === undefined) {
    return [...envelopes, { tileX: x, tileY: y, amount }];
  }
  return envelopes.map((envelope) =>
    envelope === existing ? { ...envelope, amount: envelope.amount + amount } : envelope,
  );
}
