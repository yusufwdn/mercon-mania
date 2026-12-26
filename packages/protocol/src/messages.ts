import type { RoomSettings } from "./settings";

// Bentuk pesan antara klien (browser) dan server room, dikirim sebagai JSON lewat
// WebSocket. Satu pesan = satu objek dengan isian `type`.
//
//   klien -> server: ClientMessage   (dibaca server dengan parseClientMessage)
//   server -> klien: ServerMessage   (dibaca klien dengan parseServerMessage)
//
// Alur lobby (v0.5 langkah 1):
//
//   klien A                     server                      klien B
//   createRoom  ------------->  room KTPB, A = slot 0
//               <-------------  joined { code, slot 0 }
//               <-------------  lobby { ... }
//                                                <-------  joinRoom KTPB
//                               B = slot 1       ------->  joined { code, slot 1 }
//               <-------------  lobby { ... }    ------->  lobby { ... }
//   setReady    ------------->  ...              ------->  lobby (semua klien)

/**
 * Versi protokol. Dinaikkan setiap kali bentuk pesan berubah, supaya klien lama yang
 * masih terbuka di browser ditolak dengan pesan jelas, bukan rusak diam-diam.
 */
export const PROTOCOL_VERSION = 1;

/** Jumlah pemain paling banyak dalam satu room, sama dengan jumlah titik muncul. */
export const MAX_ROOM_PLAYERS = 8;

/** Batas ukuran satu pesan dari klien, dalam byte. Pesan lebih besar ditolak server. */
export const MAX_CLIENT_MESSAGE_BYTES = 4096;

/** Pesan dari klien ke server. */
export type ClientMessage =
  | { type: "createRoom"; version: number; name: string; look: unknown }
  | { type: "joinRoom"; version: number; code: string; name: string; look: unknown }
  | { type: "setReady"; ready: boolean }
  | { type: "updateSettings"; settings: RoomSettings }
  | { type: "leaveRoom" };

/**
 * Satu anggota room di lobby.
 * - slot: nomor slot 0-7, nanti jadi id pemain di ronde (warna dan titik muncul).
 * - name: nama yang sudah dibersihkan server (sanitizeName).
 * - look: baju pilihan pemain. Server tidak memeriksa isinya selain ukuran; klien
 *   memeriksanya dengan parseLook dan memakai baju bawaan kalau tidak valid.
 */
export interface LobbyMember {
  slot: number;
  name: string;
  look: unknown;
  ready: boolean;
}

/** Keadaan lobby satu room, dikirim ulang utuh ke semua anggota setiap kali berubah. */
export interface LobbyState {
  code: string;
  hostSlot: number;
  settings: RoomSettings;
  members: LobbyMember[];
}

/**
 * Alasan permintaan klien ditolak:
 * - badMessage: pesan rusak atau bentuknya salah.
 * - versionMismatch: versi klien beda dengan server (muat ulang halaman).
 * - roomNotFound, roomFull: kode room tidak ada, atau sudah 8 pemain.
 * - notHost: hanya host yang boleh mengubah pengaturan.
 * - notInRoom, alreadyInRoom: pesan tidak cocok dengan keadaan koneksi.
 */
export type ErrorCode =
  | "badMessage"
  | "versionMismatch"
  | "roomNotFound"
  | "roomFull"
  | "notHost"
  | "notInRoom"
  | "alreadyInRoom";

/** Pesan dari server ke klien. */
export type ServerMessage =
  | { type: "joined"; code: string; slot: number }
  | { type: "lobby"; lobby: LobbyState }
  | { type: "left" }
  | { type: "error"; error: ErrorCode };
