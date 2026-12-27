// Pintu masuk package @mercon-mania/protocol: kontrak antara klien web dan server room.
// Berisi bentuk pesan, cara membacanya dengan aman, aturan nama dan kode room, dan
// pengaturan ronde yang dipakai bersama. Tidak bergantung pada browser maupun Node.
export {
  MAX_CLIENT_MESSAGE_BYTES,
  MAX_ROOM_PLAYERS,
  MAX_SEAT_TOKEN_LENGTH,
  PROTOCOL_VERSION,
  type ClientMessage,
  type ErrorCode,
  type LobbyMember,
  type LobbyState,
  type RoundPlayer,
  type SeatControl,
  type ServerMessage,
} from "./messages";
export {
  generateRoomCode,
  MAX_NAME_LENGTH,
  normalizeRoomCode,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  sanitizeName,
} from "./names";
export { parseClientMessage, parseServerMessage } from "./parse";
export { fromSnapshot, toSnapshot, type Snapshot, type SnapshotMap } from "./snapshot";
export { splitWireLines, WIRE_DELIMITER, type WireLines } from "./wire";
export {
  DEFAULT_ROOM_SETTINGS,
  DIFFICULTY_CHOICES,
  MAP_CHOICES,
  mapForRound,
  matchConfigForRoom,
  MODE_CHOICES,
  parseRoomSettings,
  pickFrom,
  POWER_UP_CHANCES,
  POWER_UP_CHOICES,
  ROUND_SECONDS_CHOICES,
  TOTAL_ROUNDS_CHOICES,
  type MapChoice,
  type PowerUpFrequency,
  type RoomSettings,
} from "./settings";
