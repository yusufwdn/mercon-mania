import { generateMap, type MapConfig } from "./map";
import { movePlayer } from "./movement";
import { NO_INPUT, type GameState, type PlayerInput, type PlayerState } from "./state";
import { HALF_TILE_UNITS, tileCenterUnits, tilesPerSecondToUnitsPerTick } from "./units";

/** Kecepatan awal pemain (docs/design/game-design.md Bagian 4.2). */
export const BASE_SPEED_TILES_PER_SECOND = 4;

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
 * tepat di tengah petak, menghadap ke bawah.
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
  }));

  return { tick: 0, map, players };
}

/**
 * Memajukan game tepat satu tick (1/60 detik).
 *
 * Dipanggil dari: game loop di tampilan web (nanti juga dari server), 60 kali per detik.
 * Input: state sekarang dan input setiap pemain. inputs[i] untuk players[i]; pemain
 * tanpa input dianggap diam.
 * Output: state baru. State lama tidak diubah, jadi tampilan bisa menyimpan keduanya
 * untuk interpolasi, dan test bisa membandingkan sebelum dan sesudah.
 *
 * Langkah 4 dan seterusnya menambahkan mercon, ledakan, dan power-up di sini.
 */
export function tick(state: GameState, inputs: readonly PlayerInput[]): GameState {
  const players = state.players.map((player, index) => {
    const input = inputs[index] ?? NO_INPUT;
    return movePlayer(player, input.move, state.map);
  });
  return { ...state, tick: state.tick + 1, players };
}
