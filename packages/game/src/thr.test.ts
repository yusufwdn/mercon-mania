import { describe, expect, it } from "vitest";
import { Bot } from "./bot/Bot";
import { GANG_KAMPUNG_CONFIG, type GameMap } from "./map";
import { createMatch, tick } from "./match";
import { recordRound, createSeries, roundWinner } from "./series";
import { NO_INPUT, type GameState, type PlayerInput } from "./state";
import { makeBomb, makeState } from "./testing/makeState";
import { mapFromAscii } from "./testing/mapFromAscii";
import { INVULNERABLE_TICKS, RESPAWN_TICKS, spillTiles } from "./thr";
import { tileCenterUnits } from "./units";

/** Arena terbuka dengan titik muncul di dua pojok, untuk test muncul kembali. */
const OPEN: GameMap = {
  ...mapFromAscii([
    "#########",
    "#.......#",
    "#.......#",
    "#.......#",
    "#########",
  ]),
  spawns: [
    { x: 1, y: 1 },
    { x: 7, y: 3 },
  ],
};

/** Menjalankan `ticks` tick dengan input yang sama setiap tick. */
function run(state: GameState, ticks: number, inputs: PlayerInput[] = []): GameState {
  let current = state;
  for (let i = 0; i < ticks; i++) {
    current = tick(current, inputs).state;
  }
  return current;
}

/** Ronde THR 2 pemain di OPEN. Pemain 0 di (4, 2) memegang `envelopes` amplop dan langsung kena mercon. */
function thrAboutToBurn(envelopes: number): GameState {
  return makeState(
    OPEN,
    [{ tileX: 4, tileY: 2, envelopes }, { tileX: 7, tileY: 3 }],
    [makeBomb(1, 1, 4, 2, 1)],
    { mode: "thr", rules: { pocong: false, spectatorThrows: false, arenaHazards: false } },
  );
}

function totalOnFloor(state: GameState): number {
  return state.envelopes.reduce((sum, envelope) => sum + envelope.amount, 0);
}

describe("THR setup", () => {
  it("fills crates without power-ups with envelopes, and turns pocong off", () => {
    const state = createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount: 4, mode: "thr" }, 5);
    expect(state.mode).toBe("thr");
    expect(state.rules.pocong).toBe(false);
    expect(state.hiddenEnvelopes.length).toBeGreaterThan(10);
    for (const envelope of state.hiddenEnvelopes) {
      const index = envelope.tileY * state.map.width + envelope.tileX;
      expect(state.map.tiles[index]).toBe("crate");
      expect(state.hiddenPowerUps.some((p) => p.tileX === envelope.tileX && p.tileY === envelope.tileY)).toBe(false);
    }
  });

  it("keeps survival rounds free of envelopes", () => {
    const state = createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount: 4 }, 5);
    expect(state.mode).toBe("survival");
    expect(state.hiddenEnvelopes).toEqual([]);
  });
});

describe("envelopes from crates", () => {
  it("drops the envelope of a destroyed crate, and a player picks it up", () => {
    // Mercon di (3, 1) jangkauan 2: kardus (2, 1) hancur, pemain di (6, 1) di luar jangkauan.
    const map = mapFromAscii(["########", "#.c....#", "########"]);
    const start = makeState(map, [{ tileX: 6, tileY: 1 }], [makeBomb(1, 0, 3, 1, 1)], {
      mode: "thr",
      hiddenEnvelopes: [{ tileX: 2, tileY: 1, amount: 1 }],
    });
    const blown = tick(start, []);
    expect(blown.events).toContainEqual({ type: "envelopeSpawned", tileX: 2, tileY: 1, amount: 1 });
    expect(blown.state.envelopes).toEqual([{ tileX: 2, tileY: 1, amount: 1 }]);
    expect(blown.state.hiddenEnvelopes).toEqual([]);

    // Pemain dipindah langsung ke petak amplop (setelah api padam) untuk menguji pengambilan.
    const onPile = {
      ...blown.state,
      flames: [],
      players: blown.state.players.map((p) => ({ ...p, x: tileCenterUnits(2) })),
    };
    const picked = tick(onPile, []);
    expect(picked.state.players[0]?.envelopes).toBe(1);
    expect(picked.state.envelopes).toEqual([]);
    expect(picked.events).toContainEqual({ type: "envelopeCollected", playerId: 0, tileX: 2, tileY: 1, amount: 1 });
  });

  it("is not destroyed by explosions", () => {
    const map = mapFromAscii(["#######", "#.....#", "#######"]);
    const start = makeState(map, [], [makeBomb(1, 0, 2, 1, 1)], {
      mode: "thr",
      envelopes: [{ tileX: 3, tileY: 1, amount: 2 }],
    });
    expect(run(start, 5).envelopes).toEqual([{ tileX: 3, tileY: 1, amount: 2 }]);
  });
});

describe("burning in THR", () => {
  it("spills half the envelopes, rounded up, around the burned player", () => {
    const result = tick(thrAboutToBurn(5), []);
    const burned = result.state.players[0];
    expect(burned?.status).toBe("burned");
    expect(burned?.envelopes).toBe(2);
    expect(totalOnFloor(result.state)).toBe(3);
    expect(result.events).toContainEqual({ type: "envelopesSpilled", playerId: 0, amount: 3, tileX: 4, tileY: 2 });
    for (const envelope of result.state.envelopes) {
      expect(Math.abs(envelope.tileX - 4) + Math.abs(envelope.tileY - 2)).toBeLessThanOrEqual(2);
    }
  });

  it("loses the only envelope, and spills nothing with none", () => {
    expect(tick(thrAboutToBurn(1), []).state.players[0]?.envelopes).toBe(0);
    const empty = tick(thrAboutToBurn(0), []);
    expect(empty.state.envelopes).toEqual([]);
    expect(empty.events.some((event) => event.type === "envelopesSpilled")).toBe(false);
  });

  it("stacks envelopes when there are more than free tiles", () => {
    const corridor = mapFromAscii(["#####", "#...#", "#####"]);
    const start = makeState(corridor, [{ tileX: 1, tileY: 1, envelopes: 14 }], [makeBomb(1, 9, 1, 1, 1)], {
      mode: "thr",
      timeLimitTicks: 60 * 60,
    });
    const state = tick(start, []).state;
    // 7 amplop tumpah ke 3 petak lantai: 3, 2, 2.
    expect(state.envelopes).toEqual([
      { tileX: 1, tileY: 1, amount: 3 },
      { tileX: 2, tileY: 1, amount: 2 },
      { tileX: 3, tileY: 1, amount: 2 },
    ]);
  });

  it("never spills behind walls or crates", () => {
    const map = mapFromAscii(["#######", "#.#c..#", "#.....#", "#######"]);
    const tiles = spillTiles(map, { x: 1, y: 1 });
    expect(tiles).toEqual([
      { x: 1, y: 1 },
      { x: 1, y: 2 },
      { x: 2, y: 2 },
    ]);
  });
});

describe("respawning", () => {
  it("respawns at the own spawn point after RESPAWN_TICKS, invulnerable for a while", () => {
    const burned = tick(thrAboutToBurn(0), []).state;
    const almost = run(burned, RESPAWN_TICKS - 1);
    expect(almost.players[0]?.status).toBe("burned");

    const result = tick(almost, []);
    const player = result.state.players[0];
    expect(result.events).toContainEqual({ type: "playerRespawned", playerId: 0 });
    expect(player?.status).toBe("alive");
    expect(player?.x).toBe(tileCenterUnits(1));
    expect(player?.y).toBe(tileCenterUnits(1));
    expect(player?.invulnerableTicks).toBe(INVULNERABLE_TICKS);
  });

  it("keeps the bomb type through a respawn", () => {
    const start = thrAboutToBurn(0);
    const holding = { ...start, players: start.players.map((player) => (player.id === 0 ? { ...player, blastType: "kincir" as const } : player)) };
    const respawned = run(tick(holding, []).state, RESPAWN_TICKS);
    expect(respawned.players[0]?.status).toBe("alive");
    expect(respawned.players[0]?.blastType).toBe("kincir");
  });

  it("does not burn while invulnerable, and burns again afterwards", () => {
    const fresh = makeState(OPEN, [{ tileX: 4, tileY: 2, invulnerableTicks: 3 }, { tileX: 7, tileY: 3 }], [], {
      mode: "thr",
      flames: [{ tileX: 4, tileY: 2, ticksLeft: 30 }],
    });
    const shielded = run(fresh, 2);
    expect(shielded.players[0]?.status).toBe("alive");
    const later = run(shielded, 2);
    expect(later.players[0]?.status).toBe("burned");
  });

  it("does not end the round when all but one player burned", () => {
    const state = tick(thrAboutToBurn(0), []).state;
    expect(state.phase).toBe("playing");
    expect(state.result).toBeNull();
  });
});

describe("THR round result", () => {
  it("ends at time up with the most envelopes winning", () => {
    const start = makeState(OPEN, [{ tileX: 1, tileY: 1, envelopes: 3 }, { tileX: 7, tileY: 3, envelopes: 5 }], [], {
      mode: "thr",
      timeLimitTicks: 2,
    });
    const result = run(start, 2).result;
    expect(result).toEqual({ reason: "mostEnvelopes", leaderIds: [1], envelopes: [3, 5] });
    expect(result === null ? null : roundWinner(result)).toBe(1);
  });

  it("is a draw when the most envelopes are shared", () => {
    const start = makeState(OPEN, [{ tileX: 1, tileY: 1, envelopes: 4 }, { tileX: 7, tileY: 3, envelopes: 4 }], [], {
      mode: "thr",
      timeLimitTicks: 1,
    });
    const result = tick(start, [NO_INPUT, NO_INPUT]).state.result;
    expect(result).toEqual({ reason: "mostEnvelopes", leaderIds: [0, 1], envelopes: [4, 4] });
    const series = result === null ? null : recordRound(createSeries(3, 2), result);
    expect(series?.wins).toEqual([0, 0]);
  });
});

describe("bots in THR", () => {
  it("8 normal bots collect envelopes and keep respawning for a full minute", () => {
    const seed = 3;
    const state = createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount: 8, mode: "thr", roundSeconds: 60 }, seed);
    const bots = state.players.map((player) => new Bot(player.id, "normal", seed));
    let current = state;
    let respawns = 0;
    while (current.phase === "playing") {
      const inputs = bots.map((bot) => bot.decide(current));
      const result = tick(current, inputs);
      respawns += result.events.filter((event) => event.type === "playerRespawned").length;
      current = result.state;
    }
    const held = current.players.reduce((sum, player) => sum + player.envelopes, 0);
    expect(current.result?.reason).toBe("mostEnvelopes");
    expect(held).toBeGreaterThanOrEqual(10);
    expect(respawns).toBeGreaterThan(0);
  });
});
