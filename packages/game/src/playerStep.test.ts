import { describe, expect, it } from "vitest";
import { createMatch, tick } from "./match";
import { GANG_KAMPUNG_CONFIG } from "./map";
import { bombTileIndices, stepPlayerMovement } from "./playerStep";
import { NO_INPUT, type Direction, type GameState, type PlayerInput } from "./state";
import { tileCenterUnits } from "./units";

const CONFIG = {
  map: GANG_KAMPUNG_CONFIG,
  playerCount: 2,
  roundSeconds: 180,
  rules: { pocong: true, spectatorThrows: false, arenaHazards: false },
  powerUpDropChance: 0.3,
  mode: "survival" as const,
};

/** Urutan arah P1 yang dipakai test: jalan, belok, diam, dan kembali. */
const MOVES: (Direction | null)[] = [
  ...Array<Direction>(20).fill("right"),
  ...Array<Direction>(20).fill("down"),
  ...Array<null>(5).fill(null),
  ...Array<Direction>(15).fill("left"),
];

describe("stepPlayerMovement", () => {
  it("gives exactly the same path as tick() for the moving player", () => {
    let state: GameState = createMatch(CONFIG, 11);
    let predicted = state.players[0];
    for (const move of MOVES) {
      if (predicted === undefined) {
        throw new Error("Player 0 is missing");
      }
      // Prediksi dihitung dari state sebelum tick, persis seperti klien memakai snapshot terakhir.
      predicted = stepPlayerMovement(
        predicted,
        move,
        state.map,
        bombTileIndices(state.map.width, state.bombs),
        state.hazard,
        state.tick + 1,
      );
      const inputs: PlayerInput[] = [{ move, placeBomb: false }, NO_INPUT];
      state = tick(state, inputs).state;
      expect({ x: predicted.x, y: predicted.y, facing: predicted.facing }).toEqual({
        x: state.players[0]?.x,
        y: state.players[0]?.y,
        facing: state.players[0]?.facing,
      });
    }
  });

  it("does not move a burned player", () => {
    const state = createMatch(CONFIG, 11);
    const player = state.players[0];
    if (player === undefined) {
      throw new Error("Player 0 is missing");
    }
    const burned = { ...player, status: "burned" as const };
    expect(stepPlayerMovement(burned, "right", state.map, new Set(), null, 1)).toBe(burned);
  });

  it("stops in front of a bomb tile", () => {
    const state = createMatch(CONFIG, 11);
    const player = state.players[0];
    if (player === undefined) {
      throw new Error("Player 0 is missing");
    }
    // P1 muncul di (1, 1) (spawns[0]); mercon di (2, 1) menutup jalan ke kanan.
    expect(state.map.spawns[0]).toEqual({ x: 1, y: 1 });
    const blocked = bombTileIndices(state.map.width, [
      { id: 1, kind: "mercon", ownerId: 1, tileX: 2, tileY: 1, fuseTicks: 100, range: 2, blastType: "plus", axis: "horizontal", slide: null, slideTicks: 0 },
    ]);
    const moved = stepPlayerMovement(player, "right", state.map, blocked, null, 1);
    expect(moved.x).toBe(tileCenterUnits(1));
    expect(moved.facing).toBe("right");
  });
});
