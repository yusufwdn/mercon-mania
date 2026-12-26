import { describe, expect, it } from "vitest";
import { predictBlastTile, SLIDE_TICKS_PER_TILE } from "./kick";
import { tick } from "./match";
import { NO_INPUT, type GameState, type PlayerInput } from "./state";
import { makeBomb, makeState, type TestPlayer } from "./testing/makeState";
import { mapFromAscii } from "./testing/mapFromAscii";

// Lorong lurus: lantai di kolom 1 sampai 7 baris 1, tembok di kolom 0 dan 8.
const CORRIDOR = mapFromAscii([
  "#########",
  "#.......#",
  "#########",
]);

const PUSH_RIGHT: PlayerInput = { move: "right", placeBomb: false };

/**
 * Ronde 1 pemain: penendang di (1, 1) dan mercon diam di (2, 1). Ronde 1 pemain baru
 * berakhir kalau pemainnya gosong, jadi test bisa berjalan lama tanpa ronde selesai.
 */
function kickSetup(kicker: Partial<TestPlayer> = {}, fuseTicks = 150, extra: Partial<GameState> = {}): GameState {
  return makeState(
    CORRIDOR,
    [{ tileX: 1, tileY: 1, canKick: true, ...kicker }],
    [makeBomb(1, 0, 2, 1, fuseTicks)],
    extra,
  );
}

/** Menjalankan `ticks` tick, pemain 0 memakai `first` di tick pertama lalu diam. */
function run(state: GameState, ticks: number, first: PlayerInput = NO_INPUT): GameState {
  let current = tick(state, [first]).state;
  for (let i = 1; i < ticks; i++) {
    current = tick(current, [NO_INPUT]).state;
  }
  return current;
}

describe("kicking a bomb", () => {
  it("starts the bomb sliding one tile away, with a bombKicked event", () => {
    const { state, events } = tick(kickSetup(), [PUSH_RIGHT]);
    expect(state.bombs[0]).toMatchObject({ tileX: 3, tileY: 1, slide: "right" });
    expect(events).toContainEqual({ type: "bombKicked", bombId: 1, playerId: 0, direction: "right" });
  });

  it("does nothing without the Sandal Jepit", () => {
    const { state } = tick(kickSetup({ canKick: false }), [PUSH_RIGHT]);
    expect(state.bombs[0]).toMatchObject({ tileX: 2, slide: null });
  });

  it("does nothing for a pocong, even one that had the sandal", () => {
    const { state } = tick(kickSetup({ status: "pocong" }), [PUSH_RIGHT]);
    expect(state.bombs[0]).toMatchObject({ tileX: 2, slide: null });
  });

  it("does nothing when the tile behind the bomb is blocked", () => {
    const blocked = kickSetup({}, 150, { powerUps: [{ tileX: 3, tileY: 1, kind: "range" }] });
    expect(tick(blocked, [PUSH_RIGHT]).state.bombs[0]).toMatchObject({ tileX: 2, slide: null });
  });
});

describe("a sliding bomb", () => {
  it("moves one tile every SLIDE_TICKS_PER_TILE ticks and stops in front of the wall", () => {
    // Ditendang ke (3, 1), lalu maju ke 4, 5, 6, 7. Kolom 8 tembok, jadi berhenti di 7.
    const afterOneStep = run(kickSetup(), 1 + SLIDE_TICKS_PER_TILE, PUSH_RIGHT);
    expect(afterOneStep.bombs[0]?.tileX).toBe(4);

    const end = run(kickSetup(), 1 + SLIDE_TICKS_PER_TILE * 6, PUSH_RIGHT);
    expect(end.bombs[0]).toMatchObject({ tileX: 7, slide: null });
  });

  it("stops in front of a player", () => {
    const state = makeState(
      CORRIDOR,
      [{ tileX: 1, tileY: 1, canKick: true }, { tileX: 6, tileY: 1 }],
      [makeBomb(1, 0, 2, 1, 150)],
    );
    let current = tick(state, [PUSH_RIGHT, NO_INPUT]).state;
    for (let i = 0; i < SLIDE_TICKS_PER_TILE * 6; i++) {
      current = tick(current, [NO_INPUT, NO_INPUT]).state;
    }
    expect(current.bombs[0]).toMatchObject({ tileX: 5, slide: null });
  });

  it("explodes wherever it is when the fuse runs out mid-slide", () => {
    // Sumbu 15: ditendang ke 3 di tick 1, maju ke 4 di tick 7, ke 5 di tick 13, meledak
    // di tick 15 sebelum sempat ke 6.
    let state = tick(kickSetup({}, 15), [PUSH_RIGHT]).state;
    let explodedAt: number | null = null;
    for (let i = 0; i < 20 && explodedAt === null; i++) {
      const result = tick(state, [NO_INPUT]);
      const explosion = result.events.find((event) => event.type === "bombExploded");
      if (explosion !== undefined && explosion.type === "bombExploded") {
        explodedAt = explosion.tileX;
      }
      state = result.state;
    }
    expect(explodedAt).toBe(5);
  });

  it("is predicted to explode on the same tile the game explodes it", () => {
    const kicked = tick(kickSetup({}, 15), [PUSH_RIGHT]).state;
    const bomb = kicked.bombs[0];
    if (bomb === undefined) {
      throw new Error("Kicked bomb is missing");
    }
    const prediction = predictBlastTile(kicked.map, bomb, {
      bombs: kicked.bombs,
      players: kicked.players,
      powerUps: kicked.powerUps,
    });
    expect(prediction).toEqual({ x: 5, y: 1 });
  });

  it("explodes at once when it slides into fire", () => {
    const state = kickSetup({}, 150, { flames: [{ tileX: 4, tileY: 1, ticksLeft: 30 }] });
    let current = tick(state, [PUSH_RIGHT]).state;
    let exploded = false;
    for (let i = 0; i < SLIDE_TICKS_PER_TILE && !exploded; i++) {
      const result = tick(current, [NO_INPUT]);
      exploded = result.events.some((event) => event.type === "bombExploded");
      current = result.state;
    }
    expect(exploded).toBe(true);
  });
});

describe("Sandal Jepit", () => {
  it("gives the ability to kick when picked up", () => {
    const state = makeState(CORRIDOR, [{ tileX: 1, tileY: 1 }], [], {
      powerUps: [{ tileX: 2, tileY: 1, kind: "kick" }],
    });
    let current = state;
    for (let i = 0; i < 20; i++) {
      current = tick(current, [PUSH_RIGHT]).state;
    }
    expect(current.players[0]?.canKick).toBe(true);
  });
});
