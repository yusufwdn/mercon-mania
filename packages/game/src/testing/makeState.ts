import type { GameMap } from "../map";
import type { BombState, GameState, PlayerInput, PlayerState } from "../state";
import { tileCenterUnits } from "../units";

/** Posisi dan statistik pemain untuk test. Yang tidak diisi memakai nilai awal ronde. */
export interface TestPlayer {
  tileX: number;
  tileY: number;
  alive?: boolean;
  bombCapacity?: number;
  bombRange?: number;
  speed?: number;
}

/**
 * Helper khusus test: membuat GameState dari peta dan daftar pemain, dengan pemain
 * berdiri tepat di tengah petaknya. Tidak diekspor dari index.ts.
 * - overrides: bagian state lain yang ingin diisi test (power-up, batas waktu, ...).
 *
 * Batas waktu bawaan sengaja panjang (1 jam) supaya test yang tidak membahas waktu tidak
 * tiba-tiba berakhir karena waktu habis.
 */
export function makeState(
  map: GameMap,
  players: TestPlayer[],
  bombs: BombState[] = [],
  overrides: Partial<GameState> = {},
): GameState {
  const playerStates: PlayerState[] = players.map((player, index) => ({
    id: index,
    x: tileCenterUnits(player.tileX),
    y: tileCenterUnits(player.tileY),
    facing: "down",
    speed: player.speed ?? 80,
    alive: player.alive ?? true,
    bombCapacity: player.bombCapacity ?? 1,
    bombRange: player.bombRange ?? 2,
  }));
  return {
    tick: 0,
    map,
    players: playerStates,
    bombs,
    flames: [],
    nextBombId: 100,
    powerUps: [],
    hiddenPowerUps: [],
    timeLimitTicks: 60 * 60 * 60,
    phase: "playing",
    result: null,
    ...overrides,
  };
}

/** Membuat mercon untuk test. */
export function makeBomb(
  id: number,
  ownerId: number,
  tileX: number,
  tileY: number,
  fuseTicks: number,
  range = 2,
): BombState {
  return { id, ownerId, tileX, tileY, fuseTicks, range };
}

/** Input yang hanya menekan tombol mercon. */
export const PRESS_BOMB: PlayerInput = { move: null, placeBomb: true };
