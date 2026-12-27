import { createMatch, GANG_KAMPUNG_CONFIG, type GameState } from "@mercon-mania/game";
import { describe, expect, it } from "vitest";
import { combineKeyboardInputs, InputSender } from "./onlineInput";
import { INTERPOLATION_DELAY_TICKS, ServerClock } from "./ServerClock";
import { SnapshotBuffer } from "./SnapshotBuffer";

const TICK_MS = 1000 / 60;

function baseState(): GameState {
  return createMatch(
    {
      map: GANG_KAMPUNG_CONFIG,
      playerCount: 2,
      roundSeconds: 180,
      rules: { pocong: false, spectatorThrows: false, arenaHazards: false },
      powerUpDropChance: 0,
      mode: "survival",
    },
    7,
  );
}

/** State pada tick tertentu dengan P1 digeser ke x tertentu, cukup untuk menguji buffer. */
function stateAt(tick: number, x: number): GameState {
  const state = baseState();
  return { ...state, tick, players: state.players.map((player, index) => (index === 0 ? { ...player, x } : player)) };
}

describe("SnapshotBuffer", () => {
  it("interpolates between the snapshots around the render tick", () => {
    const buffer = new SnapshotBuffer(stateAt(0, 0));
    buffer.push(stateAt(3, 300), []);
    buffer.push(stateAt(6, 600), []);
    const sample = buffer.sample(4);
    expect(sample.previous.tick).toBe(3);
    expect(sample.current.tick).toBe(6);
    expect(sample.alpha).toBeCloseTo(1 / 3);
  });

  it("holds the last snapshot when the next one is late", () => {
    const buffer = new SnapshotBuffer(stateAt(0, 0));
    buffer.push(stateAt(3, 300), []);
    const sample = buffer.sample(10);
    expect(sample.previous.tick).toBe(3);
    expect(sample.current.tick).toBe(3);
    expect(sample.alpha).toBe(1);
  });

  it("releases each snapshot's events once, when it becomes current", () => {
    const buffer = new SnapshotBuffer(stateAt(0, 0));
    buffer.push(stateAt(3, 300), [{ type: "crateDestroyed", tileX: 3, tileY: 1 }]);
    buffer.push(stateAt(6, 600), [{ type: "crateDestroyed", tileX: 5, tileY: 1 }]);
    expect(buffer.sample(1).events).toEqual([{ type: "crateDestroyed", tileX: 3, tileY: 1 }]);
    expect(buffer.sample(2).events).toEqual([]);
    expect(buffer.sample(4).events).toEqual([{ type: "crateDestroyed", tileX: 5, tileY: 1 }]);
    expect(buffer.sample(7).events).toEqual([]);
  });

  it("ignores duplicate or out-of-order snapshots", () => {
    const buffer = new SnapshotBuffer(stateAt(0, 0));
    buffer.push(stateAt(6, 600), []);
    buffer.push(stateAt(3, 300), []);
    expect(buffer.latest.tick).toBe(6);
  });
});

describe("ServerClock", () => {
  it("renders a fixed delay behind the newest snapshot", () => {
    const clock = new ServerClock();
    clock.observe(60, 5000);
    expect(clock.renderTick(5000)).toBeCloseTo(60 - INTERPOLATION_DELAY_TICKS);
    expect(clock.renderTick(5000 + 3 * TICK_MS)).toBeCloseTo(63 - INTERPOLATION_DELAY_TICKS);
  });

  it("jumps to early snapshots but drifts slowly for late ones", () => {
    const clock = new ServerClock();
    clock.observe(60, 5000);
    clock.observe(63, 5000 + 3 * TICK_MS - 10);
    expect(clock.renderTick(6000)).toBeGreaterThan(new ServerClockAt(60, 5000).renderTick(6000));

    const steady = new ServerClockAt(60, 5000);
    steady.observe(63, 5000 + 3 * TICK_MS + 80);
    const shift = new ServerClockAt(60, 5000).renderTick(6000) - steady.renderTick(6000);
    expect(shift).toBeGreaterThan(0);
    expect(shift).toBeLessThan(1);
  });
});

/** ServerClock yang sudah melihat satu snapshot. */
class ServerClockAt extends ServerClock {
  constructor(tick: number, localMs: number) {
    super();
    this.observe(tick, localMs);
  }
}

describe("online input", () => {
  it("merges both key sets into one player", () => {
    expect(
      combineKeyboardInputs([
        { move: null, placeBomb: false },
        { move: "left", placeBomb: true },
      ]),
    ).toEqual({ move: "left", bomb: true });
  });

  it("sends direction changes and every bomb press, nothing else", () => {
    const sender = new InputSender();
    expect(sender.next({ move: "right", bomb: false })).toEqual({ move: "right", bomb: false });
    expect(sender.next({ move: "right", bomb: false })).toBeNull();
    expect(sender.next({ move: "right", bomb: true })).toEqual({ move: "right", bomb: true });
    expect(sender.next({ move: null, bomb: false })).toEqual({ move: null, bomb: false });
  });
});
