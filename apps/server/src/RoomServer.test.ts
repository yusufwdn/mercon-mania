import { DEFAULT_ROOM_SETTINGS, PROTOCOL_VERSION, type LobbyState, type ServerMessage } from "@mercon-mania/protocol";
import { describe, expect, it } from "vitest";
import type { ClientConnection } from "./Room";
import { RoomServer } from "./RoomServer";

/** Klien palsu: mencatat semua pesan yang dikirim server kepadanya. */
interface FakeClient extends ClientConnection {
  readonly inbox: ServerMessage[];
}

function fakeClient(id: number): FakeClient {
  const inbox: ServerMessage[] = [];
  return { id, inbox, send: (message) => inbox.push(message) };
}

/** Angka acak yang berurutan, jadi kode room bisa ditebak: AAAAAA, lalu BBBBBB, dan seterusnya. */
function steppingRandom(): () => number {
  let call = 0;
  return () => Math.floor(call++ / 6) / 30;
}

function send(server: RoomServer, client: FakeClient, message: object): void {
  server.handleMessage(client, JSON.stringify(message));
}

function create(server: RoomServer, client: FakeClient, name: string): void {
  send(server, client, { type: "createRoom", version: PROTOCOL_VERSION, name, look: {} });
}

function join(server: RoomServer, client: FakeClient, code: string, name: string): void {
  send(server, client, { type: "joinRoom", version: PROTOCOL_VERSION, code, name, look: {} });
}

/** Lobby terakhir yang diterima klien. */
function lastLobby(client: FakeClient): LobbyState {
  const lobby = client.inbox.filter((message) => message.type === "lobby").at(-1);
  if (lobby === undefined || lobby.type !== "lobby") {
    throw new Error(`Client ${client.id} has not received a lobby`);
  }
  return lobby.lobby;
}

function lastError(client: FakeClient): string | undefined {
  const message = client.inbox.at(-1);
  return message?.type === "error" ? message.error : undefined;
}

describe("RoomServer lobby", () => {
  it("creates a room, lets a friend join with the typed code, and shows both", () => {
    const server = new RoomServer(steppingRandom());
    const host = fakeClient(1);
    const friend = fakeClient(2);

    create(server, host, "Budi");
    expect(host.inbox[0]).toMatchObject({ type: "joined", code: "AAAAAA", slot: 0 });

    join(server, friend, " aaaaaa ", "Sari");
    expect(friend.inbox[0]).toMatchObject({ type: "joined", code: "AAAAAA", slot: 1 });
    const hostToken = host.inbox[0]?.type === "joined" ? host.inbox[0].token : "";
    const friendToken = friend.inbox[0]?.type === "joined" ? friend.inbox[0].token : "";
    expect(hostToken).toMatch(/^[0-9a-f]{32}$/);
    expect(friendToken).not.toBe(hostToken);
    expect(lastLobby(host).members.map((member) => member.name)).toEqual(["Budi", "Sari"]);
    expect(lastLobby(friend)).toEqual(lastLobby(host));
    expect(lastLobby(host).hostSlot).toBe(0);
  });

  it("broadcasts ready changes and lets only the host change settings", () => {
    const server = new RoomServer(steppingRandom());
    const host = fakeClient(1);
    const friend = fakeClient(2);
    create(server, host, "Budi");
    join(server, friend, "AAAAAA", "Sari");

    send(server, friend, { type: "setReady", ready: true });
    expect(lastLobby(host).members[1]?.ready).toBe(true);

    send(server, friend, { type: "updateSettings", settings: { ...DEFAULT_ROOM_SETTINGS, mode: "thr" } });
    expect(lastError(friend)).toBe("notHost");
    expect(lastLobby(host).settings.mode).toBe("survival");

    send(server, host, { type: "updateSettings", settings: { ...DEFAULT_ROOM_SETTINGS, mode: "thr" } });
    expect(lastLobby(friend).settings.mode).toBe("thr");
    expect(lastLobby(friend).members[1]?.ready).toBe(false);
  });

  it("lets a member change name and look in the lobby without losing ready", () => {
    const server = new RoomServer(steppingRandom());
    const host = fakeClient(1);
    const friend = fakeClient(2);
    create(server, host, "Budi");
    join(server, friend, "AAAAAA", "Sari");
    send(server, friend, { type: "setReady", ready: true });

    send(server, friend, { type: "updateProfile", name: "  Sari   Ayu ", look: { top: "koko" } });
    const member = lastLobby(host).members[1];
    expect(member?.name).toBe("Sari Ayu");
    expect(member?.look).toEqual({ top: "koko" });
    expect(member?.ready).toBe(true);

    send(server, friend, { type: "updateProfile", name: "", look: {} });
    expect(lastLobby(host).members[1]?.name).toBe("Pemain 2");
  });

  it("moves the host to the lowest slot and reuses freed slots", () => {
    const server = new RoomServer(steppingRandom());
    const [a, b, c, d] = [fakeClient(1), fakeClient(2), fakeClient(3), fakeClient(4)];
    create(server, a, "A");
    join(server, b, "AAAAAA", "B");
    join(server, c, "AAAAAA", "C");

    send(server, a, { type: "leaveRoom" });
    expect(lastLobby(b).hostSlot).toBe(1);

    send(server, b, { type: "leaveRoom" });
    expect(b.inbox.at(-1)).toEqual({ type: "left" });
    expect(lastLobby(c).hostSlot).toBe(2);

    join(server, d, "AAAAAA", "D");
    expect(d.inbox[0]).toMatchObject({ type: "joined", code: "AAAAAA", slot: 0 });
    expect(lastLobby(c).members.map((member) => member.slot)).toEqual([0, 2]);
  });

  it("deletes a room as soon as its last member leaves", () => {
    const server = new RoomServer(steppingRandom());
    const host = fakeClient(1);
    create(server, host, "Budi");
    expect(server.roomCount).toBe(1);
    send(server, host, { type: "leaveRoom" });
    expect(server.roomCount).toBe(0);
  });

  it("refuses a ninth player, unknown codes, old clients, and double joins", () => {
    const server = new RoomServer(steppingRandom());
    const players = Array.from({ length: 9 }, (_, index) => fakeClient(index + 1));
    create(server, players[0]!, "Host");
    for (const player of players.slice(1)) {
      join(server, player, "AAAAAA", "Teman");
    }
    expect(lastError(players[8]!)).toBe("roomFull");
    expect(lastLobby(players[0]!).members).toHaveLength(8);

    const stranger = fakeClient(20);
    join(server, stranger, "ZZZZZZ", "Asing");
    expect(lastError(stranger)).toBe("roomNotFound");
    send(server, stranger, { type: "createRoom", version: PROTOCOL_VERSION + 1, name: "Lama", look: {} });
    expect(lastError(stranger)).toBe("versionMismatch");

    create(server, players[0]!, "Lagi");
    expect(lastError(players[0]!)).toBe("alreadyInRoom");
  });

  it("answers broken messages with an error instead of throwing", () => {
    const server = new RoomServer(steppingRandom());
    const client = fakeClient(1);
    server.handleMessage(client, "{ini bukan json");
    expect(lastError(client)).toBe("badMessage");
    send(server, client, { type: "setReady", ready: true });
    expect(lastError(client)).toBe("notInRoom");
  });

  it("answers a ping with the same clock time, inside a room or not", () => {
    const server = new RoomServer(steppingRandom());
    const client = fakeClient(1);
    send(server, client, { type: "ping", sentAt: 5012.4 });
    expect(client.inbox.at(-1)).toEqual({ type: "pong", sentAt: 5012.4 });
    create(server, client, "Budi");
    send(server, client, { type: "ping", sentAt: 7000 });
    expect(client.inbox.at(-1)).toEqual({ type: "pong", sentAt: 7000 });
  });

  it("gives empty names a slot-based fallback", () => {
    const server = new RoomServer(steppingRandom());
    const host = fakeClient(1);
    create(server, host, "   ");
    expect(lastLobby(host).members[0]?.name).toBe("Pemain 1");
  });
});
