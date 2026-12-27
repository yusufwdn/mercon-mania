import type { Direction, GameEvent, SeriesState } from "@mercon-mania/game";
import {
  MAX_CLIENT_MESSAGE_BYTES,
  MAX_ROOM_PLAYERS,
  MAX_SEAT_TOKEN_LENGTH,
  type ClientMessage,
  type ErrorCode,
  type LobbyMember,
  type LobbyState,
  type RoundPlayer,
  type SeatControl,
  type ServerMessage,
} from "./messages";
import { parseRoomSettings } from "./settings";
import type { Snapshot } from "./snapshot";

// Membaca pesan JSON dari jaringan menjadi tipe yang pasti benar. Data dari jaringan
// tidak bisa dipercaya: bisa rusak, dari versi lama, atau sengaja dibuat aneh. Setiap
// isian diperiksa satu per satu; pesan yang salah bentuk menghasilkan null, bukan Error,
// supaya server tidak pernah crash karena satu pesan.

/** Panjang mentah nama paling banyak sebelum dibersihkan. Nama lebih panjang ditolak. */
const MAX_RAW_NAME_LENGTH = 64;
/** Ukuran data baju paling besar (JSON), supaya satu pemain tidak bisa mengirim data raksasa ke semua anggota room. */
const MAX_LOOK_BYTES = 512;

const ERROR_CODES: readonly ErrorCode[] = [
  "badMessage",
  "versionMismatch",
  "roomNotFound",
  "roomFull",
  "notHost",
  "notInRoom",
  "alreadyInRoom",
  "notReady",
  "notEnoughPlayers",
  "roundInProgress",
  "seatExpired",
];

const SEAT_CONTROLS: readonly SeatControl[] = ["human", "away", "bot"];

const DIRECTIONS: readonly Direction[] = ["up", "down", "left", "right"];

/**
 * Pesan klien dari teks mentah, atau null kalau rusak atau bentuknya salah.
 * Dipanggil server untuk setiap pesan WebSocket yang masuk.
 * Contoh: '{"type":"setReady","ready":true}' -> { type: "setReady", ready: true };
 * '{"type":"setReady"}' -> null.
 */
export function parseClientMessage(raw: string): ClientMessage | null {
  if (raw.length > MAX_CLIENT_MESSAGE_BYTES) {
    return null;
  }
  const data = parseJsonObject(raw);
  if (data === null) {
    return null;
  }
  switch (data["type"]) {
    case "createRoom": {
      const version = data["version"];
      const name = readName(data["name"]);
      const look = readLook(data["look"]);
      if (typeof version !== "number" || name === null || look === undefined) {
        return null;
      }
      return { type: "createRoom", version, name, look };
    }
    case "rejoinRoom": {
      const version = data["version"];
      const code = data["code"];
      const token = data["token"];
      if (typeof version !== "number" || typeof code !== "string" || !isSeatToken(token)) {
        return null;
      }
      return { type: "rejoinRoom", version, code, token };
    }
    case "joinRoom": {
      const version = data["version"];
      const code = data["code"];
      const name = readName(data["name"]);
      const look = readLook(data["look"]);
      if (typeof version !== "number" || typeof code !== "string" || name === null || look === undefined) {
        return null;
      }
      return { type: "joinRoom", version, code, name, look };
    }
    case "setReady":
      return typeof data["ready"] === "boolean" ? { type: "setReady", ready: data["ready"] } : null;
    case "updateProfile": {
      const name = readName(data["name"]);
      const look = readLook(data["look"]);
      return name === null || look === undefined ? null : { type: "updateProfile", name, look };
    }
    case "updateSettings":
      return typeof data["settings"] === "object" && data["settings"] !== null
        ? { type: "updateSettings", settings: parseRoomSettings(data["settings"]) }
        : null;
    case "startRound":
      return { type: "startRound" };
    case "input": {
      const move = data["move"] === null ? null : DIRECTIONS.find((direction) => direction === data["move"]);
      const seq = data["seq"];
      if (move === undefined || typeof data["bomb"] !== "boolean" || !isSequenceNumber(seq)) {
        return null;
      }
      return { type: "input", seq, move, bomb: data["bomb"] };
    }
    case "leaveRoom":
      return { type: "leaveRoom" };
    case "ping":
      return isClockTime(data["sentAt"]) ? { type: "ping", sentAt: data["sentAt"] } : null;
    default:
      return null;
  }
}

/**
 * Pesan server dari teks mentah, atau null kalau rusak. Dipanggil klien.
 *
 * Pemeriksaannya lebih ringan dari parseClientMessage karena server milik sendiri: lobby
 * diperiksa lengkap, tetapi snapshot dan event hanya diperiksa kerangkanya (tick, peta,
 * daftar pemain). Memeriksa setiap isian GameState satu per satu akan menggandakan
 * semua tipe game di sini, untuk melindungi dari server yang memang dipercaya.
 */
export function parseServerMessage(raw: string): ServerMessage | null {
  const data = parseJsonObject(raw);
  if (data === null) {
    return null;
  }
  switch (data["type"]) {
    case "joined":
      return typeof data["code"] === "string" && isSlot(data["slot"]) && isSeatToken(data["token"])
        ? { type: "joined", code: data["code"], slot: data["slot"], token: data["token"] }
        : null;
    case "lobby": {
      const lobby = readLobby(data["lobby"]);
      return lobby === null ? null : { type: "lobby", lobby };
    }
    case "left":
      return { type: "left" };
    case "error": {
      const error = ERROR_CODES.find((code) => code === data["error"]);
      return error === undefined ? null : { type: "error", error };
    }
    case "roundStarted":
      return readRoundStarted(data);
    case "snapshot": {
      const snapshot = readSnapshot(data["snapshot"]);
      const events = data["events"];
      const ack = data["ack"];
      return snapshot === null || !isEventList(events) || !isSequenceNumber(ack)
        ? null
        : { type: "snapshot", snapshot, events, ack };
    }
    case "roundOver": {
      const series = readSeries(data["series"]);
      const seconds = data["secondsUntilNext"];
      return series === null || typeof seconds !== "number"
        ? null
        : { type: "roundOver", series, secondsUntilNext: seconds };
    }
    case "pong":
      return isClockTime(data["sentAt"]) ? { type: "pong", sentAt: data["sentAt"] } : null;
    case "seatControl": {
      const control = SEAT_CONTROLS.find((candidate) => candidate === data["control"]);
      return isSlot(data["playerId"]) && control !== undefined
        ? { type: "seatControl", playerId: data["playerId"], control }
        : null;
    }
    default:
      return null;
  }
}

function readRoundStarted(data: Record<string, unknown>): ServerMessage | null {
  const snapshot = readSnapshot(data["snapshot"]);
  const series = readSeries(data["series"]);
  const players = data["players"];
  if (
    snapshot === null ||
    series === null ||
    typeof data["seed"] !== "number" ||
    !isSlot(data["you"]) ||
    !Array.isArray(players)
  ) {
    return null;
  }
  const parsed = players.map(readRoundPlayer);
  if (parsed.some((player) => player === null)) {
    return null;
  }
  return {
    type: "roundStarted",
    seed: data["seed"],
    you: data["you"],
    series,
    snapshot,
    players: parsed.filter((player): player is RoundPlayer => player !== null),
  };
}

function readRoundPlayer(value: unknown): RoundPlayer | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const data = value as Record<string, unknown>;
  const control = SEAT_CONTROLS.find((candidate) => candidate === data["control"]);
  if (!isSlot(data["playerId"]) || typeof data["name"] !== "string" || control === undefined) {
    return null;
  }
  return { playerId: data["playerId"], name: data["name"], look: data["look"], control };
}

/**
 * Kerangka snapshot: tick, daftar pemain, mercon, api, dan peta dengan string petak yang
 * panjangnya cocok dengan ukuran peta. Isian lain dipercaya (lihat parseServerMessage).
 */
function readSnapshot(value: unknown): Snapshot | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const data = value as Record<string, unknown>;
  const map = data["map"];
  if (
    typeof data["tick"] !== "number" ||
    !Array.isArray(data["players"]) ||
    !Array.isArray(data["bombs"]) ||
    !Array.isArray(data["flames"]) ||
    typeof map !== "object" ||
    map === null
  ) {
    return null;
  }
  const mapData = map as Record<string, unknown>;
  const width = mapData["width"];
  const height = mapData["height"];
  const tiles = mapData["tiles"];
  if (typeof width !== "number" || typeof height !== "number" || typeof tiles !== "string") {
    return null;
  }
  return tiles.length === width * height ? (value as Snapshot) : null;
}

function readSeries(value: unknown): SeriesState | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const data = value as Record<string, unknown>;
  const wins = data["wins"];
  if (
    typeof data["totalRounds"] !== "number" ||
    typeof data["roundsPlayed"] !== "number" ||
    !Array.isArray(wins) ||
    !wins.every((count) => typeof count === "number")
  ) {
    return null;
  }
  return { totalRounds: data["totalRounds"], roundsPlayed: data["roundsPlayed"], wins: wins as number[] };
}

/** Daftar event: setiap isinya objek dengan isian `type` berupa string. */
function isEventList(value: unknown): value is GameEvent[] {
  return (
    Array.isArray(value) &&
    value.every((event) => typeof event === "object" && event !== null && typeof event.type === "string")
  );
}

/** JSON.parse yang tidak melempar: objek biasa, atau null untuk teks rusak, array, atau nilai lain. */
function parseJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Nama mentah (belum dibersihkan), atau null kalau bukan string atau terlalu panjang. */
function readName(value: unknown): string | null {
  return typeof value === "string" && value.length <= MAX_RAW_NAME_LENGTH ? value : null;
}

/**
 * Data baju: objek biasa yang JSON-nya tidak lebih dari MAX_LOOK_BYTES. Output undefined
 * kalau tidak memenuhi (null tetap dianggap salah, karena klien selalu mengirim baju).
 */
function readLook(value: unknown): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  return JSON.stringify(value).length <= MAX_LOOK_BYTES ? value : undefined;
}

/** Nomor urut input: bilangan bulat 0 atau lebih, masih dalam batas angka aman JavaScript. */
function isSequenceNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/**
 * Jam klien untuk ping: angka biasa 0 atau lebih. Boleh pecahan, karena performance.now()
 * memberi milidetik dengan angka di belakang koma (misalnya 5012.4).
 */
function isClockTime(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/** Token kursi: teks tidak kosong, paling panjang MAX_SEAT_TOKEN_LENGTH. */
function isSeatToken(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_SEAT_TOKEN_LENGTH;
}

function isSlot(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < MAX_ROOM_PLAYERS;
}

/** Keadaan lobby dari pesan server, atau null kalau bentuknya salah. */
function readLobby(value: unknown): LobbyState | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const data = value as Record<string, unknown>;
  const members = data["members"];
  if (
    typeof data["code"] !== "string" ||
    !isSlot(data["hostSlot"]) ||
    !Array.isArray(members) ||
    typeof data["playing"] !== "boolean"
  ) {
    return null;
  }
  const parsed = members.map(readMember);
  if (parsed.some((member) => member === null)) {
    return null;
  }
  return {
    code: data["code"],
    hostSlot: data["hostSlot"],
    settings: parseRoomSettings(data["settings"]),
    members: parsed.filter((member): member is LobbyMember => member !== null),
    playing: data["playing"],
  };
}

function readMember(value: unknown): LobbyMember | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const data = value as Record<string, unknown>;
  if (
    !isSlot(data["slot"]) ||
    typeof data["name"] !== "string" ||
    typeof data["ready"] !== "boolean" ||
    typeof data["connected"] !== "boolean"
  ) {
    return null;
  }
  return {
    slot: data["slot"],
    name: data["name"],
    look: data["look"],
    ready: data["ready"],
    connected: data["connected"],
  };
}
