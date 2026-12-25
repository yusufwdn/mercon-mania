import { isInFlames, tryPlaceBomb, updateBombs } from "./bombs";
import { generateMap, tileIndex, type GameMap, type MapConfig } from "./map";
import { movePlayer } from "./movement";
import { collectPowerUps, rollHiddenPowerUps, updatePowerUps } from "./powerups";
import { Rng } from "./rng";
import {
  NO_INPUT,
  type BombState,
  type FlameState,
  type GameEvent,
  type GameState,
  type PlayerInput,
  type PlayerState,
  type PowerUpState,
  type RoundResult,
  type TickResult,
} from "./state";
import {
  HALF_TILE_UNITS,
  TICKS_PER_SECOND,
  tileCenterUnits,
  tilesPerSecondToUnitsPerTick,
} from "./units";

/** Statistik awal pemain (docs/design/game-design.md Bagian 4.2). */
export const BASE_SPEED_TILES_PER_SECOND = 4;
export const BASE_BOMB_CAPACITY = 1;
export const BASE_BOMB_RANGE = 2;

/** Durasi ronde bawaan: 3 menit (docs/design/game-design.md Bagian 11). */
export const DEFAULT_ROUND_SECONDS = 180;

/**
 * Angka yang dicampur ke seed untuk Rng power-up. Tanpa ini, Rng power-up memakai seed
 * yang sama persis dengan Rng peta, sehingga kedua urutan angka acaknya identik dan isi
 * kardus ikut berpola sama dengan tata letak kardus.
 */
const POWER_UP_SEED_SALT = 0x5bd1e995;

/**
 * Pengaturan satu ronde.
 * - map: konfigurasi peta (ukuran, kepadatan kardus).
 * - playerCount: jumlah pemain, 1 sampai jumlah titik muncul (8).
 * - roundSeconds: durasi ronde. Tidak diisi = DEFAULT_ROUND_SECONDS.
 */
export interface MatchConfig {
  map: MapConfig;
  playerCount: number;
  roundSeconds?: number;
}

/**
 * Membuat state awal ronde: peta dari seed, isi kardus, lalu pemain di titik muncul
 * masing-masing, tepat di tengah petak, menghadap ke bawah, dengan statistik awal.
 *
 * Dipanggil dari: tampilan web saat ronde dimulai.
 * Melempar Error kalau jumlah pemain atau durasi tidak valid.
 */
export function createMatch(config: MatchConfig, seed: number): GameState {
  const map = generateMap(config.map, seed);
  const { playerCount } = config;
  if (!Number.isInteger(playerCount) || playerCount < 1 || playerCount > map.spawns.length) {
    throw new Error(`playerCount must be between 1 and ${map.spawns.length}, got ${playerCount}`);
  }

  const roundSeconds = config.roundSeconds ?? DEFAULT_ROUND_SECONDS;
  if (!Number.isInteger(roundSeconds) || roundSeconds < 1) {
    throw new Error(`roundSeconds must be a positive integer, got ${roundSeconds}`);
  }

  const speed = tilesPerSecondToUnitsPerTick(BASE_SPEED_TILES_PER_SECOND);
  if (speed >= HALF_TILE_UNITS) {
    // movePlayer mengandalkan pemain tidak bisa melompati titik tengah petak dalam satu tick.
    throw new Error(`Speed ${speed} units/tick must stay below half a tile`);
  }

  const players: PlayerState[] = map.spawns.slice(0, playerCount).map((spawn, index) => ({
    id: index,
    x: tileCenterUnits(spawn.x),
    y: tileCenterUnits(spawn.y),
    facing: "down",
    speed,
    alive: true,
    bombCapacity: BASE_BOMB_CAPACITY,
    bombRange: BASE_BOMB_RANGE,
  }));

  return {
    tick: 0,
    map,
    players,
    bombs: [],
    flames: [],
    nextBombId: 1,
    powerUps: [],
    hiddenPowerUps: rollHiddenPowerUps(map, new Rng(seed ^ POWER_UP_SEED_SALT)),
    timeLimitTicks: roundSeconds * TICKS_PER_SECOND,
    phase: "playing",
    result: null,
  };
}

/**
 * Memajukan game tepat satu tick (1/60 detik).
 *
 * Dipanggil dari: game loop di tampilan web (nanti juga dari server), 60 kali per detik.
 * Input: state sekarang dan input setiap pemain. inputs[i] untuk players[i]; pemain
 * tanpa input dianggap diam.
 * Output: state baru dan event yang terjadi. State lama tidak diubah, jadi tampilan bisa
 * menyimpan keduanya untuk interpolasi, dan test bisa membandingkan sebelum dan sesudah.
 *
 * Urutan dalam satu tick:
 * 1. Pemain yang masih hidup bergerak (mercon menghalangi).
 * 2. Mercon dan api dimajukan: sumbu berkurang, ledakan (termasuk berantai), kardus
 *    hancur. Lalu power-up yang kena ledakan hancur dan isi kardus yang hancur muncul.
 * 3. Mercon baru ditaruh. Sesudah langkah 2, supaya mercon baru memakai sumbu penuh.
 * 4. Pemain yang berdiri di petak berapi jadi gosong.
 * 5. Pemain yang masih hidup mengambil power-up di petaknya.
 * 6. Cek akhir ronde.
 *
 * Setelah ronde berakhir (phase "ended"), hanya langkah 2 yang berjalan.
 */
export function tick(state: GameState, inputs: readonly PlayerInput[]): TickResult {
  if (state.phase === "ended") {
    return tickAfterRoundEnd(state);
  }

  const events: GameEvent[] = [];
  const inputFor = (index: number): PlayerInput => inputs[index] ?? NO_INPUT;

  // Langkah 1.
  const bombTiles = bombTileIndices(state.map.width, state.bombs);
  const movedPlayers = state.players.map((player, index) =>
    player.alive ? movePlayer(player, inputFor(index).move, state.map, bombTiles) : player,
  );

  // Langkah 2.
  const world = advanceWorld(state);
  events.push(...world.events);

  // Langkah 3.
  const bombs = [...world.bombs];
  let nextBombId = state.nextBombId;
  movedPlayers.forEach((player, index) => {
    if (!inputFor(index).placeBomb) {
      return;
    }
    const bomb = tryPlaceBomb(player, bombs, nextBombId);
    if (bomb !== null) {
      bombs.push(bomb);
      nextBombId++;
      events.push({ type: "bombPlaced", bombId: bomb.id, tileX: bomb.tileX, tileY: bomb.tileY });
    }
  });

  // Langkah 4.
  const burnedPlayers = movedPlayers.map((player) => {
    if (player.alive && isInFlames(player, world.flames)) {
      events.push({ type: "playerBurned", playerId: player.id });
      return { ...player, alive: false };
    }
    return player;
  });

  // Langkah 5.
  const collected = collectPowerUps(burnedPlayers, world.powerUps);
  events.push(...collected.events);

  // Langkah 6.
  const nextTick = state.tick + 1;
  const result = checkRoundEnd(collected.players, nextTick, state.timeLimitTicks);
  if (result !== null) {
    events.push({ type: "roundEnded", result });
  }

  return {
    state: {
      ...state,
      tick: nextTick,
      map: world.map,
      players: collected.players,
      bombs,
      flames: world.flames,
      nextBombId,
      powerUps: collected.powerUps,
      hiddenPowerUps: world.hiddenPowerUps,
      phase: result === null ? "playing" : "ended",
      result,
    },
    events,
  };
}

/**
 * Tick setelah ronde berakhir: mercon, api, kardus, dan power-up tetap berjalan supaya
 * arena tidak membeku di belakang layar hasil. Pemain tidak diproses sama sekali, jadi
 * hasil yang sudah dikunci tidak bisa berubah.
 */
function tickAfterRoundEnd(state: GameState): TickResult {
  const world = advanceWorld(state);
  return {
    state: {
      ...state,
      tick: state.tick + 1,
      map: world.map,
      bombs: world.bombs,
      flames: world.flames,
      powerUps: world.powerUps,
      hiddenPowerUps: world.hiddenPowerUps,
    },
    events: world.events,
  };
}

/** Bagian state yang berubah di langkah 2 (semua kecuali pemain). */
interface WorldUpdate {
  map: GameMap;
  bombs: BombState[];
  flames: FlameState[];
  powerUps: PowerUpState[];
  hiddenPowerUps: PowerUpState[];
  events: GameEvent[];
}

/**
 * Langkah 2 dari tick: mercon dan api, lalu power-up yang terpengaruh ledakan.
 * Dipakai bersama oleh tick() dan tickAfterRoundEnd().
 */
function advanceWorld(state: GameState): WorldUpdate {
  const bombUpdate = updateBombs(state.map, state.bombs, state.flames);
  const powerUpUpdate = updatePowerUps(
    state.powerUps,
    state.hiddenPowerUps,
    bombUpdate.blastTiles,
    bombUpdate.destroyedCrates,
  );
  return {
    map: bombUpdate.map,
    bombs: bombUpdate.bombs,
    flames: bombUpdate.flames,
    powerUps: powerUpUpdate.powerUps,
    hiddenPowerUps: powerUpUpdate.hiddenPowerUps,
    events: [...bombUpdate.events, ...powerUpUpdate.events],
  };
}

/**
 * Menentukan apakah ronde berakhir di tick ini, dan hasilnya.
 *
 * Input: pemain setelah langkah gosong, nomor tick baru, dan batas waktu.
 * Output: hasil ronde, atau null kalau ronde masih berjalan.
 *
 * Aturan (docs/design/game-design.md Bagian 4.6), diperiksa berurutan:
 * 1. Ronde berisi 2 pemain atau lebih dan tinggal 1 yang hidup -> dia menang.
 * 2. Tidak ada yang hidup -> seri (semua yang tersisa gosong di tick yang sama).
 * 3. Waktu habis -> semua yang masih hidup seri.
 *
 * Ronde 1 pemain (untuk mencoba sendiri) tidak punya pemenang: berakhir saat pemain itu
 * gosong atau waktu habis. Ronde tanpa pemain hanya ada di test aturan mercon, dan tidak
 * pernah berakhir supaya test itu bisa fokus ke ledakan.
 */
function checkRoundEnd(
  players: readonly PlayerState[],
  tickNumber: number,
  timeLimitTicks: number,
): RoundResult | null {
  if (players.length === 0) {
    return null;
  }
  const alive = players.filter((player) => player.alive);
  const lastStanding = alive[0];
  if (players.length >= 2 && alive.length === 1 && lastStanding !== undefined) {
    return { reason: "lastStanding", winnerId: lastStanding.id };
  }
  if (alive.length === 0) {
    return { reason: "allBurned" };
  }
  if (tickNumber >= timeLimitTicks) {
    return { reason: "timeUp", survivorIds: alive.map((player) => player.id) };
  }
  return null;
}

/** Himpunan indeks petak yang berisi mercon, untuk pengecekan halangan saat bergerak. */
function bombTileIndices(mapWidth: number, bombs: readonly BombState[]): Set<number> {
  return new Set(bombs.map((bomb) => tileIndex(mapWidth, bomb.tileX, bomb.tileY)));
}
