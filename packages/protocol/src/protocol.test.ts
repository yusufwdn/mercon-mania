import { describe, expect, it } from "vitest";
import { DEFAULT_ROOM_SETTINGS, mapForRound, parseRoomSettings } from "./settings";
import { generateRoomCode, normalizeRoomCode, ROOM_CODE_ALPHABET, sanitizeName } from "./names";
import { parseClientMessage, parseServerMessage } from "./parse";
import type { ServerMessage } from "./messages";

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
        members: [{ slot: 0, name: "Budi", look, ready: false }],
      },
    };
    expect(parseServerMessage(JSON.stringify(message))).toEqual(message);
    expect(parseServerMessage('{"type":"lobby","lobby":{"code":"KTPB","hostSlot":9,"members":[]}}')).toBeNull();
    expect(parseServerMessage('{"type":"error","error":"roomFull"}')).toEqual({ type: "error", error: "roomFull" });
    expect(parseServerMessage('{"type":"error","error":"meledak"}')).toBeNull();
  });
});

describe("names and room codes", () => {
  it("tidies names and falls back when empty", () => {
    expect(sanitizeName("  Budi\n  Santoso  ", "Pemain 1")).toBe("Budi Santoso");
    expect(sanitizeName("Abdurrahman Wahid", "Pemain 1")).toBe("Abdurrahman");
    expect(sanitizeName("   ", "Pemain 3")).toBe("Pemain 3");
  });

  it("normalizes typed codes and rejects confusing letters", () => {
    expect(normalizeRoomCode(" ktpb ")).toBe("KTPB");
    expect(normalizeRoomCode("KT1B")).toBeNull();
    expect(normalizeRoomCode("KTPO")).toBeNull();
    expect(normalizeRoomCode("KTP")).toBeNull();
  });

  it("generates codes only from the alphabet", () => {
    expect(generateRoomCode(() => 0)).toBe("AAAA");
    expect(generateRoomCode(() => 0.999999)).toBe("ZZZZ");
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
