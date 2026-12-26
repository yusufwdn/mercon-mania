import { parseServerMessage, type ClientMessage, type ServerMessage } from "@mercon-mania/protocol";

/** Yang perlu diketahui pemakai RoomConnection tentang koneksinya. */
export interface RoomConnectionHandlers {
  /** Koneksi terbuka dan siap dipakai send(). */
  onOpen(): void;
  /** Pesan server yang sudah lolos pemeriksaan parseServerMessage. */
  onMessage(message: ServerMessage): void;
  /**
   * Koneksi tertutup. `everOpened` false berarti server tidak bisa dihubungi sama sekali
   * (belum dijalankan, alamat salah), true berarti koneksi yang sempat jalan terputus.
   */
  onClose(everOpened: boolean): void;
}

/**
 * Satu koneksi WebSocket ke server room, dengan pesan yang sudah bertipe.
 *
 * Dibuat OnlineScreen saat pemain menekan Bikin room atau Gabung, dan ditutup saat
 * keluar dari layar online. Pesan server yang rusak dibuang dengan peringatan di console
 * (seharusnya tidak terjadi, karena server memakai protokol yang sama).
 *
 * Setelah close() dipanggil, handler tidak dipanggil lagi, jadi pemakai tidak menerima
 * onClose untuk koneksi yang sengaja ia tutup sendiri.
 */
export class RoomConnection {
  private readonly socket: WebSocket;
  private everOpened = false;
  private closedByUs = false;

  constructor(url: string, private readonly handlers: RoomConnectionHandlers) {
    this.socket = new WebSocket(url);
    this.socket.addEventListener("open", () => {
      this.everOpened = true;
      if (!this.closedByUs) {
        handlers.onOpen();
      }
    });
    this.socket.addEventListener("message", (event) => this.handleMessage(event));
    this.socket.addEventListener("close", () => {
      if (!this.closedByUs) {
        handlers.onClose(this.everOpened);
      }
    });
  }

  /** Mengirim pesan ke server. Pesan saat koneksi belum atau sudah tidak terbuka dibuang. */
  send(message: ClientMessage): void {
    if (this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
    }
  }

  /** Menutup koneksi tanpa memanggil onClose. */
  close(): void {
    this.closedByUs = true;
    this.socket.close();
  }

  private handleMessage(event: MessageEvent): void {
    if (this.closedByUs) {
      return;
    }
    if (typeof event.data !== "string") {
      console.warn("Ignoring a binary message from the room server");
      return;
    }
    const message = parseServerMessage(event.data);
    if (message === null) {
      console.warn("Ignoring a malformed message from the room server", event.data);
      return;
    }
    this.handlers.onMessage(message);
  }
}
