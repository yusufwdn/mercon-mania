import { describe, expect, it } from "vitest";
import { getTile, GANG_KAMPUNG_CONFIG } from "../map";
import { createMatch, tick } from "../match";
import { NO_INPUT, type GameState } from "../state";
import { makeBomb, makeState } from "../testing/makeState";
import { mapFromAscii } from "../testing/mapFromAscii";
import { Bot } from "./Bot";
import type { BotDifficulty } from "./difficulty";

/**
 * Menjalankan ronde: pemain yang punya bot dikendalikan bot, sisanya diam.
 * Berhenti lebih awal kalau ronde selesai.
 */
function runWithBots(state: GameState, bots: Bot[], ticks: number): GameState {
  let current = state;
  for (let i = 0; i < ticks && current.phase === "playing"; i++) {
    const inputs = current.players.map((player) => {
      const bot = bots.find((candidate) => candidate.playerId === player.id);
      return bot === undefined ? NO_INPUT : bot.decide(current);
    });
    current = tick(current, inputs).state;
  }
  return current;
}

const OPEN = mapFromAscii([
  "#########",
  "#.......#",
  "#.......#",
  "#.......#",
  "#########",
]);

describe("Bot survival", () => {
  for (const difficulty of ["easy", "normal", "hard"] as BotDifficulty[]) {
    it(`${difficulty} bot runs out of a blast`, () => {
      // Mercon milik pemain lain di petak bot, sumbu 1 detik.
      const start = makeState(OPEN, [{ tileX: 4, tileY: 2 }], [makeBomb(1, 9, 4, 2, 60)]);
      const end = runWithBots(start, [new Bot(0, difficulty, 1)], 120);
      expect(end.players[0]?.alive).toBe(true);
    });
  }

  it("never places a bomb when there is no way out", () => {
    // Bot terkurung dinding dan kardus: menaruh mercon berarti bunuh diri.
    const map = mapFromAscii([
      "#####",
      "#.c.#",
      "#####",
    ]);
    const end = runWithBots(makeState(map, [{ tileX: 1, tileY: 1 }]), [new Bot(0, "normal", 1)], 300);
    expect(end.bombs).toHaveLength(0);
    expect(end.players[0]?.alive).toBe(true);
    expect(getTile(end.map, 2, 1)).toBe("crate");
  });
});

describe("Bot goals", () => {
  it("bombs a crate and lives", () => {
    const map = mapFromAscii([
      "#######",
      "#.....#",
      "#.#.#.#",
      "#...c.#",
      "#######",
    ]);
    const end = runWithBots(makeState(map, [{ tileX: 1, tileY: 1 }]), [new Bot(0, "normal", 1)], 600);
    expect(getTile(end.map, 4, 3)).toBe("floor");
    expect(end.players[0]?.alive).toBe(true);
  });

  it("walks to a nearby power-up", () => {
    const start = makeState(OPEN, [{ tileX: 1, tileY: 2 }], [], {
      powerUps: [{ tileX: 6, tileY: 2, kind: "bombs" }],
    });
    const end = runWithBots(start, [new Bot(0, "normal", 1)], 240);
    expect(end.powerUps).toHaveLength(0);
    expect(end.players[0]?.bombCapacity).toBe(2);
  });

  it("hard bot traps an enemy in a dead end", () => {
    // Musuh (pemain 1) diam di ujung buntu (1, 1). Mercon bot di (2, 1) menutup satu-satunya
    // jalan keluarnya, dan bot sendiri masih bisa kabur ke kanan.
    const corridor = mapFromAscii([
      "#######",
      "#.....#",
      "#######",
    ]);
    const start = makeState(corridor, [
      { tileX: 2, tileY: 1 },
      { tileX: 1, tileY: 1 },
    ]);
    const end = runWithBots(start, [new Bot(0, "hard", 1)], 300);
    expect(end.result).toEqual({ reason: "lastStanding", winnerId: 0 });
  });
});

describe("Bot determinism", () => {
  it("plays exactly the same way for the same seed", () => {
    const play = (): GameState => {
      const state = createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount: 8 }, 42);
      const bots = state.players.map((player) => new Bot(player.id, "normal", 42));
      return runWithBots(state, bots, 1200);
    };
    expect(play()).toEqual(play());
  });
});

describe("Bots in a full round", () => {
  for (const difficulty of ["easy", "normal", "hard"] as BotDifficulty[]) {
    it(`8 ${difficulty} bots clear the crates and do not all blow themselves up`, () => {
      const seed = 3;
      const state = createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount: 8 }, seed);
      const bots = state.players.map((player) => new Bot(player.id, difficulty, seed));

      const after30s = runWithBots(state, bots, 30 * 60);
      expect(after30s.players.filter((player) => player.alive).length).toBeGreaterThanOrEqual(4);

      const end = runWithBots(after30s, bots, 150 * 60);
      expect(end.phase).toBe("ended");
      expect(end.map.tiles.filter((tile) => tile === "crate")).toHaveLength(0);
    });
  }
});
