import {
  createSeries,
  recordRound,
  seriesChampion,
  type Direction,
  type SeriesState,
} from "@mercon-mania/game";
import {
  DEFAULT_ROOM_SETTINGS,
  matchConfigForRoom,
  MAX_ROOM_PLAYERS,
  sanitizeName,
  type ErrorCode,
  type LobbyState,
  type RoomSettings,
  type ServerMessage,
} from "@mercon-mania/protocol";
import { RoomMatch, type SeatSetup } from "./RoomMatch";

/**
 * Jeda antara ronde selesai dan ronde berikutnya (atau kembali ke lobby). Cukup untuk
 * melihat animasi gosong (klien menunggu 1,5 detik) lalu membaca layar hasil.
 */
export const ROUND_GAP_MS = 8000;
/** Seed ronde paling besar, sama dengan batas seed di web. */
const MAX_SEED = 2147483647;

/**
 * Satu koneksi klien, dilihat dari logika room. Dibuat main.ts untuk setiap WebSocket,
 * dan dibuat test sebagai objek palsu yang mencatat pesan. Dengan antarmuka ini Room dan
 * RoomServer tidak tahu apa-apa tentang library ws, jadi bisa dites tanpa jaringan.
 */
export interface ClientConnection {
  readonly id: number;
  send(message: ServerMessage): void;
}

/** Anggota room: koneksinya, data dari pesan join, dan status siap di lobby. */
interface Member {
  client: ClientConnection;
  slot: number;
  name: string;
  look: unknown;
  ready: boolean;
}

/**
 * Satu room: daftar anggota per slot, host, dan pengaturan ronde.
 * Dibuat dan dihapus oleh RoomServer. Room hanya mengubah datanya sendiri dan mengirim
 * keadaan lobby terbaru ke semua anggota (broadcastLobby); memeriksa siapa boleh apa
 * (misalnya hanya host yang boleh mengubah pengaturan) juga dilakukan di sini.
 *
 * Slot = nomor pemain di ronde nanti (warna baju dan titik muncul). Anggota baru mengisi
 * slot kosong terkecil, jadi kalau P2 keluar, orang berikutnya menjadi P2.
 *
 * Alur room:
 *   lobby --host Mulai--> ronde --selesai--> jeda ROUND_GAP_MS --> ronde berikutnya
 *     ^                                          |
 *     +------------- sudah ada juara ------------+
 * Selama bermain (playing), anggota baru ditolak dan anggota yang keluar diganti bot.
 */
export class Room {
  readonly code: string;
  private readonly members = new Map<number, Member>();
  private hostSlot = 0;
  private settings: RoomSettings = { ...DEFAULT_ROOM_SETTINGS };
  private readonly random: () => number;
  /** Skor rangkaian yang sedang dimainkan, null di lobby. */
  private series: SeriesState | null = null;
  private match: RoomMatch | null = null;
  /** Waktu ronde berikutnya dimulai (atau kembali ke lobby), null selama ronde berjalan. */
  private nextStepAtMs: number | null = null;
  /**
   * Slot lobby untuk setiap playerId, ditetapkan sekali di awal rangkaian (indeks =
   * playerId, null = bot). Disimpan supaya skor tetap milik orang yang sama walau ada
   * anggota yang keluar di tengah rangkaian.
   */
  private slotByPlayerId: (number | null)[] = [];

  /** `random` dipakai untuk seed ronde; test memberi angka tetap. */
  constructor(code: string, random: () => number) {
    this.code = code;
    this.random = random;
  }

  get isEmpty(): boolean {
    return this.members.size === 0;
  }

  /** Rangkaian ronde sedang berjalan. */
  get isPlaying(): boolean {
    return this.series !== null;
  }

  /**
   * Memasukkan klien ke slot kosong terkecil. Nama dibersihkan dengan sanitizeName;
   * nama kosong menjadi "Pemain <slot+1>". Anggota pertama menjadi host.
   * Output: nomor slot, atau null kalau room sudah penuh.
   */
  addMember(client: ClientConnection, rawName: string, look: unknown): number | null {
    const slot = this.findFreeSlot();
    if (slot === null) {
      return null;
    }
    const name = sanitizeName(rawName, `Pemain ${slot + 1}`);
    if (this.members.size === 0) {
      this.hostSlot = slot;
    }
    this.members.set(slot, { client, slot, name, look, ready: false });
    return slot;
  }

  /**
   * Mengeluarkan klien dari room. Kalau yang keluar host, peran host pindah ke anggota
   * dengan slot terkecil (keputusan v0.5 4A). Tidak melakukan apa-apa kalau klien bukan
   * anggota.
   */
  removeMember(clientId: number): void {
    const member = this.findMember(clientId);
    if (member === undefined) {
      return;
    }
    this.members.delete(member.slot);
    this.match?.replaceWithBot(clientId);
    if (member.slot === this.hostSlot) {
      const nextHost = Math.min(...this.members.keys());
      this.hostSlot = Number.isFinite(nextHost) ? nextHost : 0;
    }
  }

  /** Mengubah status siap satu anggota. Output false kalau klien bukan anggota. */
  setReady(clientId: number, ready: boolean): boolean {
    const member = this.findMember(clientId);
    if (member === undefined) {
      return false;
    }
    member.ready = ready;
    return true;
  }

  /**
   * Mengganti nama dan baju anggota di lobby (tombol Ganti baju dan kolom nama di lobby).
   * Nama dibersihkan seperti saat masuk room. Status siap tidak diubah: baju tidak
   * memengaruhi permainan. Dipanggil RoomServer, yang sudah menolak perubahan selama
   * room bermain (nama di HUD dan baju di arena dibaca sekali di awal rangkaian).
   * Output false kalau klien bukan anggota.
   */
  updateProfile(clientId: number, rawName: string, look: unknown): boolean {
    const member = this.findMember(clientId);
    if (member === undefined) {
      return false;
    }
    member.name = sanitizeName(rawName, `Pemain ${member.slot + 1}`);
    member.look = look;
    return true;
  }

  /**
   * Mengganti pengaturan ronde. Hanya host yang boleh. Semua status siap dikosongkan,
   * supaya tidak ada yang "sudah siap" untuk pengaturan yang belum ia lihat.
   * Output false kalau pengirimnya bukan host.
   */
  updateSettings(clientId: number, settings: RoomSettings): boolean {
    const member = this.findMember(clientId);
    if (member === undefined || member.slot !== this.hostSlot) {
      return false;
    }
    this.settings = { ...settings };
    for (const other of this.members.values()) {
      other.ready = false;
    }
    return true;
  }

  /**
   * Host menekan Mulai. Syarat: pengirimnya host, room belum bermain, semua anggota lain
   * sudah siap, dan ada minimal 2 manusia kalau slot kosong tidak diisi bot.
   * Output: null kalau rangkaian dimulai, atau alasan penolakan.
   */
  startSeries(clientId: number): ErrorCode | null {
    const member = this.findMember(clientId);
    if (member === undefined || member.slot !== this.hostSlot) {
      return "notHost";
    }
    if (this.isPlaying) {
      return "roundInProgress";
    }
    const others = [...this.members.values()].filter((other) => other.slot !== this.hostSlot);
    if (others.some((other) => !other.ready)) {
      return "notReady";
    }
    if (!this.settings.fillWithBots && this.members.size < 2) {
      return "notEnoughPlayers";
    }
    this.slotByPlayerId = this.planSeats();
    this.series = createSeries(this.settings.totalRounds, this.slotByPlayerId.length);
    this.broadcastLobby();
    this.startMatch();
    return null;
  }

  /** Meneruskan input bernomor pemain ke ronde yang sedang berjalan. */
  handleInput(clientId: number, seq: number, move: Direction | null, bomb: boolean): void {
    this.match?.pushInput(clientId, seq, move, bomb);
  }

  /**
   * Dipanggil RoomServer berkali-kali per detik. Memajukan ronde, mencatat skor saat ronde
   * selesai, dan setelah jeda memulai ronde berikutnya atau kembali ke lobby.
   */
  advance(nowMs: number): void {
    if (this.match === null || this.series === null) {
      return;
    }
    const result = this.match.advance(nowMs);
    if (result !== null) {
      this.series = recordRound(this.series, result);
      this.nextStepAtMs = nowMs + ROUND_GAP_MS;
      this.broadcast({ type: "roundOver", series: this.series, secondsUntilNext: ROUND_GAP_MS / 1000 });
      return;
    }
    if (this.nextStepAtMs !== null && nowMs >= this.nextStepAtMs) {
      this.nextStepAtMs = null;
      if (seriesChampion(this.series) === null) {
        this.startMatch();
      } else {
        this.endSeries();
      }
    }
  }

  /** Keadaan lobby untuk dikirim ke klien, anggota urut slot. */
  toLobbyState(): LobbyState {
    const members = [...this.members.values()]
      .sort((a, b) => a.slot - b.slot)
      .map((member) => ({ slot: member.slot, name: member.name, look: member.look, ready: member.ready }));
    return {
      code: this.code,
      hostSlot: this.hostSlot,
      settings: { ...this.settings },
      members,
      playing: this.isPlaying,
    };
  }

  /** Mengirim keadaan lobby terbaru ke semua anggota. Dipanggil RoomServer setiap kali room berubah. */
  broadcastLobby(): void {
    this.broadcast({ type: "lobby", lobby: this.toLobbyState() });
  }

  private broadcast(message: ServerMessage): void {
    for (const member of this.members.values()) {
      member.client.send(message);
    }
  }

  /**
   * Pembagian playerId untuk satu rangkaian. Dengan bot: playerId = slot, slot kosong
   * menjadi bot (8 pemain). Tanpa bot: anggota diberi playerId 0, 1, 2, ... urut slot,
   * karena titik muncul diambil dari depan.
   * Contoh tanpa bot, anggota di slot 0 dan 3 -> [0, 3] (P1 = slot 0, P2 = slot 3).
   */
  private planSeats(): (number | null)[] {
    if (this.settings.fillWithBots) {
      return Array.from({ length: MAX_ROOM_PLAYERS }, (_, slot) => (this.members.has(slot) ? slot : null));
    }
    return [...this.members.keys()].sort((a, b) => a - b);
  }

  /**
   * Membuat ronde baru dengan seed acak dan mengumumkannya. Anggota yang keluar di tengah
   * rangkaian tidak ikut ronde berikutnya; kursinya diisi bot kalau slot kosong diisi bot.
   * Kalau tidak ada bot dan tinggal 1 manusia, rangkaian dihentikan.
   */
  private startMatch(): void {
    if (this.series === null) {
      return;
    }
    if (!this.settings.fillWithBots && this.members.size < 2) {
      this.endSeries();
      return;
    }
    const seed = Math.floor(this.random() * MAX_SEED);
    const seats = this.buildSeats();
    const config = matchConfigForRoom(this.settings, seed, seats.length);
    this.match = new RoomMatch(config, seed, seats, this.settings.botDifficulty);
    this.match.announceStart(this.series);
  }

  /**
   * Kursi untuk ronde baru dari pembagian playerId rangkaian ini. Anggota yang sudah
   * keluar (slotnya kosong) digantikan bot dengan nama "Bot N". Selama bermain tidak ada
   * anggota baru, jadi slot yang terisi pasti milik orang yang sama sejak awal rangkaian.
   */
  private buildSeats(): SeatSetup[] {
    return this.slotByPlayerId.map((slot, playerId) => {
      const member = slot === null ? undefined : this.members.get(slot);
      return member === undefined
        ? { playerId, name: `Bot ${playerId + 1}`, look: null, client: null }
        : { playerId, name: member.name, look: member.look, client: member.client };
    });
  }

  /** Rangkaian selesai: kembali ke lobby, semua status siap dikosongkan. */
  private endSeries(): void {
    this.series = null;
    this.match = null;
    this.nextStepAtMs = null;
    for (const member of this.members.values()) {
      member.ready = false;
    }
    this.broadcastLobby();
  }

  private findMember(clientId: number): Member | undefined {
    return [...this.members.values()].find((member) => member.client.id === clientId);
  }

  private findFreeSlot(): number | null {
    for (let slot = 0; slot < MAX_ROOM_PLAYERS; slot++) {
      if (!this.members.has(slot)) {
        return slot;
      }
    }
    return null;
  }
}
