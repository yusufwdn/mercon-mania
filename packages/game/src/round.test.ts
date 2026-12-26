import { describe, expect, it } from "vitest";
import { tick } from "./match";
import type { GameEvent, GameState, PlayerInput } from "./state";
import { makeBomb, makeState, PRESS_BOMB } from "./testing/makeState";
import { mapFromAscii } from "./testing/mapFromAscii";
import { tileCenterUnits } from "./units";

// Peta terbuka 9 x 5.
const OPEN = mapFromAscii([
  "#########",
  "#.......#",
  "#.......#",
  "#.......#",
  "#########",
]);

/** Menjalankan tick berkali-kali, mengumpulkan semua event. */
function run(
  state: GameState,
  ticks: number,
  inputs: PlayerInput[] = [],
): { state: GameState; events: GameEvent[] } {
  let current = state;
  const events: GameEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    const result = tick(current, inputs);
    current = result.state;
    events.push(...result.events);
  }
  return { state: current, events };
}

describe("round end", () => {
  it("declares the last player standing the winner", () => {
    // Pemain 0 di sebelah mercon, pemain 1 jauh di pojok.
    const start = makeState(OPEN, [{ tileX: 3, tileY: 2 }, { tileX: 7, tileY: 1 }], [
      makeBomb(1, 0, 2, 2, 1),
    ]);
    const { state, events } = tick(start, []);
    expect(state.phase).toBe("ended");
    expect(state.result).toEqual({ reason: "lastStanding", winnerId: 1 });
    expect(events).toContainEqual({ type: "roundEnded", result: state.result });
  });

  it("calls a draw when the remaining players burn in the same tick", () => {
    const start = makeState(OPEN, [{ tileX: 1, tileY: 2 }, { tileX: 3, tileY: 2 }], [
      makeBomb(1, 0, 2, 2, 1),
    ]);
    expect(tick(start, []).state.result).toEqual({ reason: "allBurned" });
  });

  it("calls a draw between the survivors when time runs out", () => {
    const start = makeState(OPEN, [{ tileX: 1, tileY: 1 }, { tileX: 7, tileY: 3 }], [], {
      timeLimitTicks: 5,
    });
    expect(run(start, 4).state.phase).toBe("playing");
    expect(run(start, 5).state.result).toEqual({ reason: "timeUp", survivorIds: [0, 1] });
  });

  it("keeps going while two or more players are alive", () => {
    const start = makeState(OPEN, [
      { tileX: 1, tileY: 1 },
      { tileX: 7, tileY: 1 },
      { tileX: 4, tileY: 3 },
    ]);
    expect(run(start, 100).state.phase).toBe("playing");
  });

  it("ends a solo round when the only player burns, without a winner", () => {
    const start = makeState(OPEN, [{ tileX: 2, tileY: 2 }], [makeBomb(1, 0, 2, 2, 1)]);
    expect(tick(start, []).state.result).toEqual({ reason: "allBurned" });
  });

  it("reports the round end only once", () => {
    const start = makeState(OPEN, [{ tileX: 3, tileY: 2 }, { tileX: 7, tileY: 1 }], [
      makeBomb(1, 0, 2, 2, 1),
    ]);
    const { events } = run(start, 60);
    expect(events.filter((event) => event.type === "roundEnded")).toHaveLength(1);
  });
});

describe("after the round ends", () => {
  /** Ronde yang sudah selesai dengan pemain 1 menang, pemain 1 di (6, 2). */
  function endedRound(): GameState {
    const start = makeState(OPEN, [{ tileX: 3, tileY: 2 }, { tileX: 6, tileY: 2 }], [
      makeBomb(1, 0, 2, 2, 1),
      makeBomb(2, 1, 6, 1, 20),
    ]);
    return tick(start, []).state;
  }

  it("ignores movement and bomb input", () => {
    const ended = endedRound();
    const { state } = run(ended, 10, [PRESS_BOMB, { move: "left", placeBomb: true }]);
    expect(state.players[1]?.x).toBe(tileCenterUnits(6));
    expect(state.bombs.every((bomb) => bomb.id === 2)).toBe(true);
  });

  it("keeps bombs and flames running", () => {
    const ended = endedRound();
    const { state, events } = run(ended, 20);
    expect(events).toContainEqual({ type: "bombExploded", bombId: 2, tileX: 6, tileY: 1 });
    expect(state.flames.length).toBeGreaterThan(0);
  });

  it("does not burn the winner, so the result stays locked", () => {
    // Mercon 2 di (6, 1) meledak dan apinya mengenai pemain 1 di (6, 2).
    const { state } = run(endedRound(), 25);
    expect(state.players[1]?.status).toBe("alive");
    expect(state.result).toEqual({ reason: "lastStanding", winnerId: 1 });
  });
});
