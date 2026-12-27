import { parseServerMessage, type ClientMessage, type ServerMessage } from "@mercon-mania/protocol";
import { DelayLine, type NetOptions } from "./netOptions";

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
 *
 * Dengan ?lag= atau ?jitter= di URL (netOptions.ts), setiap pesan keluar dan masuk
 * ditahan dulu di DelayLine, termasuk kabar koneksi terbuka dan tertutup, supaya urutan
 * kejadiannya sama dengan jaringan yang benar-benar lambat.
 */
export class RoomConnection {
  private readonly socket: WebSocket;
  private readonly outgoing: DelayLine;
  private readonly incoming: DelayLine;
  private everOpened = false;
  private closedByUs = false;

  constructor(
    url: string,
    private readonly handlers: RoomConnectionHandlers,
    net: NetOptions = { lagMs: 0, jitterMs: 0, debug: false },
  ) {
    this.outgoing = new DelayLine(net.lagMs / 2, net.jitterMs / 2);
    this.incoming = new DelayLine(net.lagMs / 2, net.jitterMs / 2);
    this.socket = new WebSocket(url);
    this.socket.addEventListener("open", () => {
      this.everOpened = true;
      this.deliver(() => handlers.onOpen());
    });
    this.socket.addEventListener("message", (event) => this.handleMessage(event));
    this.socket.addEventListener("close", () => {
      const everOpened = this.everOpened;
      this.deliver(() => handlers.onClose(everOpened));
    });
  }

  /** Mengirim pesan ke server. Pesan saat koneksi belum atau sudah tidak terbuka dibuang. */
  send(message: ClientMessage): void {
    const text = JSON.stringify(message);
    this.outgoing.schedule(() => {
      if (this.socket.readyState === WebSocket.OPEN) {
        this.socket.send(text);
      }
    });
  }

  /** Menutup koneksi tanpa memanggil onClose. Pesan yang masih ditahan simulasi lag dibuang. */
  close(): void {
    this.closedByUs = true;
    this.outgoing.clear();
    this.incoming.clear();
    this.socket.close();
  }

  /** Meneruskan kejadian ke handler lewat simulasi lag, kecuali koneksi sudah kita tutup. */
  private deliver(callback: () => void): void {
    this.incoming.schedule(() => {
      if (!this.closedByUs) {
        callback();
      }
    });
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
    this.deliver(() => this.handlers.onMessage(message));
  }
}
