import { isInFlames, tryPlaceBomb, updateBombs } from "./bombs";
import { generateMap, tileIndex, type MapConfig } from "./map";
import { movePlayer } from "./movement";
import {
  NO_INPUT,
  type BombState,
  type GameEvent,
  type GameState,
  type PlayerInput,
  type PlayerState,
  type TickResult,
} from "./state";
import { HALF_TILE_UNITS, tileCenterUnits, tilesPerSecondToUnitsPerTick } from "./units";

/** Statistik awal pemain (docs/design/game-design.md Bagian 4.2). */
export const BASE_SPEED_TILES_PER_SECOND = 4;
export const BASE_BOMB_CAPACITY = 1;
export const BASE_BOMB_RANGE = 2;

/**
 * Pengaturan satu ronde.
 * - map: konfigurasi peta (ukuran, kepadatan kardus).
 * - playerCount: jumlah pemain, 1 sampai jumlah titik muncul (8).
 */
export interface MatchConfig {
  map: MapConfig;
  playerCount: number;
}

/**
 * Membuat state awal ronde: peta dari seed, lalu pemain di titik muncul masing-masing,
 * tepat di tengah petak, menghadap ke bawah, dengan statistik awal.
 *
 * Dipanggil dari: tampilan web saat ronde dimulai.
 * Melempar Error kalau jumlah pemain tidak valid.
 */
export function createMatch(config: MatchConfig, seed: number): GameState {
  const map = generateMap(config.map, seed);
  const { playerCount } = config;
  if (!Number.isInteger(playerCount) || playerCount < 1 || playerCount > map.spawns.length) {
    throw new Error(`playerCount must be between 1 and ${map.spawns.length}, got ${playerCount}`);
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

  return { tick: 0, map, players, bombs: [], flames: [], nextBombId: 1 };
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
 * 2. Mercon dan api dimajukan: sumbu berkurang, ledakan (termasuk berantai), kardus hancur.
 * 3. Mercon baru ditaruh. Sesudah langkah 2, supaya mercon baru memakai sumbu penuh.
 * 4. Pemain yang berdiri di petak berapi jadi gosong.
 *
 * Langkah 5 menambahkan power-up dan akhir ronde di sini.
 */
export function tick(state: GameState, inputs: readonly PlayerInput[]): TickResult {
  const events: GameEvent[] = [];
  const inputFor = (index: number): PlayerInput => inputs[index] ?? NO_INPUT;

  // Langkah 1.
  const bombTiles = bombTileIndices(state.map.width, state.bombs);
  const movedPlayers = state.players.map((player, index) =>
    player.alive ? movePlayer(player, inputFor(index).move, state.map, bombTiles) : player,
  );

  // Langkah 2.
  const bombUpdate = updateBombs(state.map, state.bombs, state.flames);
  events.push(...bombUpdate.events);

  // Langkah 3.
  const bombs = [...bombUpdate.bombs];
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
  const players = movedPlayers.map((player) => {
    if (player.alive && isInFlames(player, bombUpdate.flames)) {
      events.push({ type: "playerBurned", playerId: player.id });
      return { ...player, alive: false };
    }
    return player;
  });

  return {
    state: {
      tick: state.tick + 1,
      map: bombUpdate.map,
      players,
      bombs,
      flames: bombUpdate.flames,
      nextBombId,
    },
    events,
  };
}

/** Himpunan indeks petak yang berisi mercon, untuk pengecekan halangan saat bergerak. */
function bombTileIndices(mapWidth: number, bombs: readonly BombState[]): Set<number> {
  return new Set(bombs.map((bomb) => tileIndex(mapWidth, bomb.tileX, bomb.tileY)));
}
