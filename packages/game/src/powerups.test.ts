import { describe, expect, it } from "vitest";
import { getTile, GANG_KAMPUNG_CONFIG } from "./map";
import { createMatch, tick } from "./match";
import { MAX_BOMB_RANGE, MAX_SPEED_TILES_PER_SECOND, POWER_UP_DROP_CHANCE } from "./powerups";
import type { GameState, PlayerInput, PowerUpState } from "./state";
import { makeBomb, makeState, PRESS_BOMB, type TestPlayer } from "./testing/makeState";
import { mapFromAscii } from "./testing/mapFromAscii";
import { tilesPerSecondToUnitsPerTick } from "./units";

// Lorong pendek dengan satu kardus di (4, 1).
const CORRIDOR = mapFromAscii([
  "#########",
  "#...c...#",
  "#########",
]);

const WALK_RIGHT: PlayerInput = { move: "right", placeBomb: false };

/** Menjalankan tick berkali-kali dengan input yang sama, mengembalikan state terakhir. */
function run(state: GameState, ticks: number, inputs: PlayerInput[] = []): GameState {
  let current = state;
  for (let i = 0; i < ticks; i++) {
    current = tick(current, inputs).state;
  }
  return current;
}

describe("hidden power-ups", () => {
  it("only hides power-ups inside crates", () => {
    const state = createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount: 2 }, 7);
    for (const hidden of state.hiddenPowerUps) {
      expect(getTile(state.map, hidden.tileX, hidden.tileY)).toBe("crate");
    }
  });

  it("hides the same power-ups for the same seed", () => {
    const first = createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount: 2 }, 99);
    const second = createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount: 2 }, 99);
    expect(second.hiddenPowerUps).toEqual(first.hiddenPowerUps);
  });

  it("fills roughly 30% of crates with every kind appearing", () => {
    let crates = 0;
    let hidden = 0;
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const state = createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount: 2 }, seed);
      crates += state.map.tiles.filter((tile) => tile === "crate").length;
      hidden += state.hiddenPowerUps.length;
      state.hiddenPowerUps.forEach((powerUp) => kinds.add(powerUp.kind));
    }
    const ratio = hidden / crates;
    expect(ratio).toBeGreaterThan(POWER_UP_DROP_CHANCE - 0.05);
    expect(ratio).toBeLessThan(POWER_UP_DROP_CHANCE + 0.05);
    expect([...kinds].sort()).toEqual(["bombs", "kick", "kincir", "range", "roket", "speed", "tembus"]);
  });
});

describe("revealing and destroying power-ups", () => {
  it("reveals the power-up of a destroyed crate", () => {
    const hidden: PowerUpState[] = [{ tileX: 4, tileY: 1, kind: "range" }];
    const start = makeState(CORRIDOR, [], [makeBomb(1, 0, 2, 1, 1)], { hiddenPowerUps: hidden });
    const { state, events } = tick(start, []);
    expect(state.powerUps).toEqual(hidden);
    expect(state.hiddenPowerUps).toEqual([]);
    expect(events).toContainEqual({ type: "powerUpSpawned", tileX: 4, tileY: 1, kind: "range" });
  });

  it("reveals nothing from an empty crate", () => {
    const start = makeState(CORRIDOR, [], [makeBomb(1, 0, 2, 1, 1)]);
    expect(tick(start, []).state.powerUps).toEqual([]);
  });

  it("keeps the revealed power-up alive while the flames burn out", () => {
    const hidden: PowerUpState[] = [{ tileX: 4, tileY: 1, kind: "bombs" }];
    const start = makeState(CORRIDOR, [], [makeBomb(1, 0, 2, 1, 1)], { hiddenPowerUps: hidden });
    expect(run(start, 40).powerUps).toEqual(hidden);
  });

  it("destroys a lying power-up hit by a blast", () => {
    const lying: PowerUpState[] = [{ tileX: 3, tileY: 1, kind: "speed" }];
    const start = makeState(CORRIDOR, [], [makeBomb(1, 0, 2, 1, 1)], { powerUps: lying });
    const { state, events } = tick(start, []);
    expect(state.powerUps).toEqual([]);
    expect(events).toContainEqual({ type: "powerUpDestroyed", tileX: 3, tileY: 1, kind: "speed" });
  });
});

describe("collecting power-ups", () => {
  /** Pemain di (2, 1) berjalan ke kanan menuju power-up di (3, 1). */
  function walkOnto(kind: PowerUpState["kind"], player: TestPlayer = { tileX: 2, tileY: 1 }): GameState {
    const start = makeState(CORRIDOR, [player], [], { powerUps: [{ tileX: 3, tileY: 1, kind }] });
    return run(start, 10, [WALK_RIGHT]);
  }

  it("Bubuk Mesiu adds one to the blast range", () => {
    const state = walkOnto("range");
    expect(state.players[0]?.bombRange).toBe(3);
    expect(state.powerUps).toEqual([]);
  });

  it("Mercon Renteng adds one to the bomb capacity", () => {
    expect(walkOnto("bombs").players[0]?.bombCapacity).toBe(2);
  });

  it("Sepatu Lebaran adds one tile per second (20 units per tick)", () => {
    expect(walkOnto("speed").players[0]?.speed).toBe(100);
  });

  it("a bomb type replaces the blast shape, and the latest one wins", () => {
    expect(walkOnto("kincir").players[0]?.blastType).toBe("kincir");
    const roket = walkOnto("tembus", { tileX: 2, tileY: 1, blastType: "roket" });
    expect(roket.players[0]?.blastType).toBe("tembus");
  });

  it("does not change bombs that were placed before the pickup", () => {
    const placed = tick(makeState(CORRIDOR, [{ tileX: 2, tileY: 1 }], [], { powerUps: [{ tileX: 3, tileY: 1, kind: "roket" }] }), [PRESS_BOMB]).state;
    const after = run(placed, 10, [WALK_RIGHT]);
    expect(after.players[0]?.blastType).toBe("roket");
    expect(after.bombs[0]?.blastType).toBe("plus");
  });

  it("is picked up once the player's center enters the tile", () => {
    // Dari tengah petak 2 (3000) ke batas petak 3 (3600) butuh 600 unit = 7,5 tick.
    const start = makeState(CORRIDOR, [{ tileX: 2, tileY: 1 }], [], {
      powerUps: [{ tileX: 3, tileY: 1, kind: "range" }],
    });
    expect(run(start, 7, [WALK_RIGHT]).powerUps).toHaveLength(1);
    const { events } = tick(run(start, 7, [WALK_RIGHT]), [WALK_RIGHT]);
    expect(events).toContainEqual({
      type: "powerUpCollected",
      playerId: 0,
      tileX: 3,
      tileY: 1,
      kind: "range",
    });
  });

  it("does not raise a stat beyond its maximum but still uses up the power-up", () => {
    const state = walkOnto("range", { tileX: 2, tileY: 1, bombRange: MAX_BOMB_RANGE });
    expect(state.players[0]?.bombRange).toBe(MAX_BOMB_RANGE);
    expect(state.powerUps).toEqual([]);
  });

  it("caps speed at 7 tiles per second (140 units per tick)", () => {
    const max = tilesPerSecondToUnitsPerTick(MAX_SPEED_TILES_PER_SECOND);
    expect(walkOnto("speed", { tileX: 2, tileY: 1, speed: 120 }).players[0]?.speed).toBe(max);
    expect(walkOnto("speed", { tileX: 2, tileY: 1, speed: max }).players[0]?.speed).toBe(max);
  });

  it("is not picked up by a burned player", () => {
    const start = makeState(CORRIDOR, [{ tileX: 3, tileY: 1, status: "burned" }], [], {
      powerUps: [{ tileX: 3, tileY: 1, kind: "range" }],
    });
    expect(tick(start, []).state.powerUps).toHaveLength(1);
  });

  it("makes new bombs use the raised range", () => {
    const state = tick(walkOnto("range"), [PRESS_BOMB]).state;
    expect(state.bombs[0]?.range).toBe(3);
  });
});
