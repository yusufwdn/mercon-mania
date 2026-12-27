import {
  createMatch,
  GANG_KAMPUNG_CONFIG,
  NO_INPUT,
  tick,
  TILE_UNITS,
  type Direction,
  type GameState,
  type PlayerInput,
  type PlayerState,
} from "@mercon-mania/game";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DelayLine, readNetOptions } from "../net/netOptions";
import { Predictor } from "./Predictor";
import { TickPacer } from "./TickPacer";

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

function playerOf(state: GameState, id = 0): PlayerState {
  const player = state.players.find((candidate) => candidate.id === id);
  if (player === undefined) {
    throw new Error(`Player ${id} is missing`);
  }
  return player;
}

/** State yang sama dengan P1 dipindah ke (x, y), untuk meniru server yang tidak setuju. */
function withPlayerAt(state: GameState, x: number, y: number): GameState {
  return { ...state, players: state.players.map((player) => (player.id === 0 ? { ...player, x, y } : player)) };
}

/** Arah P1 per tick: kanan, belok ke bawah, diam sebentar, lalu kembali ke kiri. */
const MOVES: (Direction | null)[] = [
  ...Array<Direction>(25).fill("right"),
  ...Array<Direction>(25).fill("down"),
  ...Array<null>(10).fill(null),
  ...Array<Direction>(20).fill("left"),
];

describe("Predictor", () => {
  it("matches the server exactly when nothing goes wrong on the network", () => {
    // Simulasi ping 12 tick (200 ms): input tiba di server 6 tick setelah dikirim, dan
    // snapshot (setiap 3 tick) tiba di klien 6 tick setelah dibuat. Server memakai satu
    // input per tick, urut nomornya, persis seperti InputQueue di apps/server.
    const ONE_WAY_TICKS = 6;
    let server = baseState();
    const predictor = new Predictor(0, server);
    const inFlight: { arriveAt: number; state: GameState; ack: number }[] = [];
    let latest = server;
    let ack = 0;

    // Diteruskan sampai snapshot yang mengonfirmasi input terakhir (dibuat paling lambat
    // 3 tick setelah input itu dipakai) sempat tiba di klien.
    for (let now = 1; now <= MOVES.length + ONE_WAY_TICKS * 2 + 3; now++) {
      const seqForServer = now - ONE_WAY_TICKS;
      const move = seqForServer >= 1 ? (MOVES[seqForServer - 1] ?? null) : null;
      const inputs: PlayerInput[] = [{ move, placeBomb: false }, NO_INPUT];
      server = tick(server, inputs).state;
      ack = Math.max(ack, Math.min(seqForServer, MOVES.length));
      if (now % 3 === 0) {
        inFlight.push({ arriveAt: now + ONE_WAY_TICKS, state: server, ack });
      }
      while ((inFlight[0]?.arriveAt ?? Infinity) <= now) {
        const snapshot = inFlight.shift();
        if (snapshot !== undefined) {
          latest = snapshot.state;
          predictor.reconcile(snapshot.state, snapshot.ack, now * TICK_MS);
        }
      }
      if (now <= MOVES.length) {
        predictor.step(now, MOVES[now - 1] ?? null, false, latest, now * TICK_MS);
      }
    }

    expect(predictor.corrections).toBe(0);
    expect(predictor.pendingCount).toBe(0);
    const shown = predictor.playerFrame(playerOf(latest), 1).after;
    expect({ x: shown.x, y: shown.y }).toEqual({ x: playerOf(server).x, y: playerOf(server).y });
  });

  it("slides a small correction away instead of jumping", () => {
    const state = baseState();
    const predictor = new Predictor(0, state);
    const start = playerOf(state);
    const rendered = start;
    // Server ternyata menaruh P1 100 unit lebih jauh ke kanan.
    predictor.reconcile(withPlayerAt(state, start.x + 100, start.y), 0, 0);
    expect(predictor.playerFrame(rendered, 1).after.x).toBe(start.x);
    expect(predictor.corrections).toBe(1);

    for (let i = 0; i < 30; i++) {
      predictor.step(i + 1, null, false, state, 0);
    }
    expect(predictor.playerFrame(rendered, 1).after.x).toBe(start.x + 100);
  });

  it("jumps straight to the server position when the gap is more than one tile", () => {
    const state = baseState();
    const predictor = new Predictor(0, state);
    const start = playerOf(state);
    predictor.reconcile(withPlayerAt(state, start.x + TILE_UNITS * 3, start.y), 0, 0);
    expect(predictor.playerFrame(start, 1).after.x).toBe(start.x + TILE_UNITS * 3);
  });

  it("shows a ghost bomb until the confirming snapshot is drawn", () => {
    const state = baseState();
    const predictor = new Predictor(0, state);
    predictor.step(1, null, true, state, 0);
    // Kapasitas awal 1 mercon: tekanan kedua tidak memasang mercon sementara lagi.
    predictor.step(2, null, true, state, 0);
    const ghosts = predictor.ghostBombs(state);
    expect(ghosts).toHaveLength(1);
    expect(ghosts[0]?.id).toBeLessThan(0);
    expect({ x: ghosts[0]?.tileX, y: ghosts[0]?.tileY }).toEqual({ x: 1, y: 1 });

    // Snapshot tick 30 mengonfirmasi input #1 dan #2.
    predictor.reconcile({ ...state, tick: 30 }, 2, 0);
    expect(predictor.ghostBombs({ ...state, tick: 29 })).toHaveLength(1);
    expect(predictor.ghostBombs({ ...state, tick: 30 })).toHaveLength(0);
  });

  it("measures the delay from sending an input to its acknowledgement", () => {
    const state = baseState();
    const predictor = new Predictor(0, state);
    predictor.step(1, "right", false, state, 1000);
    predictor.reconcile(state, 1, 1180);
    expect(predictor.latencyMs).toBe(180);
  });
});

describe("TickPacer", () => {
  it("counts whole ticks per frame and keeps the remainder as alpha", () => {
    const pacer = new TickPacer();
    expect(pacer.advance(0)).toBe(0);
    expect(pacer.advance(TICK_MS * 2.5)).toBe(2);
    expect(pacer.alpha).toBeCloseTo(0.5);
    expect(pacer.advance(TICK_MS * 3.2)).toBe(1);
  });

  it("caps a long pause at 250 ms", () => {
    const pacer = new TickPacer();
    pacer.advance(0);
    // 250 ms = 15 tick; pembulatan pecahan 1000/60 bisa membuatnya 14 di tepat batasnya.
    const ticks = pacer.advance(10_000);
    expect(ticks).toBeGreaterThanOrEqual(14);
    expect(ticks).toBeLessThanOrEqual(15);
  });
});

describe("network simulation", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reads lag, jitter, and the debug panel from the URL", () => {
    expect(readNetOptions("?room=ABC234&lag=200&jitter=30&netdebug=1")).toEqual({ lagMs: 200, jitterMs: 30, debug: true });
    expect(readNetOptions("?lag=abc&jitter=-5")).toEqual({ lagMs: 0, jitterMs: 0, debug: false });
    expect(readNetOptions("?lag=99999").lagMs).toBe(2000);
  });

  it("delays messages without reordering them", () => {
    vi.useFakeTimers();
    const randoms = [1, 0]; // pesan pertama +jitter penuh, pesan kedua -jitter penuh
    const line = new DelayLine(75, 15, () => Date.now(), () => randoms.shift() ?? 0.5);
    const delivered: string[] = [];
    line.schedule(() => delivered.push("A"));
    vi.advanceTimersByTime(2);
    line.schedule(() => delivered.push("B"));
    vi.advanceTimersByTime(80);
    expect(delivered).toEqual([]);
    vi.advanceTimersByTime(10);
    expect(delivered).toEqual(["A", "B"]);
  });

  it("runs messages right away when no lag is set", () => {
    const line = new DelayLine(0, 0);
    const delivered: string[] = [];
    line.schedule(() => delivered.push("A"));
    expect(delivered).toEqual(["A"]);
  });
});
