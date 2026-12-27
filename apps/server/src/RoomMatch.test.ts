import { DEFAULT_ROOM_SETTINGS, PROTOCOL_VERSION, type ServerMessage } from "@mercon-mania/protocol";
import { describe, expect, it } from "vitest";
import type { ClientConnection } from "./Room";
import { LOBBY_SEAT_HOLD_MS, ROUND_GAP_MS } from "./Room";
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

/** Token kursi dari pesan joined pertama yang diterima klien. */
function tokenOf(client: FakeClient): string {
  const joined = messagesOf(client, "joined")[0];
  if (joined === undefined) {
    throw new Error(`Client ${client.id} has not joined`);
  }
  return joined.token;
}

function rejoin(server: RoomServer, client: FakeClient, code: string, token: string): void {
  send(server, client, { type: "rejoinRoom", version: PROTOCOL_VERSION, code, token });
}

function lastLobbyOf(client: FakeClient): NonNullable<ReturnType<typeof messagesOf<"lobby">>[number]>["lobby"] {
  const lobby = messagesOf(client, "lobby").at(-1);
  if (lobby === undefined) {
    throw new Error(`Client ${client.id} has not received a lobby`);
  }
  return lobby.lobby;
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
    expect(hostStart?.players.map((player) => player.control)).toEqual([
      "human",
      "human",
      "bot",
      "bot",
      "bot",
      "bot",
      "bot",
      "bot",
    ]);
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

describe("reconnecting", () => {
  it("holds a dropped lobby seat and gives it back with the token", () => {
    const { server, host, friend } = roomWithFriend();
    const code = lastLobbyOf(host).code;
    server.advance(1000);
    server.handleDisconnect(friend);
    expect(lastLobbyOf(host).members.map((member) => member.connected)).toEqual([true, false]);
    // Anggota terputus tidak lagi siap, jadi host belum bisa mulai.
    send(server, host, { type: "startRound" });
    expect(lastError(host)).toBe("notReady");

    const comeback = fakeClient(3);
    rejoin(server, comeback, code, tokenOf(friend));
    expect(comeback.inbox[0]).toEqual({ type: "joined", code, slot: 1, token: tokenOf(friend) });
    expect(lastLobbyOf(host).members.map((member) => member.connected)).toEqual([true, true]);
  });

  it("releases a dropped lobby seat after the hold time and moves the host role then", () => {
    const { server, host, friend } = roomWithFriend();
    server.advance(1000);
    server.handleDisconnect(host);
    server.advance(1000 + LOBBY_SEAT_HOLD_MS - 1);
    expect(lastLobbyOf(friend).hostSlot).toBe(0);
    expect(lastLobbyOf(friend).members).toHaveLength(2);

    server.advance(1000 + LOBBY_SEAT_HOLD_MS);
    expect(lastLobbyOf(friend).members.map((member) => member.slot)).toEqual([1]);
    expect(lastLobbyOf(friend).hostSlot).toBe(1);
  });

  it("refuses an unknown token and a seat that was left on purpose", () => {
    const { server, host, friend } = roomWithFriend();
    const code = lastLobbyOf(host).code;
    const stranger = fakeClient(3);
    rejoin(server, stranger, code, "bukan-token");
    expect(lastError(stranger)).toBe("seatExpired");

    send(server, friend, { type: "leaveRoom" });
    rejoin(server, stranger, code, tokenOf(friend));
    expect(lastError(stranger)).toBe("seatExpired");
  });

  it("lets a bot hold a dropped seat mid-round and hands it back on rejoin", () => {
    const { server, host, friend } = roomWithFriend();
    const code = lastLobbyOf(host).code;
    send(server, host, { type: "startRound" });
    runClock(server, 0, 300);
    server.handleDisconnect(friend);
    expect(messagesOf(host, "seatControl").at(-1)).toEqual({ type: "seatControl", playerId: 1, control: "away" });
    runClock(server, 304, 1000);

    const comeback = fakeClient(3);
    rejoin(server, comeback, code, tokenOf(friend));
    expect(comeback.inbox.map((message) => message.type).slice(0, 3)).toEqual(["joined", "lobby", "roundStarted"]);
    const start = messagesOf(comeback, "roundStarted")[0];
    expect(start?.you).toBe(1);
    expect(start?.players[1]?.control).toBe("human");
    // Ronde dilanjutkan dari state sekarang, bukan dari awal.
    expect(start?.snapshot.tick).toBeGreaterThan(50);
    expect(messagesOf(host, "seatControl").at(-1)).toEqual({ type: "seatControl", playerId: 1, control: "human" });

    // Antrean input baru: klien yang dimuat ulang boleh mulai lagi dari nomor 1.
    send(server, comeback, { type: "input", seq: 1, move: "down", bomb: false });
    runClock(server, 1004, 1200);
    expect(messagesOf(comeback, "snapshot").at(-1)?.ack).toBe(1);
  });

  it("replaces a connection that is still registered on the seat", () => {
    const { server, host, friend } = roomWithFriend();
    const code = lastLobbyOf(host).code;
    const secondTab = fakeClient(3);
    rejoin(server, secondTab, code, tokenOf(friend));
    expect(friend.inbox.at(-1)).toEqual({ type: "left" });
    expect(messagesOf(secondTab, "joined")[0]?.slot).toBe(1);
    // Koneksi lama yang tertutup belakangan tidak lagi memengaruhi kursi itu.
    server.handleDisconnect(friend);
    expect(lastLobbyOf(host).members.map((member) => member.connected)).toEqual([true, true]);
  });

  it("keeps a solo series going when its only player reloads the page", () => {
    const server = new RoomServer(() => 0.5);
    const host = fakeClient(1);
    send(server, host, { type: "createRoom", version: PROTOCOL_VERSION, name: "Budi", look: {} });
    const code = lastLobbyOf(host).code;
    send(server, host, { type: "startRound" });
    runClock(server, 0, 500);
    server.handleDisconnect(host);
    runClock(server, 504, 1500);

    const reloaded = fakeClient(2);
    rejoin(server, reloaded, code, tokenOf(host));
    expect(lastLobbyOf(reloaded).playing).toBe(true);
    expect(messagesOf(reloaded, "roundStarted")[0]?.snapshot.tick).toBeGreaterThan(50);
  });

  it("stops the series when nobody comes back, then frees the room after the hold time", () => {
    const { server, host, friend } = roomWithFriend();
    send(server, host, { type: "startRound" });
    runClock(server, 0, 200);
    server.handleDisconnect(host);
    server.handleDisconnect(friend);
    server.advance(200 + LOBBY_SEAT_HOLD_MS - 1);
    expect(server.roomCount).toBe(1);
    // Rangkaian berhenti, lalu kursi lobby dipegang satu jeda lagi sebelum room dihapus.
    server.advance(200 + LOBBY_SEAT_HOLD_MS);
    expect(server.roomCount).toBe(1);
    server.advance(200 + 2 * LOBBY_SEAT_HOLD_MS);
    expect(server.roomCount).toBe(0);
  });
});
