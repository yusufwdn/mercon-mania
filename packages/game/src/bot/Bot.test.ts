import { describe, expect, it } from "vitest";
import { getTile, GANG_KAMPUNG_CONFIG, LAPANGAN_CONFIG, PINGGIR_KALI_CONFIG } from "../map";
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
      expect(end.players[0]?.status).toBe("alive");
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
    expect(end.players[0]?.status).toBe("alive");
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
    expect(end.players[0]?.status).toBe("alive");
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

describe("Bot survival", () => {
  // Rata-rata 4 seed, bukan satu seed: jumlah yang selamat di satu ronde sangat bergantung
  // pada isi kardus dan posisi awal, jadi satu seed bisa kebetulan buruk walau bot-nya
  // tidak berubah. Twist dimatikan (lihat "Bots in a full round").
  for (const difficulty of ["easy", "normal", "hard"] as BotDifficulty[]) {
    it(`8 ${difficulty} bots keep on average at least 4 alive after 30 seconds`, () => {
      const seeds = [1, 2, 3, 4];
      const survivors = seeds.map((seed) => {
        const state = createMatch(
          { map: GANG_KAMPUNG_CONFIG, playerCount: 8, rules: { pocong: false, spectatorThrows: false, arenaHazards: false } },
          seed,
        );
        const bots = state.players.map((player) => new Bot(player.id, difficulty, seed));
        const after30s = runWithBots(state, bots, 30 * 60);
        return after30s.players.filter((player) => player.status === "alive").length;
      });
      const average = survivors.reduce((sum, count) => sum + count, 0) / seeds.length;
      expect(average).toBeGreaterThanOrEqual(4);
    });
  }
});

describe("Bots on the other maps", () => {
  // Lapangan hampir tanpa tiang, jadi ledakan menjalar jauh dan tempat berlindung lebih
  // sedikit. Test ini memastikan bot normal tetap bisa bertahan dan membersihkan kardus
  // di peta selain Gang Kampung.
  for (const map of [LAPANGAN_CONFIG, PINGGIR_KALI_CONFIG]) {
    it(`8 normal bots keep on average at least 4 alive after 30 seconds on ${map.name}`, () => {
      const seeds = [1, 2, 3, 4];
      const survivors = seeds.map((seed) => {
        const state = createMatch({ map, playerCount: 8, rules: { pocong: false, spectatorThrows: false, arenaHazards: false } }, seed);
        const bots = state.players.map((player) => new Bot(player.id, "normal", seed));
        return runWithBots(state, bots, 30 * 60).players.filter((player) => player.status === "alive").length;
      });
      const average = survivors.reduce((sum, count) => sum + count, 0) / seeds.length;
      expect(average).toBeGreaterThanOrEqual(4);
    });
  }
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
  // Twist pocong dan lemparan penonton dimatikan: test ini mengukur kemampuan bot menjaga
  // diri dan membersihkan kardus. Kedua twist ikut membunuh, jadi hasilnya tidak lagi
  // mengukur itu.
  for (const difficulty of ["easy", "normal", "hard"] as BotDifficulty[]) {
    it(`8 ${difficulty} bots clear the crates before the round ends`, () => {
      const seed = 3;
      const state = createMatch(
        { map: GANG_KAMPUNG_CONFIG, playerCount: 8, rules: { pocong: false, spectatorThrows: false, arenaHazards: false } },
        seed,
      );
      const bots = state.players.map((player) => new Bot(player.id, difficulty, seed));

      const after30s = runWithBots(state, bots, 30 * 60);
      const end = runWithBots(after30s, bots, 150 * 60);
      expect(end.phase).toBe("ended");
      expect(end.map.tiles.filter((tile) => tile === "crate")).toHaveLength(0);
    });
  }
});

describe("Bot as pocong", () => {
  it("does nothing while burned", () => {
    const state = makeState(OPEN, [{ tileX: 1, tileY: 1, status: "burned" }, { tileX: 7, tileY: 1 }]);
    expect(new Bot(0, "hard", 1).decide(state)).toEqual(NO_INPUT);
  });

  it("walks toward the nearest living player", () => {
    const state = makeState(OPEN, [
      { tileX: 1, tileY: 1, status: "pocong" },
      { tileX: 7, tileY: 1 },
    ]);
    const end = runWithBots(state, [new Bot(0, "hard", 1)], 60);
    expect(end.players[0]?.x).toBeGreaterThan(state.players[0]?.x ?? 0);
  });

  it("drops a cabe rawit next to a living player", () => {
    const state = makeState(OPEN, [
      { tileX: 3, tileY: 1, status: "pocong" },
      { tileX: 4, tileY: 1 },
    ]);
    const bot = new Bot(0, "hard", 1);
    let current = state;
    let placed = false;
    for (let i = 0; i < 60 && !placed; i++) {
      const result = tick(current, [bot.decide(current), NO_INPUT]);
      placed = result.events.some((event) => event.type === "bombPlaced" && event.kind === "cabeRawit");
      current = result.state;
    }
    expect(placed).toBe(true);
  });
});
