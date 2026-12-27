import { createMatch, GANG_KAMPUNG_CONFIG } from "@mercon-mania/game";
import { describe, expect, it } from "vitest";
import { DEFAULT_ROOM_SETTINGS, mapForRound, parseRoomSettings } from "./settings";
import { generateRoomCode, normalizeRoomCode, ROOM_CODE_ALPHABET, sanitizeName } from "./names";
import { parseClientMessage, parseServerMessage } from "./parse";
import type { ServerMessage } from "./messages";
import { fromSnapshot, toSnapshot } from "./snapshot";
import { splitWireLines } from "./wire";

/** Ronde THR kecil dengan bahaya arena, supaya semua isian rahasia terisi. */
function sampleState() {
  return createMatch(
    {
      map: GANG_KAMPUNG_CONFIG,
      playerCount: 4,
      roundSeconds: 180,
      rules: { pocong: false, spectatorThrows: true, arenaHazards: true },
      powerUpDropChance: 0.3,
      mode: "thr",
    },
    1234,
  );
}

const look = { skin: 1, hair: "cepak" };

describe("parseClientMessage", () => {
  it("reads every valid client message", () => {
    expect(parseClientMessage(JSON.stringify({ type: "createRoom", version: 1, name: "Budi", look }))).toEqual({
      type: "createRoom",
      version: 1,
      name: "Budi",
      look,
    });
    expect(
      parseClientMessage(JSON.stringify({ type: "joinRoom", version: 1, code: "ktpb", name: "Sari", look })),
    ).toEqual({ type: "joinRoom", version: 1, code: "ktpb", name: "Sari", look });
    expect(parseClientMessage('{"type":"setReady","ready":true}')).toEqual({ type: "setReady", ready: true });
    expect(parseClientMessage('{"type":"leaveRoom"}')).toEqual({ type: "leaveRoom" });
    expect(parseClientMessage('{"type":"startRound"}')).toEqual({ type: "startRound" });
    expect(parseClientMessage('{"type":"updateProfile","name":"Sari","look":{}}')).toEqual({
      type: "updateProfile",
      name: "Sari",
      look: {},
    });
    expect(parseClientMessage('{"type":"updateProfile","name":"Sari","look":null}')).toBeNull();
    expect(parseClientMessage('{"type":"input","seq":7,"move":"left","bomb":true}')).toEqual({
      type: "input",
      seq: 7,
      move: "left",
      bomb: true,
    });
    expect(parseClientMessage('{"type":"input","seq":0,"move":null,"bomb":false}')).toEqual({
      type: "input",
      seq: 0,
      move: null,
      bomb: false,
    });
    expect(parseClientMessage('{"type":"input","move":"left","bomb":true}')).toBeNull();
    expect(parseClientMessage('{"type":"input","seq":-1,"move":"left","bomb":true}')).toBeNull();
    expect(parseClientMessage('{"type":"input","seq":1.5,"move":"left","bomb":true}')).toBeNull();
    expect(parseClientMessage('{"type":"ping","sentAt":5012.4}')).toEqual({ type: "ping", sentAt: 5012.4 });
    expect(parseClientMessage('{"type":"rejoinRoom","version":6,"code":"KTPB7X","token":"abc123"}')).toEqual({
      type: "rejoinRoom",
      version: 6,
      code: "KTPB7X",
      token: "abc123",
    });
    expect(parseClientMessage('{"type":"rejoinRoom","version":6,"code":"KTPB7X","token":""}')).toBeNull();
    expect(
      parseClientMessage(JSON.stringify({ type: "rejoinRoom", version: 6, code: "KTPB7X", token: "x".repeat(65) })),
    ).toBeNull();
    expect(parseClientMessage('{"type":"ping"}')).toBeNull();
    expect(parseClientMessage('{"type":"ping","sentAt":-1}')).toBeNull();
    expect(parseClientMessage('{"type":"ping","sentAt":"5000"}')).toBeNull();
  });

  it("cleans settings instead of trusting them", () => {
    const message = parseClientMessage(
      JSON.stringify({ type: "updateSettings", settings: { map: "lapangan", roundSeconds: 99999, pocong: "ya" } }),
    );
    expect(message).toEqual({
      type: "updateSettings",
      settings: { ...DEFAULT_ROOM_SETTINGS, map: "lapangan" },
    });
  });

  it("rejects broken, unknown, or oversized messages without throwing", () => {
    expect(parseClientMessage("bukan json")).toBeNull();
    expect(parseClientMessage("[1,2]")).toBeNull();
    expect(parseClientMessage('{"type":"terbang"}')).toBeNull();
    expect(parseClientMessage('{"type":"setReady","ready":"iya"}')).toBeNull();
    expect(parseClientMessage('{"type":"input","move":"terbang","bomb":false}')).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: "createRoom", version: 1, name: "x".repeat(65), look }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: "createRoom", version: 1, name: "Budi", look: null }))).toBeNull();
    const bigLook = { blob: "x".repeat(600) };
    expect(parseClientMessage(JSON.stringify({ type: "createRoom", version: 1, name: "Budi", look: bigLook }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: "leaveRoom", pad: "x".repeat(5000) }))).toBeNull();
  });
});

describe("parseServerMessage", () => {
  it("reads a lobby state and survives a broken one", () => {
    const message: ServerMessage = {
      type: "lobby",
      lobby: {
        code: "KTPB",
        hostSlot: 0,
        settings: DEFAULT_ROOM_SETTINGS,
        members: [{ slot: 0, name: "Budi", look, ready: false, connected: true }],
        playing: false,
      },
    };
    expect(parseServerMessage(JSON.stringify(message))).toEqual(message);
    expect(
      parseServerMessage('{"type":"lobby","lobby":{"code":"KTPB","hostSlot":9,"members":[],"playing":false}}'),
    ).toBeNull();
    expect(parseServerMessage('{"type":"error","error":"roomFull"}')).toEqual({ type: "error", error: "roomFull" });
    expect(parseServerMessage('{"type":"error","error":"meledak"}')).toBeNull();
  });

  it("reads joined with its seat token and seat control changes", () => {
    expect(parseServerMessage('{"type":"joined","code":"KTPB7X","slot":2,"token":"abc"}')).toEqual({
      type: "joined",
      code: "KTPB7X",
      slot: 2,
      token: "abc",
    });
    expect(parseServerMessage('{"type":"joined","code":"KTPB7X","slot":2}')).toBeNull();
    expect(parseServerMessage('{"type":"seatControl","playerId":3,"control":"away"}')).toEqual({
      type: "seatControl",
      playerId: 3,
      control: "away",
    });
    expect(parseServerMessage('{"type":"seatControl","playerId":3,"control":"afk"}')).toBeNull();
    expect(parseServerMessage('{"type":"error","error":"seatExpired"}')).toEqual({ type: "error", error: "seatExpired" });
  });

  it("reads a pong and rejects one without a clock time", () => {
    expect(parseServerMessage('{"type":"pong","sentAt":5000}')).toEqual({ type: "pong", sentAt: 5000 });
    expect(parseServerMessage('{"type":"pong","sentAt":null}')).toBeNull();
  });
});

describe("names and room codes", () => {
  it("tidies names and falls back when empty", () => {
    expect(sanitizeName("  Budi\n  Santoso  ", "Pemain 1")).toBe("Budi Santoso");
    expect(sanitizeName("Abdurrahman Wahid", "Pemain 1")).toBe("Abdurrahman");
    expect(sanitizeName("   ", "Pemain 3")).toBe("Pemain 3");
  });

  it("normalizes typed codes, ignoring case, and rejects confusing characters", () => {
    expect(normalizeRoomCode(" ktpb7x ")).toBe("KTPB7X");
    expect(normalizeRoomCode("KtPb7X")).toBe("KTPB7X");
    expect(normalizeRoomCode("KT1B7X")).toBeNull();
    expect(normalizeRoomCode("KTPO7X")).toBeNull();
    expect(normalizeRoomCode("KTPB7")).toBeNull();
  });

  it("generates 6-character codes only from the alphabet", () => {
    expect(generateRoomCode(() => 0)).toBe("AAAAAA");
    expect(generateRoomCode(() => 0.999999)).toBe("999999");
    const code = generateRoomCode(Math.random);
    expect(Array.from(code).every((char) => ROOM_CODE_ALPHABET.includes(char))).toBe(true);
  });
});

describe("room settings", () => {
  it("keeps valid values and picks a map from the seed when random", () => {
    expect(parseRoomSettings({ mode: "thr", fillWithBots: false })).toEqual({
      ...DEFAULT_ROOM_SETTINGS,
      mode: "thr",
      fillWithBots: false,
    });
    expect(mapForRound("acak", 7).id).toBe("lapangan");
    expect(mapForRound("pinggirKali", 7).id).toBe("pinggirKali");
  });
});

describe("snapshots", () => {
  it("round-trips the visible state without crate contents or seeds", () => {
    const state = sampleState();
    expect(state.hiddenPowerUps.length).toBeGreaterThan(0);
    expect(state.hiddenEnvelopes.length).toBeGreaterThan(0);

    const snapshot = toSnapshot(state);
    const json = JSON.stringify(snapshot);
    expect(json).not.toContain("hiddenPowerUps");
    expect(json).not.toContain("hiddenEnvelopes");
    expect(snapshot.throwSeed).toBe(0);
    expect(snapshot.hazard?.seed).toBe(0);
    expect(snapshot.map.tiles).toHaveLength(21 * 15);

    const restored = fromSnapshot(JSON.parse(json));
    expect(restored).toEqual({
      ...state,
      hiddenPowerUps: [],
      hiddenEnvelopes: [],
      throwSeed: 0,
      hazard: state.hazard === null ? null : { ...state.hazard, seed: 0 },
    });
  });

  it("reads snapshot messages and rejects a map with the wrong size", () => {
    const snapshot = toSnapshot(sampleState());
    const message = { type: "snapshot", snapshot, events: [{ type: "crateDestroyed", tileX: 1, tileY: 2 }], ack: 42 };
    expect(parseServerMessage(JSON.stringify(message))).toEqual(message);
    expect(parseServerMessage(JSON.stringify({ ...message, ack: undefined }))).toBeNull();
    const broken = { ...message, snapshot: { ...snapshot, map: { ...snapshot.map, tiles: "..." } } };
    expect(parseServerMessage(JSON.stringify(broken))).toBeNull();
  });
});

describe("splitWireLines", () => {
  it("returns whole messages and keeps the unfinished tail", () => {
    const first = splitWireLines("", '{"a":1}\n{"b"');
    expect(first).toEqual({ lines: ['{"a":1}'], rest: '{"b"' });
    const second = splitWireLines(first.rest, ':2}\n');
    expect(second).toEqual({ lines: ['{"b":2}'], rest: "" });
  });

  it("handles several messages in one chunk and drops empty lines", () => {
    expect(splitWireLines("", '{"a":1}\n\n{"b":2}\n{"c"')).toEqual({ lines: ['{"a":1}', '{"b":2}'], rest: '{"c"' });
    expect(splitWireLines("", "")).toEqual({ lines: [], rest: "" });
  });
});
