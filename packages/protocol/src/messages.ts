import type { Direction, GameEvent, SeriesState } from "@mercon-mania/game";
import type { RoomSettings } from "./settings";
import type { Snapshot } from "./snapshot";

// Bentuk pesan antara klien (browser) dan server room, dikirim sebagai JSON lewat
// WebSocket. Satu pesan = satu objek dengan isian `type`. Pesan server dikompres dalam
// satu aliran per koneksi dan dikirim sebagai frame biner (format kawat di wire.ts).
//
//   klien -> server: ClientMessage   (dibaca server dengan parseClientMessage)
//   server -> klien: ServerMessage   (dibaca klien dengan parseServerMessage)
//
// Alur lobby (v0.5 langkah 1):
//
//   klien A                     server                      klien B
//   createRoom  ------------->  room KTPB7X, A = slot 0
//               <-------------  joined { code, slot 0 }
//               <-------------  lobby { ... }
//                                                <-------  joinRoom KTPB7X
//                               B = slot 1       ------->  joined { code, slot 1 }
//               <-------------  lobby { ... }    ------->  lobby { ... }
//   setReady    ------------->  ...              ------->  lobby (semua klien)
//   updateProfile ----------->  nama/baju baru   ------->  lobby (semua klien)
//
// Alur ronde (v0.5 langkah 2):
//
//   host: startRound  ------->  lobby { playing: true } + roundStarted ke semua
//   setiap klien: input #seq ->  satu per tick klien (60 per detik), diantre server dan
//                                dipakai satu per tick server, urut nomornya
//                     <-------  snapshot + event + ack, setiap 3 tick (20 kali per detik)
//                               ack = nomor input terakhir penerima yang sudah dipakai
//
// Prediksi gerak (v0.5 langkah 3): klien langsung menggerakkan karakternya sendiri dengan
// stepPlayerMovement. Saat snapshot tiba, posisi dari server diambil lalu input yang
// nomornya lebih besar dari ack dijalankan ulang di atasnya (Predictor.ts di web).
//                     <-------  roundOver (skor) saat ronde selesai
//                               8 detik kemudian: roundStarted berikutnya, atau
//                     <-------  lobby { playing: false } kalau sudah ada juara
//
// Ping (v0.5 langkah 3b): selama koneksi terbuka, klien mengirim ping setiap 2 detik
// berisi jamnya sendiri. Server langsung membalas pong dengan angka yang sama, tanpa
// melihat room. Waktu bolak-balik = jam klien saat pong tiba - sentAt.
//
//   ping { sentAt: 5000 } --->  (tidak diubah)
//                     <-------  pong { sentAt: 5000 }      tiba 5048 -> ping 48 ms
//
// Sambung ulang (v0.5 langkah 4): joined membawa token rahasia milik kursi itu. Koneksi
// yang putus tidak langsung dikeluarkan: anggotanya ditandai terputus dan kursinya
// dipegang bot. Klien menyambung lagi dengan token itu.
//
//   klien (koneksi baru)        server
//   rejoinRoom { code, token } ->  token cocok: kursi kembali ke klien ini
//                     <-------  joined { code, slot, token }
//                     <-------  lobby { ... }
//                     <-------  roundStarted (snapshot sekarang), kalau sedang bermain
//                     <-------  roundOver, kalau sedang jeda antar ronde
//   token tidak dikenal  <----  error seatExpired
// Perubahan kursi selama ronde (terputus, kembali, keluar) diumumkan ke semua dengan
// seatControl.

/**
 * Versi protokol. Dinaikkan setiap kali bentuk pesan berubah, supaya klien lama yang
 * masih terbuka di browser ditolak dengan pesan jelas, bukan rusak diam-diam.
 */
export const PROTOCOL_VERSION = 7;

/** Jumlah pemain paling banyak dalam satu room, sama dengan jumlah titik muncul. */
export const MAX_ROOM_PLAYERS = 8;

/** Batas ukuran satu pesan dari klien, dalam byte. Pesan lebih besar ditolak server. */
export const MAX_CLIENT_MESSAGE_BYTES = 4096;

/** Panjang token kursi paling panjang yang diterima. Token buatan server 32 karakter. */
export const MAX_SEAT_TOKEN_LENGTH = 64;

/**
 * Siapa yang menggerakkan satu kursi di ronde:
 * - human: pemiliknya sendiri.
 * - away: pemiliknya terputus, bot memegang sementara sampai ia kembali.
 * - bot: bot. Slot kosong, atau anggota yang sudah keluar.
 */
export type SeatControl = "human" | "away" | "bot";

/** Pesan dari klien ke server. */
export type ClientMessage =
  | { type: "createRoom"; version: number; name: string; look: unknown }
  | { type: "joinRoom"; version: number; code: string; name: string; look: unknown }
  /** Masuk lagi ke kursi lama setelah koneksi putus. token dari pesan joined sebelumnya. */
  | { type: "rejoinRoom"; version: number; code: string; token: string }
  | { type: "setReady"; ready: boolean }
  | { type: "updateProfile"; name: string; look: unknown }
  | { type: "updateSettings"; settings: RoomSettings }
  | { type: "startRound" }
  | { type: "input"; seq: number; move: Direction | null; bomb: boolean }
  | { type: "leaveRoom" }
  /** sentAt: jam klien (ms, performance.now()) saat ping dikirim, dikembalikan apa adanya. */
  | { type: "ping"; sentAt: number };

/**
 * Satu anggota room di lobby.
 * - slot: nomor slot 0-7, nanti jadi id pemain di ronde (warna dan titik muncul).
 * - name: nama yang sudah dibersihkan server (sanitizeName).
 * - look: baju pilihan pemain. Server tidak memeriksa isinya selain ukuran; klien
 *   memeriksanya dengan parseLook dan memakai baju bawaan kalau tidak valid.
 * - connected: false selama koneksinya putus dan server menunggu ia kembali.
 */
export interface LobbyMember {
  slot: number;
  name: string;
  look: unknown;
  ready: boolean;
  connected: boolean;
}

/**
 * Keadaan lobby satu room, dikirim ulang utuh ke semua anggota setiap kali berubah.
 * playing true selama rangkaian ronde berjalan; saat itu room tidak menerima anggota baru.
 */
export interface LobbyState {
  code: string;
  hostSlot: number;
  settings: RoomSettings;
  members: LobbyMember[];
  playing: boolean;
}

/**
 * Satu pemain di ronde online.
 * - playerId: id di GameState. Sama dengan slot lobby kalau slot kosong diisi bot; kalau
 *   tidak, anggota diberi id 0, 1, 2, ... urut slot, karena titik muncul diambil dari depan.
 * - control: siapa yang menggerakkan kursi ini saat pesan dikirim (lihat SeatControl).
 */
export interface RoundPlayer {
  playerId: number;
  name: string;
  look: unknown;
  control: SeatControl;
}

/**
 * Alasan permintaan klien ditolak:
 * - badMessage: pesan rusak atau bentuknya salah.
 * - versionMismatch: versi klien beda dengan server (muat ulang halaman).
 * - roomNotFound, roomFull: kode room tidak ada, atau sudah 8 pemain.
 * - notHost: hanya host yang boleh mengubah pengaturan.
 * - notInRoom, alreadyInRoom: pesan tidak cocok dengan keadaan koneksi.
 * - notReady: host menekan Mulai sebelum semua anggota lain siap.
 * - notEnoughPlayers: hanya 1 manusia dan slot kosong tidak diisi bot.
 * - roundInProgress: room sedang bermain, belum bisa dimasuki.
 * - seatExpired: rejoinRoom gagal. Room sudah tidak ada, atau kursinya sudah dilepas
 *   karena terlalu lama terputus.
 */
export type ErrorCode =
  | "badMessage"
  | "versionMismatch"
  | "roomNotFound"
  | "roomFull"
  | "notHost"
  | "notInRoom"
  | "alreadyInRoom"
  | "notReady"
  | "notEnoughPlayers"
  | "roundInProgress"
  | "seatExpired";

/** Pesan dari server ke klien. */
export type ServerMessage =
  /** token: rahasia milik kursi ini, untuk rejoinRoom kalau koneksi putus. */
  | { type: "joined"; code: string; slot: number; token: string }
  | { type: "lobby"; lobby: LobbyState }
  | { type: "left" }
  | { type: "error"; error: ErrorCode }
  | {
      type: "roundStarted";
      seed: number;
      players: RoundPlayer[];
      /** playerId milik penerima pesan. */
      you: number;
      /** Skor sebelum ronde ini. */
      series: SeriesState;
      snapshot: Snapshot;
    }
  | {
      type: "snapshot";
      snapshot: Snapshot;
      events: GameEvent[];
      /** Nomor input terakhir milik penerima yang sudah dipakai server, 0 kalau belum ada (atau penerima bot). */
      ack: number;
    }
  | {
      type: "roundOver";
      /** Skor setelah ronde ini dicatat. */
      series: SeriesState;
      /** Detik sampai ronde berikutnya mulai, atau sampai kembali ke lobby kalau sudah ada juara. */
      secondsUntilNext: number;
    }
  /** Kursi playerId berganti pengendali di tengah ronde (terputus, kembali, atau keluar). */
  | { type: "seatControl"; playerId: number; control: SeatControl }
  /** Balasan ping, membawa sentAt yang sama persis dengan ping-nya. */
  | { type: "pong"; sentAt: number };
