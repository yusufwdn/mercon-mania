import { DEFAULT_ROOM_SETTINGS, PROTOCOL_VERSION, type ServerMessage } from "@mercon-mania/protocol";
import { describe, expect, it } from "vitest";
import type { ClientConnection } from "./Room";
import { ROUND_GAP_MS } from "./Room";
import { RoomServer } from "./RoomServer";

// Test alur ronde online lewat RoomServer, dengan waktu buatan: advance(ms) dipanggil
// langsung, jadi tidak ada timer sungguhan dan test berjalan cepat.

interface FakeClient extends ClientConnection {
  readonly inbox: ServerMessage[];
}

function fakeClient(id: number): FakeClient {
  const inbox: ServerMessage[] = [];
  return { id, inbox, send: (message) => inbox.push(message) };
}

function send(server: RoomServer, client: FakeClient, message: object): void {
  server.handleMessage(client, JSON.stringify(message));
}

/** Room berisi host (slot 0) dan teman (slot 1) yang sudah siap, dengan pengaturan tertentu. */
function roomWithFriend(settings: object = {}): { server: RoomServer; host: FakeClient; friend: FakeClient } {
  let call = 0;
  const server = new RoomServer(() => (call++ % 7) / 7);
  const host = fakeClient(1);
  const friend = fakeClient(2);
  send(server, host, { type: "createRoom", version: PROTOCOL_VERSION, name: "Budi", look: {} });
  const joined = host.inbox[0];
  const code = joined?.type === "joined" ? joined.code : "";
  send(server, friend, { type: "joinRoom", version: PROTOCOL_VERSION, code, name: "Sari", look: {} });
  send(server, host, { type: "updateSettings", settings: { ...DEFAULT_ROOM_SETTINGS, ...settings } });
  send(server, friend, { type: "setReady", ready: true });
  return { server, host, friend };
}

function messagesOf<T extends ServerMessage["type"]>(client: FakeClient, type: T): Extract<ServerMessage, { type: T }>[] {
  return client.inbox.filter((message): message is Extract<ServerMessage, { type: T }> => message.type === type);
}

function lastError(client: FakeClient): string | undefined {
  const message = client.inbox.at(-1);
  return message?.type === "error" ? message.error : undefined;
}

/** Menjalankan jam server dari `fromMs` sampai `toMs` dengan langkah 4 ms seperti main.ts. */
function runClock(server: RoomServer, fromMs: number, toMs: number): number {
  for (let now = fromMs; now <= toMs; now += 4) {
    server.advance(now);
  }
  return toMs;
}

describe("starting an online round", () => {
  it("waits until every other member is ready", () => {
    const { server, host, friend } = roomWithFriend();
    send(server, friend, { type: "setReady", ready: false });
    send(server, host, { type: "startRound" });
    expect(lastError(host)).toBe("notReady");

    send(server, friend, { type: "startRound" });
    expect(lastError(friend)).toBe("notHost");
  });

  it("refuses a lone player when bots are off", () => {
    const server = new RoomServer(() => 0.5);
    const host = fakeClient(1);
    send(server, host, { type: "createRoom", version: PROTOCOL_VERSION, name: "Budi", look: {} });
    send(server, host, { type: "updateSettings", settings: { ...DEFAULT_ROOM_SETTINGS, fillWithBots: false } });
    send(server, host, { type: "startRound" });
    expect(lastError(host)).toBe("notEnoughPlayers");
  });

  it("starts with bots in empty slots and tells each client its own player id", () => {
    const { server, host, friend } = roomWithFriend();
    send(server, host, { type: "startRound" });

    const hostStart = messagesOf(host, "roundStarted")[0];
    const friendStart = messagesOf(friend, "roundStarted")[0];
    expect(hostStart?.you).toBe(0);
    expect(friendStart?.you).toBe(1);
    expect(hostStart?.players.map((player) => player.bot)).toEqual([false, false, true, true, true, true, true, true]);
    expect(hostStart?.players[1]?.name).toBe("Sari");
    expect(messagesOf(host, "lobby").at(-1)?.lobby.playing).toBe(true);

    const stranger = fakeClient(9);
    const code = messagesOf(host, "lobby").at(-1)?.lobby.code ?? "";
    send(server, stranger, { type: "joinRoom", version: PROTOCOL_VERSION, code, name: "Asing", look: {} });
    expect(lastError(stranger)).toBe("roundInProgress");

    send(server, friend, { type: "updateProfile", name: "Ganti", look: {} });
    expect(lastError(friend)).toBe("roundInProgress");
  });

  it("gives compact player ids without bots", () => {
    const { server, host, friend } = roomWithFriend({ fillWithBots: false });
    send(server, host, { type: "startRound" });
    expect(messagesOf(friend, "roundStarted")[0]?.players.map((player) => player.playerId)).toEqual([0, 1]);
  });
});

describe("running an online round", () => {
  it("sends about 20 snapshots per second with the tick advancing", () => {
    const { server, host } = roomWithFriend();
    send(server, host, { type: "startRound" });
    runClock(server, 0, 1000);

    const snapshots = messagesOf(host, "snapshot");
    expect(snapshots.length).toBeGreaterThanOrEqual(19);
    expect(snapshots.length).toBeLessThanOrEqual(21);
    expect(snapshots.at(-1)?.snapshot.tick).toBeGreaterThanOrEqual(58);
    expect(JSON.stringify(snapshots.at(-1))).not.toContain("hiddenPowerUps");
  });

  it("moves a player from its input", () => {
    const { server, host } = roomWithFriend();
    send(server, host, { type: "startRound" });
    const start = messagesOf(host, "roundStarted")[0]?.snapshot.players[0];
    // P1 muncul di pojok kiri atas, jadi kanan dan bawah selalu terbuka (spawnSafeSteps).
    send(server, host, { type: "input", seq: 1, move: "right", bomb: false });
    runClock(server, 0, 500);
    const later = messagesOf(host, "snapshot").at(-1)?.snapshot.players[0];
    expect(later?.x).toBeGreaterThan(start?.x ?? Infinity);
  });

  it("acknowledges each player's own inputs in the snapshots", () => {
    const { server, host, friend } = roomWithFriend();
    send(server, host, { type: "startRound" });
    for (let seq = 1; seq <= 3; seq++) {
      send(server, host, { type: "input", seq, move: "down", bomb: false });
    }
    runClock(server, 0, 200);
    expect(messagesOf(host, "snapshot").at(-1)?.ack).toBe(3);
    // Teman belum mengirim input apa pun, jadi ack-nya tetap 0.
    expect(messagesOf(friend, "snapshot").at(-1)?.ack).toBe(0);
  });

  it("places exactly one bomb per press", () => {
    const { server, host } = roomWithFriend();
    send(server, host, { type: "startRound" });
    runClock(server, 0, 100);
    send(server, host, { type: "input", seq: 1, move: null, bomb: true });
    runClock(server, 104, 600);
    const placed = messagesOf(host, "snapshot")
      .flatMap((message) => message.events)
      .filter((event) => event.type === "bombPlaced" && event.tileX === 1 && event.tileY === 1);
    expect(placed).toHaveLength(1);
  });

  it("hands a leaving player's character to a bot and keeps the round going", () => {
    const { server, host, friend } = roomWithFriend();
    send(server, host, { type: "startRound" });
    runClock(server, 0, 200);
    send(server, friend, { type: "leaveRoom" });
    const before = messagesOf(host, "snapshot").length;
    runClock(server, 204, 1200);
    expect(messagesOf(host, "snapshot").length).toBeGreaterThan(before + 10);
  });

  it("plays a one-round series to the end and returns to the lobby", () => {
    const { server, host, friend } = roomWithFriend({ totalRounds: 1, botDifficulty: "hard" });
    send(server, host, { type: "startRound" });
    // Paling lama 3 menit ronde; dimajukan per 50 ms supaya test cepat.
    let now = 0;
    while (messagesOf(host, "roundOver").length === 0 && now < 200_000) {
      now += 50;
      server.advance(now);
    }
    const over = messagesOf(friend, "roundOver")[0];
    expect(over?.series.roundsPlayed).toBe(1);
    expect(over?.secondsUntilNext).toBe(ROUND_GAP_MS / 1000);

    server.advance(now + ROUND_GAP_MS + 1);
    const lobby = messagesOf(friend, "lobby").at(-1)?.lobby;
    expect(lobby?.playing).toBe(false);
    expect(lobby?.members.every((member) => !member.ready)).toBe(true);
  }, 30_000);
});
