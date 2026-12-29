import { describe, expect, it } from "vitest";
import { Bot } from "./bot/Bot";
import { getTile } from "./map";
import { tick } from "./match";
import { NO_INPUT, type GameEvent, type GameState } from "./state";
import { makeState } from "./testing/makeState";
import { mapFromAscii } from "./testing/mapFromAscii";
import {
  SPECTATOR_OWNER_ID,
  THROW_FLIGHT_TICKS,
  THROW_INTERVAL_END_TICKS,
  THROW_INTERVAL_START_TICKS,
  THROW_START_TICKS_BEFORE_END,
  THROW_NEAR_PLAYER_RADIUS,
  THROWN_FUSE_TICKS,
  THROWN_RANGE,
  pickThrowTarget,
  throwInterval,
} from "./throws";
import { tileCenterUnits } from "./units";

const ARENA = mapFromAscii([
  "#########",
  "#.......#",
  "#.#.#.#.#",
  "#.......#",
  "#########",
]);

/**
 * Ronde 2 pemain dengan lemparan menyala dan batas waktu 70 detik, jadi lemparan pertama
 * jatuh di tick 600 (70 - 60 = 10 detik). Pemain berdiri di pojok yang berjauhan.
 */
function throwRound(seed = 1, spectatorThrows = true): GameState {
  return makeState(ARENA, [{ tileX: 1, tileY: 1 }, { tileX: 7, tileY: 3 }], [], {
    timeLimitTicks: 70 * 60,
    rules: { pocong: false, spectatorThrows, arenaHazards: false },
    throwSeed: seed,
  });
}

/** Menjalankan ronde tanpa input sampai tick tertentu, mengumpulkan semua event. */
function runUntil(state: GameState, tickNumber: number): { state: GameState; events: GameEvent[] } {
  let current = state;
  const events: GameEvent[] = [];
  while (current.tick < tickNumber && current.phase === "playing") {
    const result = tick(current, [NO_INPUT, NO_INPUT]);
    events.push(...result.events);
    current = result.state;
  }
  return { state: current, events };
}

describe("throwInterval", () => {
  it("shrinks from 3 seconds at one minute left to half a second at the end", () => {
    expect(throwInterval(THROW_START_TICKS_BEFORE_END)).toBe(THROW_INTERVAL_START_TICKS);
    expect(throwInterval(THROW_START_TICKS_BEFORE_END / 2)).toBe(105);
    expect(throwInterval(0)).toBe(THROW_INTERVAL_END_TICKS);
  });
});

describe("spectator throws", () => {
  const startTick = 70 * 60 - THROW_START_TICKS_BEFORE_END;

  it("starts exactly one minute before time is up", () => {
    const before = runUntil(throwRound(), startTick - 1);
    expect(before.events.some((event) => event.type === "throwIncoming")).toBe(false);

    const result = tick(before.state, [NO_INPUT, NO_INPUT]);
    expect(result.events.filter((event) => event.type === "throwIncoming")).toHaveLength(1);
    expect(result.state.incomingThrows).toHaveLength(1);
  });

  it("lands as an ownerless bomb with a short fuse after the flight", () => {
    const thrown = runUntil(throwRound(), startTick).state;
    const target = thrown.incomingThrows[0];
    if (target === undefined) {
      throw new Error("No throw in flight");
    }
    const landed = runUntil(thrown, target.landTick).state;
    expect(landed.bombs).toContainEqual(
      expect.objectContaining({
        ownerId: SPECTATOR_OWNER_ID,
        tileX: target.tileX,
        tileY: target.tileY,
        fuseTicks: THROWN_FUSE_TICKS,
        range: THROWN_RANGE,
      }),
    );
    expect(target.landTick - startTick).toBe(THROW_FLIGHT_TICKS);
  });

  it("only targets free floor tiles, never two at once on the same tile", () => {
    // Tanpa pemain, ronde tidak pernah berakhir karena ada yang gosong, jadi seluruh menit
    // terakhir bisa diamati.
    let current = makeState(ARENA, [], [], {
      timeLimitTicks: 70 * 60,
      rules: { pocong: false, spectatorThrows: true, arenaHazards: false },
    });
    let throwsSeen = 0;
    while (current.tick < 70 * 60) {
      const result = tick(current, []);
      current = result.state;
      throwsSeen += result.events.filter((event) => event.type === "throwIncoming").length;
      const tiles = current.incomingThrows.map((throwing) => `${throwing.tileX},${throwing.tileY}`);
      expect(new Set(tiles).size).toBe(tiles.length);
      for (const throwing of current.incomingThrows) {
        expect(getTile(ARENA, throwing.tileX, throwing.tileY)).toBe("floor");
      }
    }
    // 60 detik dengan jeda 3 -> 0,5 detik = 43 lemparan.
    expect(throwsSeen).toBeGreaterThan(25);
  });

  it("throws at the same tiles for the same seed, and different tiles for another", () => {
    const tilesOf = (seed: number): string =>
      runUntil(throwRound(seed), startTick + 600)
        .events.filter((event) => event.type === "throwIncoming")
        .map((event) => (event.type === "throwIncoming" ? `${event.tileX},${event.tileY}` : ""))
        .join(" ");
    expect(tilesOf(5)).toBe(tilesOf(5));
    expect(tilesOf(5)).not.toBe(tilesOf(6));
  });

  it("does nothing when the twist is off", () => {
    const { events } = runUntil(throwRound(1, false), 70 * 60);
    expect(events.some((event) => event.type === "throwIncoming")).toBe(false);
  });

  it("cancels throws still in the air when the round ends", () => {
    const end = runUntil(throwRound(), 70 * 60).state;
    expect(end.phase).toBe("ended");
    expect(end.incomingThrows).toHaveLength(0);
  });
});

/** Lapangan terbuka 21 x 11 tanpa pilar, supaya jarak Manhattan tidak terpotong tembok. */
const FIELD = mapFromAscii([
  "#####################",
  ...Array.from({ length: 9 }, () => "#...................#"),
  "#####################",
]);

/** Jarak Manhattan dari petak tujuan ke petak pemain. */
function distance(target: { x: number; y: number }, tileX: number, tileY: number): number {
  return Math.abs(target.x - tileX) + Math.abs(target.y - tileY);
}

/** Mengundi `count` lemparan berturut-turut untuk state yang sama (tanpa menjalankan tick). */
function pickMany(state: GameState, count: number): { x: number; y: number }[] {
  const targets: { x: number; y: number }[] = [];
  for (let throwNumber = 0; throwNumber < count; throwNumber++) {
    const target = pickThrowTarget(state.map, state.players, state.bombs, [], state.throwSeed, throwNumber);
    if (target === null) {
      throw new Error("No target picked");
    }
    targets.push(target);
  }
  return targets;
}

describe("pickThrowTarget", () => {
  it("lands within five tiles of the only living player, sometimes on their own tile", () => {
    const state = makeState(FIELD, [{ tileX: 3, tileY: 5 }]);
    const targets = pickMany(state, 300);
    for (const target of targets) {
      expect(distance(target, 3, 5)).toBeLessThanOrEqual(THROW_NEAR_PLAYER_RADIUS);
    }
    expect(targets.some((target) => distance(target, 3, 5) === 0)).toBe(true);
    expect(targets.some((target) => distance(target, 3, 5) === THROW_NEAR_PLAYER_RADIUS)).toBe(true);
  });

  it("spreads throws over every living player and ignores pocong and burned players", () => {
    const state = makeState(FIELD, [
      { tileX: 1, tileY: 1 },
      { tileX: 19, tileY: 9 },
      { tileX: 19, tileY: 1, status: "pocong" },
      { tileX: 1, tileY: 9, status: "burned" },
    ]);
    const targets = pickMany(state, 200);
    const nearFirst = targets.filter((target) => distance(target, 1, 1) <= THROW_NEAR_PLAYER_RADIUS);
    const nearSecond = targets.filter((target) => distance(target, 19, 9) <= THROW_NEAR_PLAYER_RADIUS);
    // Dua pemain hidup berjauhan, jadi setiap petak hanya dekat dengan salah satunya.
    expect(nearFirst.length + nearSecond.length).toBe(targets.length);
    expect(nearFirst.length).toBeGreaterThan(50);
    expect(nearSecond.length).toBeGreaterThan(50);
  });

  it("uses the player's position after movement, not their spawn tile", () => {
    const state = makeState(FIELD, [{ tileX: 1, tileY: 1 }]);
    const moved = state.players.map((player) => ({ ...player, x: tileCenterUnits(17), y: tileCenterUnits(7) }));
    for (let throwNumber = 0; throwNumber < 50; throwNumber++) {
      const target = pickThrowTarget(FIELD, moved, [], [], 1, throwNumber);
      expect(target).not.toBeNull();
      expect(distance(target ?? { x: 0, y: 0 }, 17, 7)).toBeLessThanOrEqual(THROW_NEAR_PLAYER_RADIUS);
    }
  });

  it("falls back to any free floor tile when every tile near the player is taken", () => {
    const corridor = mapFromAscii(["##############", "#............#", "##############"]);
    // Petak 1 sampai 6 berisi mercon: semua petak dalam jarak 5 dari pemain di petak 1.
    const bombs = [1, 2, 3, 4, 5, 6].map((tileX, index) => ({
      id: index,
      ownerId: 0,
      kind: "mercon" as const,
      tileX,
      tileY: 1,
      fuseTicks: 150,
      range: 2,
      blastType: "plus" as const,
      axis: "horizontal" as const,
      slide: null,
      slideTicks: 0,
    }));
    const state = makeState(corridor, [{ tileX: 1, tileY: 1 }], bombs);
    for (const target of pickMany(state, 30)) {
      expect(target.x).toBeGreaterThan(6);
    }
  });

  it("aims every throw of a real round near one of the living players", () => {
    const round = makeState(FIELD, [{ tileX: 1, tileY: 1 }, { tileX: 19, tileY: 9 }], [], {
      timeLimitTicks: 70 * 60,
      rules: { pocong: false, spectatorThrows: true, arenaHazards: false },
    });
    const thrown = runUntil(round, 70 * 60).events.flatMap((event) =>
      event.type === "throwIncoming" ? [{ x: event.tileX, y: event.tileY }] : [],
    );
    expect(thrown.length).toBeGreaterThan(0);
    for (const target of thrown) {
      const nearest = Math.min(distance(target, 1, 1), distance(target, 19, 9));
      expect(nearest).toBeLessThanOrEqual(THROW_NEAR_PLAYER_RADIUS);
    }
  });

  it("falls back to any free floor tile when nobody is alive", () => {
    const state = makeState(FIELD, [{ tileX: 1, tileY: 1, status: "pocong" }]);
    const targets = pickMany(state, 100);
    expect(targets.some((target) => distance(target, 1, 1) > THROW_NEAR_PLAYER_RADIUS)).toBe(true);
  });
});

describe("bots and spectator throws", () => {
  it("step off a tile as soon as it is marked as a throw target", () => {
    const state = makeState(ARENA, [{ tileX: 4, tileY: 1 }, { tileX: 7, tileY: 3 }], [], {
      rules: { pocong: false, spectatorThrows: true, arenaHazards: false },
      incomingThrows: [{ id: 0, tileX: 4, tileY: 1, landTick: THROW_FLIGHT_TICKS }],
    });
    const bot = new Bot(0, "normal", 1);
    let current = state;
    for (let i = 0; i < THROW_FLIGHT_TICKS; i++) {
      current = tick(current, [bot.decide(current), NO_INPUT]).state;
    }
    expect(current.players[0]?.x).not.toBe(state.players[0]?.x);
  });
});
