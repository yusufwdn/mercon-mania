import { describe, expect, it } from "vitest";
import { Bot } from "./bot/Bot";
import {
  activeTicks,
  createHazard,
  FIRST_HAZARD_MAX_TICKS,
  FIRST_HAZARD_MIN_TICKS,
  HAZARD_PERIOD_TICKS,
  HAZARD_WARNING_TICKS,
  MOTORCADE_FIRE_TICKS,
  MOTORCADE_TICKS_PER_TILE,
  tideLevel,
  TIDE_HOLD_TICKS,
  TIDE_MAX_ROWS,
  TIDE_TICKS_PER_ROW,
  updateHazard,
  type HazardKind,
  type HazardState,
} from "./hazards";
import { GANG_KAMPUNG_CONFIG, getTile, LAPANGAN_CONFIG, PINGGIR_KALI_CONFIG } from "./map";
import { createMatch, tick } from "./match";
import { NO_INPUT, type GameEvent, type GameState, type PlayerInput } from "./state";
import { makeBomb, makeState } from "./testing/makeState";
import { mapFromAscii } from "./testing/mapFromAscii";
import { tileCenterUnits } from "./units";

/** Lorong panjang di baris 1 dan 3, dihubungkan kolom ganjil. Bagian dalam selebar 7. */
const CORRIDORS = mapFromAscii([
  "#########",
  "#.......#",
  "#.#.#.#.#",
  "#.......#",
  "#########",
]);

/** Lapangan terbuka setinggi 5 baris, untuk air pasang (baris 3, 4, 5 bisa tergenang). */
const POND = mapFromAscii([
  "#######",
  "#.....#",
  "#.....#",
  "#.....#",
  "#.....#",
  "#.....#",
  "#######",
]);

/** Bahaya yang peringatannya dimulai di tick `startTick`. */
function occurring(kind: HazardKind, startTick = 0, row = 1, direction: 1 | -1 = 1): HazardState {
  return { kind, seed: 1, nextTick: startTick + HAZARD_PERIOD_TICKS, current: { startTick, row, direction }, count: 1 };
}

/** Menjalankan sekian tick dengan input yang sama setiap tick, mengumpulkan event. */
function run(state: GameState, ticks: number, inputs: PlayerInput[] = []): { state: GameState; events: GameEvent[] } {
  let current = state;
  const events: GameEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    const result = tick(current, inputs);
    current = result.state;
    events.push(...result.events);
  }
  return { state: current, events };
}

describe("hazard schedule", () => {
  it("picks the hazard of each map and only when the rule is on", () => {
    const rules = { pocong: false, spectatorThrows: false, arenaHazards: true };
    expect(createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount: 2, rules }, 1).hazard?.kind).toBe("motorcade");
    expect(createMatch({ map: LAPANGAN_CONFIG, playerCount: 2, rules }, 1).hazard?.kind).toBe("blackout");
    expect(createMatch({ map: PINGGIR_KALI_CONFIG, playerCount: 2, rules }, 1).hazard?.kind).toBe("tide");
    const off = { ...rules, arenaHazards: false };
    expect(createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount: 2, rules: off }, 1).hazard).toBeNull();
  });

  it("starts the first hazard between second 15 and 30, the same for the same seed", () => {
    const firsts = [1, 2, 3, 4, 5, 6].map((seed) => createHazard("lapangan", seed).nextTick);
    for (const first of firsts) {
      expect(first).toBeGreaterThanOrEqual(FIRST_HAZARD_MIN_TICKS);
      expect(first).toBeLessThanOrEqual(FIRST_HAZARD_MAX_TICKS);
    }
    expect(createHazard("lapangan", 3).nextTick).toBe(firsts[2]);
    expect(new Set(firsts).size).toBeGreaterThan(1);
  });

  it("warns, starts, ends, and comes back 20 seconds after the previous start", () => {
    let hazard: HazardState | null = createHazard("lapangan", 7);
    const first = hazard.nextTick;
    const timeline: { tick: number; type: string }[] = [];
    for (let t = 1; t <= first + HAZARD_PERIOD_TICKS + 10; t++) {
      const update = updateHazard(hazard, POND, t);
      hazard = update.hazard;
      timeline.push(...update.events.map((event) => ({ tick: t, type: event.type })));
    }
    expect(timeline).toEqual([
      { tick: first, type: "hazardWarning" },
      { tick: first + HAZARD_WARNING_TICKS, type: "hazardStarted" },
      { tick: first + HAZARD_WARNING_TICKS + activeTicks("blackout", POND.width), type: "hazardEnded" },
      { tick: first + HAZARD_PERIOD_TICKS, type: "hazardWarning" },
    ]);
  });

  it("stops a running hazard when the round ends", () => {
    const state = makeState(CORRIDORS, [{ tileX: 1, tileY: 1 }, { tileX: 7, tileY: 3, status: "burned" }], [], {
      hazard: occurring("blackout"),
    });
    const after = tick(state, []).state;
    expect(after.phase).toBe("ended");
    expect(after.hazard?.current).toBeNull();
  });
});

describe("motorcade", () => {
  /** Waktu sampai motor selesai melintasi seluruh baris dan apinya padam. */
  const PASS_TICKS = HAZARD_WARNING_TICKS + 7 * MOTORCADE_TICKS_PER_TILE + MOTORCADE_FIRE_TICKS + 1;

  it("burns a player standing in its row and spares the others", () => {
    const state = makeState(CORRIDORS, [{ tileX: 5, tileY: 1 }, { tileX: 5, tileY: 3 }, { tileX: 1, tileY: 3 }], [], {
      hazard: occurring("motorcade"),
    });
    // Kolom 5 adalah petak ke-5 dari kiri (step 4): api datang 4 x 6 tick setelah aktif.
    const before = run(state, HAZARD_WARNING_TICKS + 4 * MOTORCADE_TICKS_PER_TILE - 1).state;
    expect(before.players[0]?.status).toBe("alive");
    // Tick berikutnya motor masuk ke kolom 5.
    const end = run(before, 1).state;
    expect(end.players.map((player) => player.status)).toEqual(["burned", "alive", "alive"]);
  });

  it("smashes crates so their power-ups drop, and sets off bombs", () => {
    const map = mapFromAscii([
      "#########",
      "#..c....#",
      "#.#.#.#.#",
      "#.......#",
      "#########",
    ]);
    const state = makeState(map, [{ tileX: 1, tileY: 3 }], [makeBomb(1, 0, 6, 1, 5000)], {
      hazard: occurring("motorcade"),
      hiddenPowerUps: [{ tileX: 3, tileY: 1, kind: "range" }],
    });
    const { state: end, events } = run(state, PASS_TICKS);
    expect(getTile(end.map, 3, 1)).toBe("floor");
    expect(end.powerUps).toEqual([{ tileX: 3, tileY: 1, kind: "range" }]);
    expect(events).toContainEqual({ type: "bombExploded", bombId: 1, tileX: 6, tileY: 1 });
  });

  it("drives the other way when its direction is -1", () => {
    const state = makeState(CORRIDORS, [{ tileX: 2, tileY: 1 }, { tileX: 1, tileY: 3 }], [], {
      hazard: occurring("motorcade", 0, 1, -1),
    });
    // Dari kanan, kolom 2 adalah petak ke-6 (step 5): belum terbakar di step 4.
    const early = run(state, HAZARD_WARNING_TICKS + 4 * MOTORCADE_TICKS_PER_TILE).state;
    expect(early.players[0]?.status).toBe("alive");
    const late = run(early, 2 * MOTORCADE_TICKS_PER_TILE).state;
    expect(late.players[0]?.status).toBe("burned");
  });

  it("is dodged by a bot that is standing in its row when the warning starts", () => {
    for (const difficulty of ["easy", "normal", "hard"] as const) {
      let state = makeState(CORRIDORS, [{ tileX: 4, tileY: 1 }], [], { hazard: occurring("motorcade") });
      const bot = new Bot(0, difficulty, 1);
      for (let i = 0; i < PASS_TICKS; i++) {
        state = tick(state, [bot.decide(state)]).state;
      }
      expect(state.players[0]?.status, difficulty).toBe("alive");
    }
  });
});

describe("tide", () => {
  it("rises one row at a time to three rows, holds, then recedes", () => {
    const hazard = occurring("tide");
    const at = (elapsed: number): number => tideLevel(hazard, HAZARD_WARNING_TICKS + elapsed);
    const riseTicks = TIDE_MAX_ROWS * TIDE_TICKS_PER_ROW;
    expect(at(-10)).toBe(0);
    expect(at(TIDE_TICKS_PER_ROW * 1.5)).toBe(1.5);
    expect(at(riseTicks + 10)).toBe(TIDE_MAX_ROWS);
    expect(at(riseTicks + TIDE_HOLD_TICKS + TIDE_TICKS_PER_ROW)).toBe(2);
    expect(at(activeTicks("tide", POND.width))).toBe(0);
  });

  it("halves the speed of players in flooded rows", () => {
    // Tick 200: 80 tick setelah aktif, air setinggi kurang dari 1 baris -> baris 5 tergenang.
    const state = makeState(POND, [{ tileX: 1, tileY: 5 }, { tileX: 1, tileY: 1 }], [], {
      tick: 200,
      hazard: occurring("tide"),
    });
    const right: PlayerInput = { move: "right", placeBomb: false };
    const end = run(state, 15, [right, right]).state;
    expect(end.players[0]?.x).toBe(tileCenterUnits(1) + 15 * 40);
    expect(end.players[1]?.x).toBe(tileCenterUnits(1) + 15 * 80);
  });

  it("makes bombs in the water fizzle without exploding", () => {
    const state = makeState(POND, [{ tileX: 1, tileY: 1 }], [makeBomb(1, 0, 3, 5, 5000), makeBomb(2, 0, 3, 1, 5000)], {
      tick: 200,
      hazard: occurring("tide"),
    });
    const { state: end, events } = run(state, 1);
    expect(end.bombs.map((bomb) => bomb.id)).toEqual([2]);
    expect(events).toContainEqual({ type: "bombFizzled", bombId: 1, tileX: 3, tileY: 5 });
    expect(events.some((event) => event.type === "bombExploded")).toBe(false);
  });
});

describe("blackout", () => {
  it("changes nothing in the rules of play", () => {
    const withHazard = makeState(CORRIDORS, [{ tileX: 1, tileY: 1 }], [makeBomb(1, 0, 3, 3, 30)], {
      hazard: occurring("blackout"),
    });
    const without = { ...withHazard, hazard: null };
    const a = run(withHazard, 400, [NO_INPUT]).state;
    const b = run(without, 400, [NO_INPUT]).state;
    expect({ ...a, hazard: null }).toEqual(b);
  });
});

describe("bots with arena hazards", () => {
  it("mostly survive the first minute of Gang Kampung with the motorcade on", () => {
    const rules = { pocong: false, spectatorThrows: false, arenaHazards: true };
    let aliveTotal = 0;
    for (const seed of [1, 2, 3, 4]) {
      let state = createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount: 8, rules }, seed);
      const bots = state.players.map((player) => new Bot(player.id, "normal", seed));
      for (let i = 0; i < 60 * 60 && state.phase === "playing"; i++) {
        const current = state;
        state = tick(current, bots.map((bot) => bot.decide(current))).state;
      }
      aliveTotal += state.players.filter((player) => player.status === "alive").length;
    }
    expect(aliveTotal / 4).toBeGreaterThanOrEqual(3);
  });
});
