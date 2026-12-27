import {
  generateRoomCode,
  normalizeRoomCode,
  parseClientMessage,
  PROTOCOL_VERSION,
  type ClientMessage,
  type ErrorCode,
} from "@mercon-mania/protocol";
import { Room, type ClientConnection } from "./Room";

/** Berapa kali mencoba membuat kode room yang belum dipakai sebelum menyerah. */
const MAX_CODE_ATTEMPTS = 50;

/**
 * Semua room di server dan koneksi mana masuk room mana.
 *
 * Dipanggil main.ts: handleMessage untuk setiap pesan WebSocket yang masuk, dan
 * handleDisconnect saat koneksi tertutup. Pesan dibaca dengan parseClientMessage; pesan
 * rusak dijawab error "badMessage", bukan melempar Error, jadi satu klien nakal tidak
 * bisa menjatuhkan server.
 *
 * Aturan sederhana: satu koneksi paling banyak di satu room. Room yang kosong langsung
 * dihapus, supaya kodenya bisa dipakai lagi dan memori tidak bocor.
 */
export class RoomServer {
  private readonly rooms = new Map<string, Room>();
  private readonly roomOfClient = new Map<number, Room>();
  private readonly random: () => number;

  /** `random` disuntikkan supaya test bisa memakai kode room yang bisa ditebak. */
  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  get roomCount(): number {
    return this.rooms.size;
  }

  /** Membaca satu pesan mentah dari klien lalu mengerjakannya. */
  handleMessage(client: ClientConnection, raw: string): void {
    const message = parseClientMessage(raw);
    if (message === null) {
      this.reject(client, "badMessage");
      return;
    }
    this.dispatch(client, message);
  }

  /**
   * Memajukan semua room yang sedang bermain. Dipanggil main.ts berkali-kali per detik
   * dengan waktu sekarang; test memanggilnya dengan waktu buatan.
   */
  advance(nowMs: number): void {
    for (const room of this.rooms.values()) {
      room.advance(nowMs);
    }
  }

  /** Koneksi tertutup (tab ditutup, internet putus): keluarkan dari room-nya. */
  handleDisconnect(client: ClientConnection): void {
    this.leaveCurrentRoom(client);
  }

  private dispatch(client: ClientConnection, message: ClientMessage): void {
    switch (message.type) {
      case "createRoom":
        this.createRoom(client, message.version, message.name, message.look);
        return;
      case "joinRoom":
        this.joinRoom(client, message.version, message.code, message.name, message.look);
        return;
      case "setReady":
        this.withRoom(client, (room) => room.setReady(client.id, message.ready));
        return;
      case "updateProfile":
        this.withRoom(client, (room) => {
          if (room.isPlaying) {
            this.reject(client, "roundInProgress");
            return false;
          }
          return room.updateProfile(client.id, message.name, message.look);
        });
        return;
      case "updateSettings":
        this.withRoom(client, (room) => {
          if (!room.updateSettings(client.id, message.settings)) {
            this.reject(client, "notHost");
            return false;
          }
          return true;
        });
        return;
      case "startRound": {
        const room = this.roomOfClient.get(client.id);
        const error = room === undefined ? "notInRoom" : room.startSeries(client.id);
        if (error !== null) {
          this.reject(client, error);
        }
        return;
      }
      case "input":
        this.roomOfClient.get(client.id)?.handleInput(client.id, message.seq, message.move, message.bomb);
        return;
      case "leaveRoom":
        if (this.leaveCurrentRoom(client)) {
          client.send({ type: "left" });
        } else {
          this.reject(client, "notInRoom");
        }
        return;
      case "ping":
        // Dibalas langsung, di room maupun belum, supaya klien bisa mengukur jaringan kapan saja.
        client.send({ type: "pong", sentAt: message.sentAt });
        return;
    }
  }

  private createRoom(client: ClientConnection, version: number, name: string, look: unknown): void {
    if (!this.canJoin(client, version)) {
      return;
    }
    const code = this.createUnusedCode();
    const room = new Room(code, this.random);
    this.rooms.set(code, room);
    this.addToRoom(client, room, name, look);
  }

  private joinRoom(client: ClientConnection, version: number, rawCode: string, name: string, look: unknown): void {
    if (!this.canJoin(client, version)) {
      return;
    }
    const code = normalizeRoomCode(rawCode);
    const room = code === null ? undefined : this.rooms.get(code);
    if (room === undefined) {
      this.reject(client, "roomNotFound");
      return;
    }
    if (room.isPlaying) {
      this.reject(client, "roundInProgress");
      return;
    }
    this.addToRoom(client, room, name, look);
  }

  /** Pemeriksaan sebelum masuk room: versi protokol sama, dan belum ada di room lain. */
  private canJoin(client: ClientConnection, version: number): boolean {
    if (version !== PROTOCOL_VERSION) {
      this.reject(client, "versionMismatch");
      return false;
    }
    if (this.roomOfClient.has(client.id)) {
      this.reject(client, "alreadyInRoom");
      return false;
    }
    return true;
  }

  /** Memasukkan klien ke room, memberi tahu slotnya, lalu mengirim lobby ke semua anggota. */
  private addToRoom(client: ClientConnection, room: Room, name: string, look: unknown): void {
    const slot = room.addMember(client, name, look);
    if (slot === null) {
      this.reject(client, "roomFull");
      return;
    }
    this.roomOfClient.set(client.id, room);
    client.send({ type: "joined", code: room.code, slot });
    room.broadcastLobby();
  }

  /**
   * Menjalankan `change` pada room milik klien, lalu mengirim lobby baru kalau `change`
   * mengembalikan true. Klien yang belum masuk room dijawab "notInRoom".
   */
  private withRoom(client: ClientConnection, change: (room: Room) => boolean): void {
    const room = this.roomOfClient.get(client.id);
    if (room === undefined) {
      this.reject(client, "notInRoom");
      return;
    }
    if (change(room)) {
      room.broadcastLobby();
    }
  }

  /** Mengeluarkan klien dari room-nya. Output false kalau klien tidak sedang di room. */
  private leaveCurrentRoom(client: ClientConnection): boolean {
    const room = this.roomOfClient.get(client.id);
    if (room === undefined) {
      return false;
    }
    this.roomOfClient.delete(client.id);
    room.removeMember(client.id);
    if (room.isEmpty) {
      this.rooms.delete(room.code);
    } else {
      room.broadcastLobby();
    }
    return true;
  }

  /**
   * Kode room acak yang belum dipakai. Dengan 234.256 kemungkinan kode, tabrakan jarang
   * sekali; batas percobaan hanya pengaman supaya tidak berputar selamanya.
   */
  private createUnusedCode(): string {
    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
      const code = generateRoomCode(this.random);
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new Error("Could not find an unused room code");
  }

  private reject(client: ClientConnection, error: ErrorCode): void {
    client.send({ type: "error", error });
  }
}
