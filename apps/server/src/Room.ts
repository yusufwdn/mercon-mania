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
 * Berapa lama kursi anggota yang terputus dipegang di lobby (keputusan langkah 4 3A).
 * Selama rangkaian ronde berjalan, kursi dipegang sampai rangkaian selesai, karena bot
 * yang memainkannya dan tidak ada orang lain yang bisa masuk.
 */
export const LOBBY_SEAT_HOLD_MS = 30_000;

/**
 * Satu koneksi klien, dilihat dari logika room. Dibuat main.ts untuk setiap WebSocket,
 * dan dibuat test sebagai objek palsu yang mencatat pesan. Dengan antarmuka ini Room dan
 * RoomServer tidak tahu apa-apa tentang library ws, jadi bisa dites tanpa jaringan.
 */
export interface ClientConnection {
  readonly id: number;
  send(message: ServerMessage): void;
}

/**
 * Anggota room: koneksinya, data dari pesan join, dan status siap di lobby.
 * - client: null selama koneksinya putus (anggota "terputus", kursinya dipegang).
 * - token: rahasia untuk masuk lagi ke kursi ini (rejoinMember).
 * - awayUntilMs: kapan kursi anggota terputus dilepas, null kalau dipegang sampai
 *   rangkaian selesai atau kalau anggota tersambung.
 */
interface Member {
  client: ClientConnection | null;
  token: string;
  slot: number;
  name: string;
  look: unknown;
  ready: boolean;
  awayUntilMs: number | null;
}

/** Hasil rejoinMember: slot yang kembali, dan koneksi lama yang digantikan (kalau masih tercatat). */
export interface RejoinResult {
  slot: number;
  token: string;
  replaced: ClientConnection | null;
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
 *
 * Keluar dan terputus dibedakan (langkah 4):
 * - keluar (removeMember): tombol Keluar atau Esc. Kursi langsung dilepas.
 * - terputus (disconnectMember): koneksi putus tanpa pamit. Kursi dipegang untuk
 *   pemiliknya, dan selama ronde bot memainkannya. Pemiliknya bisa kembali dengan token
 *   (rejoinMember). Kalau tidak kembali sampai batas waktunya, kursi dilepas di advance().
 *   Host yang terputus tetap host sampai kursinya dilepas (keputusan langkah 4 4A).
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
  /** Waktu dari advance() terakhir. Dipakai untuk batas waktu kursi anggota terputus. */
  private nowMs = 0;
  /**
   * Kapan rangkaian dihentikan karena semua anggota terputus, null kalau masih ada yang
   * tersambung. Diberi jeda yang sama dengan kursi lobby, supaya pemain yang main
   * sendirian dengan bot lalu menekan F5 tidak kehilangan rangkaiannya.
   */
  private abandonedUntilMs: number | null = null;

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
   * nama kosong menjadi "Pemain <slot+1>". Anggota pertama menjadi host. `token` dibuat
   * RoomServer dan dikirim ke klien di pesan joined.
   * Output: nomor slot, atau null kalau room sudah penuh.
   */
  addMember(client: ClientConnection, rawName: string, look: unknown, token: string): number | null {
    const slot = this.findFreeSlot();
    if (slot === null) {
      return null;
    }
    const name = sanitizeName(rawName, `Pemain ${slot + 1}`);
    if (this.members.size === 0) {
      this.hostSlot = slot;
    }
    this.members.set(slot, { client, token, slot, name, look, ready: false, awayUntilMs: null });
    return slot;
  }

  /**
   * Anggota keluar dengan sengaja (tombol Keluar atau Esc): kursinya langsung dilepas.
   * Tidak melakukan apa-apa kalau klien bukan anggota.
   */
  removeMember(clientId: number): void {
    const member = this.findMember(clientId);
    if (member !== undefined) {
      this.releaseSeat(member);
    }
  }

  /**
   * Koneksi anggota putus tanpa pamit. Anggota tetap di room dengan status terputus dan
   * status siapnya dilepas. Di tengah rangkaian, bot memegang kursinya sampai ia kembali;
   * di lobby, kursinya dipegang LOBBY_SEAT_HOLD_MS. Kalau semua anggota terputus di
   * tengah rangkaian dan tidak ada yang kembali dalam LOBBY_SEAT_HOLD_MS, rangkaian
   * dihentikan: tidak ada gunanya bot bermain tanpa penonton.
   */
  disconnectMember(clientId: number): void {
    const member = this.findMember(clientId);
    if (member === undefined) {
      return;
    }
    member.client = null;
    member.ready = false;
    if (!this.isPlaying) {
      member.awayUntilMs = this.nowMs + LOBBY_SEAT_HOLD_MS;
      return;
    }
    member.awayUntilMs = null;
    const playerId = this.playerIdOf(member.slot);
    if (playerId !== null) {
      this.match?.handToBot(playerId, "away");
    }
    if (this.connectedCount === 0) {
      this.abandonedUntilMs = this.nowMs + LOBBY_SEAT_HOLD_MS;
    }
  }

  /**
   * Klien masuk lagi ke kursi yang tokennya cocok. Kalau kursi itu masih tercatat punya
   * koneksi (koneksi lama belum ketahuan putus, atau tab yang sama dibuka dua kali),
   * koneksi lama digantikan dan dikembalikan supaya RoomServer bisa melepasnya. Di tengah
   * rangkaian, kursi di ronde dikembalikan dari bot ke klien ini.
   * Output: null kalau tidak ada kursi dengan token itu.
   * Pemanggil mengirim joined dan lobby dulu, baru sendRoundState().
   */
  rejoinMember(client: ClientConnection, token: string): RejoinResult | null {
    const member = [...this.members.values()].find((candidate) => candidate.token === token);
    if (member === undefined) {
      return null;
    }
    const replaced = member.client;
    member.client = client;
    member.awayUntilMs = null;
    this.abandonedUntilMs = null;
    const playerId = this.playerIdOf(member.slot);
    if (playerId !== null) {
      this.match?.restoreHuman(playerId, client);
    }
    return { slot: member.slot, token: member.token, replaced };
  }

  /**
   * Mengirim keadaan ronde ke anggota yang baru kembali: roundStarted dengan state
   * sekarang, dan roundOver kalau ronde sudah selesai dan room sedang menunggu ronde
   * berikutnya. Tidak mengirim apa-apa di lobby.
   */
  sendRoundState(client: ClientConnection): void {
    const member = this.findMember(client.id);
    const playerId = member === undefined ? null : this.playerIdOf(member.slot);
    if (this.match === null || this.series === null || playerId === null) {
      return;
    }
    this.match.sendStartTo(client, playerId, this.series);
    if (this.nextStepAtMs !== null) {
      const secondsUntilNext = Math.max(0, Math.ceil((this.nextStepAtMs - this.nowMs) / 1000));
      client.send({ type: "roundOver", series: this.series, secondsUntilNext });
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
   * Dipanggil RoomServer berkali-kali per detik. Melepas kursi anggota terputus yang
   * batas waktunya habis, lalu memajukan rangkaian ronde.
   */
  advance(nowMs: number): void {
    this.nowMs = nowMs;
    this.releaseExpiredSeats();
    if (this.abandonedUntilMs !== null && nowMs >= this.abandonedUntilMs) {
      this.endSeries();
    }
    this.advanceSeries(nowMs);
  }

  /**
   * Memajukan ronde, mencatat skor saat ronde selesai, dan setelah jeda memulai ronde
   * berikutnya atau kembali ke lobby.
   */
  private advanceSeries(nowMs: number): void {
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
      .map((member) => ({
        slot: member.slot,
        name: member.name,
        look: member.look,
        ready: member.ready,
        connected: member.client !== null,
      }));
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
      member.client?.send(message);
    }
  }

  /** Jumlah anggota yang koneksinya sedang tersambung. */
  private get connectedCount(): number {
    return [...this.members.values()].filter((member) => member.client !== null).length;
  }

  /** playerId anggota di slot itu pada rangkaian ini, atau null kalau tidak ikut. */
  private playerIdOf(slot: number): number | null {
    if (!this.isPlaying) {
      return null;
    }
    const playerId = this.slotByPlayerId.indexOf(slot);
    return playerId === -1 ? null : playerId;
  }

  /**
   * Melepas kursi satu anggota: keluar dari room, kursinya di ronde dipegang bot sampai
   * ronde selesai. Kalau ia host, peran host pindah ke anggota tersambung dengan slot
   * terkecil (atau slot terkecil kalau semua sedang terputus).
   */
  private releaseSeat(member: Member): void {
    this.members.delete(member.slot);
    const playerId = this.playerIdOf(member.slot);
    if (playerId !== null) {
      this.match?.handToBot(playerId, "bot");
    }
    if (member.slot === this.hostSlot) {
      this.hostSlot = this.pickNextHost();
    }
  }

  private pickNextHost(): number {
    const remaining = [...this.members.values()].sort((a, b) => a.slot - b.slot);
    const connected = remaining.find((member) => member.client !== null);
    return connected?.slot ?? remaining[0]?.slot ?? 0;
  }

  /** Melepas kursi anggota terputus yang batas waktunya sudah lewat, lalu mengabari anggota lain. */
  private releaseExpiredSeats(): void {
    const expired = [...this.members.values()].filter(
      (member) => member.client === null && member.awayUntilMs !== null && this.nowMs >= member.awayUntilMs,
    );
    if (expired.length === 0) {
      return;
    }
    for (const member of expired) {
      this.releaseSeat(member);
    }
    this.broadcastLobby();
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
   * keluar (slotnya kosong) digantikan bot dengan nama "Bot N". Anggota yang sedang
   * terputus tetap memakai nama dan bajunya, dimainkan bot sampai ia kembali. Selama
   * bermain tidak ada anggota baru, jadi slot yang terisi pasti milik orang yang sama
   * sejak awal rangkaian.
   */
  private buildSeats(): SeatSetup[] {
    return this.slotByPlayerId.map((slot, playerId): SeatSetup => {
      const member = slot === null ? undefined : this.members.get(slot);
      if (member === undefined) {
        return { playerId, name: `Bot ${playerId + 1}`, look: null, client: null, control: "bot" };
      }
      const control = member.client === null ? "away" : "human";
      return { playerId, name: member.name, look: member.look, client: member.client, control };
    });
  }

  /**
   * Rangkaian selesai: kembali ke lobby, semua status siap dikosongkan. Anggota yang
   * masih terputus mulai dihitung batas waktu lobby-nya dari sekarang.
   */
  private endSeries(): void {
    this.series = null;
    this.match = null;
    this.nextStepAtMs = null;
    this.abandonedUntilMs = null;
    for (const member of this.members.values()) {
      member.ready = false;
      if (member.client === null) {
        member.awayUntilMs = this.nowMs + LOBBY_SEAT_HOLD_MS;
      }
    }
    this.broadcastLobby();
  }

  private findMember(clientId: number): Member | undefined {
    return [...this.members.values()].find((member) => member.client?.id === clientId);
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
