import type { GameMap } from "../map";
import type { BlastAxis, BlastType, BombKind, BombState, Direction, GameState, PlayerInput, PlayerState, PlayerStatus } from "../state";
import { POCONG_RISE_TICKS } from "../pocong";
import { tileCenterUnits } from "../units";

/** Posisi dan statistik pemain untuk test. Yang tidak diisi memakai nilai awal ronde. */
export interface TestPlayer {
  tileX: number;
  tileY: number;
  status?: PlayerStatus;
  riseTicks?: number;
  cabeCooldownTicks?: number;
  bombCapacity?: number;
  bombRange?: number;
  blastType?: BlastType;
  facing?: Direction;
  speed?: number;
  canKick?: boolean;
  envelopes?: number;
  invulnerableTicks?: number;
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
    facing: player.facing ?? "down",
    speed: player.speed ?? 80,
    status: player.status ?? "alive",
    // Pemain yang dibuat gosong mendapat hitung mundur penuh, supaya tidak langsung bangkit.
    riseTicks: player.riseTicks ?? (player.status === "burned" ? POCONG_RISE_TICKS : 0),
    cabeCooldownTicks: player.cabeCooldownTicks ?? 0,
    bombCapacity: player.bombCapacity ?? 1,
    bombRange: player.bombRange ?? 2,
    blastType: player.blastType ?? "plus",
    canKick: player.canKick ?? false,
    envelopes: player.envelopes ?? 0,
    invulnerableTicks: player.invulnerableTicks ?? 0,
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
    // Lemparan penonton dimatikan di test: test yang membahasnya menyalakannya sendiri,
    // supaya test lain dengan batas waktu pendek tidak kejatuhan mercon tak terduga.
    // Bahaya arena juga dimatikan dengan alasan yang sama.
    rules: { pocong: true, spectatorThrows: false, arenaHazards: false },
    incomingThrows: [],
    nextThrowTick: null,
    throwCount: 0,
    throwSeed: 1,
    hazard: null,
    mode: "survival",
    envelopes: [],
    hiddenEnvelopes: [],
    ...overrides,
  };
}

/** Membuat mercon untuk test. Bentuk bawaan plus; sumbu hanya dipakai roket. */
export function makeBomb(
  id: number,
  ownerId: number,
  tileX: number,
  tileY: number,
  fuseTicks: number,
  range = 2,
  kind: BombKind = "mercon",
  blastType: BlastType = "plus",
  axis: BlastAxis = "horizontal",
): BombState {
  return { id, ownerId, kind, tileX, tileY, fuseTicks, range, blastType, axis, slide: null, slideTicks: 0 };
}

/** Input yang hanya menekan tombol mercon. */
export const PRESS_BOMB: PlayerInput = { move: null, placeBomb: true };
