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
}

/**
 * Helper khusus test: membuat GameState dari peta dan daftar pemain, dengan pemain
 * berdiri tepat di tengah petaknya. Tidak diekspor dari index.ts.
 */
export function makeState(
  map: GameMap,
  players: TestPlayer[],
  bombs: BombState[] = [],
): GameState {
  const playerStates: PlayerState[] = players.map((player, index) => ({
    id: index,
    x: tileCenterUnits(player.tileX),
    y: tileCenterUnits(player.tileY),
    facing: "down",
    speed: 80,
    alive: player.alive ?? true,
    bombCapacity: player.bombCapacity ?? 1,
    bombRange: player.bombRange ?? 2,
  }));
  return { tick: 0, map, players: playerStates, bombs, flames: [], nextBombId: 100 };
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
