import { describe, expect, it } from "vitest";
import { GANG_KAMPUNG_CONFIG } from "./map";
import { createMatch, tick } from "./match";
import { NO_INPUT } from "./state";
import { tileCenterUnits } from "./units";

const CONFIG = { map: GANG_KAMPUNG_CONFIG, playerCount: 8 };

describe("createMatch", () => {
  it("places every player at the center of their spawn tile", () => {
    const state = createMatch(CONFIG, 1);
    expect(state.players).toHaveLength(8);
    state.players.forEach((player, index) => {
      const spawn = state.map.spawns[index];
      expect(spawn).toBeDefined();
      expect(player.x).toBe(tileCenterUnits(spawn?.x ?? -1));
      expect(player.y).toBe(tileCenterUnits(spawn?.y ?? -1));
    });
  });

  it("starts players at 4 tiles per second (80 units per tick)", () => {
    const state = createMatch(CONFIG, 1);
    expect(state.players.every((player) => player.speed === 80)).toBe(true);
  });

  it("starts at tick 0", () => {
    expect(createMatch(CONFIG, 1).tick).toBe(0);
  });

  it("rejects an invalid player count", () => {
    expect(() => createMatch({ ...CONFIG, playerCount: 0 }, 1)).toThrow();
    expect(() => createMatch({ ...CONFIG, playerCount: 9 }, 1)).toThrow();
  });

  it("hides more power-ups in the crates when the drop chance is higher", () => {
    const few = createMatch({ ...CONFIG, powerUpDropChance: 0.15 }, 1).hiddenPowerUps.length;
    const many = createMatch({ ...CONFIG, powerUpDropChance: 0.45 }, 1).hiddenPowerUps.length;
    expect(many).toBeGreaterThan(few);
    expect(() => createMatch({ ...CONFIG, powerUpDropChance: 1.5 }, 1)).toThrow();
  });
});

describe("tick", () => {
  it("advances the tick counter by one", () => {
    const state = createMatch(CONFIG, 1);
    expect(tick(state, []).state.tick).toBe(1);
  });

  it("moves only players that have input", () => {
    const state = createMatch(CONFIG, 1);
    // Pemain 0 di pojok kiri atas (1, 1); kanannya dijamin kosong (area aman).
    const next = tick(state, [{ move: "right", placeBomb: false }, NO_INPUT]).state;
    expect(next.players[0]?.x).toBe(tileCenterUnits(1) + 80);
    expect(next.players[1]).toEqual(state.players[1]);
  });

  it("does not mutate the previous state", () => {
    const state = createMatch(CONFIG, 1);
    const snapshot = JSON.parse(JSON.stringify(state)) as typeof state;
    tick(state, [
      { move: "right", placeBomb: true },
      { move: "left", placeBomb: false },
    ]);
    expect(state).toEqual(snapshot);
  });

  it("is deterministic for the same seed and inputs", () => {
    const run = () => {
      let state = createMatch(CONFIG, 42);
      for (let i = 0; i < 300; i++) {
        state = tick(state, [
          { move: i % 120 < 60 ? "right" : "down", placeBomb: i % 50 === 0 },
          { move: "left", placeBomb: i % 70 === 0 },
        ]).state;
      }
      return state;
    };
    expect(run()).toEqual(run());
  });
});
