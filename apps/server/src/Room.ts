import {
  DEFAULT_ROOM_SETTINGS,
  MAX_ROOM_PLAYERS,
  sanitizeName,
  type LobbyState,
  type RoomSettings,
  type ServerMessage,
} from "@mercon-mania/protocol";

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
 */
export class Room {
  readonly code: string;
  private readonly members = new Map<number, Member>();
  private hostSlot = 0;
  private settings: RoomSettings = { ...DEFAULT_ROOM_SETTINGS };

  constructor(code: string) {
    this.code = code;
  }

  get isEmpty(): boolean {
    return this.members.size === 0;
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

  /** Keadaan lobby untuk dikirim ke klien, anggota urut slot. */
  toLobbyState(): LobbyState {
    const members = [...this.members.values()]
      .sort((a, b) => a.slot - b.slot)
      .map((member) => ({ slot: member.slot, name: member.name, look: member.look, ready: member.ready }));
    return { code: this.code, hostSlot: this.hostSlot, settings: { ...this.settings }, members };
  }

  /** Mengirim keadaan lobby terbaru ke semua anggota. Dipanggil RoomServer setiap kali room berubah. */
  broadcastLobby(): void {
    const message: ServerMessage = { type: "lobby", lobby: this.toLobbyState() };
    for (const member of this.members.values()) {
      member.client.send(message);
    }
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
