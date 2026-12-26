import { describe, expect, it } from "vitest";
import { tick } from "./match";
import { CABE_RAWIT_COOLDOWN_TICKS, CABE_RAWIT_RANGE, POCONG_RISE_TICKS } from "./pocong";
import { NO_INPUT, type GameState, type PlayerInput } from "./state";
import { makeBomb, makeState, PRESS_BOMB } from "./testing/makeState";
import { mapFromAscii } from "./testing/mapFromAscii";
import { tilesPerSecondToUnitsPerTick } from "./units";

const OPEN = mapFromAscii([
  "#########",
  "#.......#",
  "#.......#",
  "#.......#",
  "#########",
]);

/** Menjalankan `ticks` tick dengan input yang sama setiap tick. */
function run(state: GameState, ticks: number, inputs: PlayerInput[] = []): GameState {
  let current = state;
  for (let i = 0; i < ticks; i++) {
    current = tick(current, inputs).state;
  }
  return current;
}

/** Ronde 3 pemain: pemain 0 di (1, 1) akan kena mercon, dua lainnya jauh supaya ronde berjalan terus. */
function aboutToBurn(rules = { pocong: true, spectatorThrows: false, arenaHazards: false }): GameState {
  return makeState(
    OPEN,
    [{ tileX: 1, tileY: 1 }, { tileX: 7, tileY: 3 }, { tileX: 6, tileY: 3 }],
    [makeBomb(1, 0, 1, 1, 1)],
    { rules },
  );
}

describe("rising as a pocong", () => {
  it("rises exactly POCONG_RISE_TICKS after burning, with a pocongRose event", () => {
    const burned = tick(aboutToBurn(), []).state;
    expect(burned.players[0]?.status).toBe("burned");

    const almost = run(burned, POCONG_RISE_TICKS - 1);
    expect(almost.players[0]?.status).toBe("burned");

    const result = tick(almost, []);
    expect(result.state.players[0]?.status).toBe("pocong");
    expect(result.events).toContainEqual({ type: "pocongRose", playerId: 0 });
  });

  it("stays burned for the rest of the round when the pocong twist is off", () => {
    const end = run(aboutToBurn({ pocong: false, spectatorThrows: false, arenaHazards: false }), POCONG_RISE_TICKS * 3);
    expect(end.players[0]?.status).toBe("burned");
  });

  it("rises with the fixed pocong speed, even after collecting speed power-ups", () => {
    const fast = aboutToBurn();
    const players = fast.players.map((player) => (player.id === 0 ? { ...player, speed: 140 } : player));
    const risen = run(tick({ ...fast, players }, []).state, POCONG_RISE_TICKS);
    expect(risen.players[0]?.speed).toBe(tilesPerSecondToUnitsPerTick(3));
  });
});

describe("pocong rules", () => {
  const pocongRound = (cabeCooldownTicks = 0): GameState =>
    makeState(OPEN, [
      { tileX: 3, tileY: 2, status: "pocong", cabeCooldownTicks },
      { tileX: 7, tileY: 1 },
      { tileX: 7, tileY: 3 },
    ]);

  it("cannot burn again", () => {
    const state = makeState(
      OPEN,
      [{ tileX: 3, tileY: 2, status: "pocong" }, { tileX: 7, tileY: 1 }, { tileX: 7, tileY: 3 }],
      [makeBomb(1, 1, 3, 2, 1)],
    );
    const { state: after, events } = tick(state, []);
    expect(after.players[0]?.status).toBe("pocong");
    expect(events.some((event) => event.type === "playerBurned")).toBe(false);
  });

  it("places a cabe rawit with range 1 and starts the cooldown", () => {
    const { state, events } = tick(pocongRound(), [PRESS_BOMB]);
    expect(state.bombs[0]).toMatchObject({ kind: "cabeRawit", range: CABE_RAWIT_RANGE, tileX: 3, tileY: 2 });
    expect(events).toContainEqual({ type: "bombPlaced", bombId: 100, kind: "cabeRawit", tileX: 3, tileY: 2 });
    expect(state.players[0]?.cabeCooldownTicks).toBe(CABE_RAWIT_COOLDOWN_TICKS);
  });

  it("cannot place another cabe rawit until the cooldown is over", () => {
    const blocked = tick(pocongRound(5), [PRESS_BOMB]).state;
    expect(blocked.bombs).toHaveLength(0);

    // Jeda berkurang satu per tick: 5 -> 0 setelah 5 tick, cabe rawit bisa ditaruh lagi.
    const ready = run(pocongRound(5), 5);
    expect(ready.players[0]?.cabeCooldownTicks).toBe(0);
    expect(tick(ready, [PRESS_BOMB]).state.bombs).toHaveLength(1);
  });

  it("burns a living player with its cabe rawit", () => {
    const state = makeState(
      OPEN,
      [{ tileX: 3, tileY: 2, status: "pocong" }, { tileX: 4, tileY: 2 }, { tileX: 7, tileY: 3 }],
      [makeBomb(1, 0, 3, 2, 1, CABE_RAWIT_RANGE, "cabeRawit")],
    );
    expect(tick(state, []).state.players[1]?.status).toBe("burned");
  });

  it("walks over power-ups without taking them", () => {
    const state = makeState(
      OPEN,
      [{ tileX: 3, tileY: 2, status: "pocong" }, { tileX: 7, tileY: 1 }, { tileX: 7, tileY: 3 }],
      [],
      { powerUps: [{ tileX: 3, tileY: 2, kind: "range" }] },
    );
    expect(tick(state, []).state.powerUps).toHaveLength(1);
  });

  it("does not count as alive when deciding the winner", () => {
    const state = makeState(
      OPEN,
      [{ tileX: 1, tileY: 1 }, { tileX: 7, tileY: 3, status: "pocong" }],
      [],
    );
    expect(tick(state, [NO_INPUT, NO_INPUT]).state.result).toEqual({ reason: "lastStanding", winnerId: 0 });
  });
});
