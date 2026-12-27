import { parseServerMessage, type ClientMessage, type ServerMessage } from "@mercon-mania/protocol";
import { DelayLine, type NetOptions } from "./netOptions";
import { PING_INTERVAL_MS, PingMeter, PONG_TIMEOUT_MS } from "./PingMeter";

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
 *
 * Selama terbuka, koneksi juga mengirim ping setiap 2 detik dan mencatat pong-nya di
 * PingMeter (lihat pingMs). Pong tidak diteruskan ke onMessage, karena hanya dipakai di
 * sini. Ping ikut ditahan DelayLine, jadi ?lag=200 terlihat sebagai ping sekitar 200 ms.
 *
 * Pong juga dipakai untuk mendeteksi koneksi yang mati diam-diam (keputusan langkah 4
 * 5A). WiFi yang putus sering tidak membuat browser menutup WebSocket sampai puluhan
 * detik. Kalau PONG_TIMEOUT_MS tidak ada pong sama sekali, koneksi dianggap putus:
 * socket ditutup dan onClose(true) dipanggil, sehingga OnlineScreen bisa menyambung ulang.
 */
export class RoomConnection {
  private readonly socket: WebSocket;
  private readonly outgoing: DelayLine;
  private readonly incoming: DelayLine;
  private everOpened = false;
  private closedByUs = false;
  private readonly pingMeter = new PingMeter();
  /** Timer pengirim ping, null sebelum terbuka dan setelah tertutup. */
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  /** Jam (performance.now) saat pong terakhir tiba, atau saat koneksi terbuka. */
  private lastPongMs = 0;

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
      this.deliver(() => {
        handlers.onOpen();
        this.startPinging();
      });
    });
    this.socket.addEventListener("message", (event) => this.handleMessage(event));
    this.socket.addEventListener("close", () => {
      this.stopPinging();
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

  /**
   * Memutus koneksi seolah-olah jaringan putus: onClose(true) tetap dipanggil, berbeda
   * dengan close(). Dipakai tombol K di panel ?netdebug=1 untuk mencoba sambung ulang.
   */
  simulateDrop(): void {
    this.abandon();
  }

  /** Ping rata-rata ke server dalam milidetik, null kalau belum ada pong yang tiba. */
  get pingMs(): number | null {
    return this.pingMeter.pingMs;
  }

  /** Menutup koneksi tanpa memanggil onClose. Pesan yang masih ditahan simulasi lag dibuang. */
  close(): void {
    this.closedByUs = true;
    this.stopPinging();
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

  /**
   * Mengirim ping pertama sekarang, lalu satu lagi setiap PING_INTERVAL_MS. Setiap kali,
   * diperiksa juga apakah pong terakhir sudah terlalu lama (lihat keterangan kelas).
   */
  private startPinging(): void {
    if (this.closedByUs || this.pingTimer !== null) {
      return;
    }
    this.lastPongMs = performance.now();
    const ping = (): void => {
      const now = performance.now();
      if (now - this.lastPongMs > PONG_TIMEOUT_MS) {
        this.abandon();
        return;
      }
      this.send({ type: "ping", sentAt: now });
    };
    ping();
    this.pingTimer = setInterval(ping, PING_INTERVAL_MS);
  }

  /**
   * Menyerah pada koneksi ini: berhenti mendengarkan socket, menutupnya, lalu langsung
   * memanggil onClose(true). Tidak menunggu event "close" dari browser, karena pada
   * jaringan yang putus event itu bisa baru datang puluhan detik kemudian.
   */
  private abandon(): void {
    if (this.closedByUs) {
      return;
    }
    this.close();
    this.handlers.onClose(true);
  }

  private stopPinging(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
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
    if (message.type === "pong") {
      // Jam dibaca saat pong benar-benar diserahkan (setelah simulasi lag), bukan saat tiba.
      this.deliver(() => {
        const now = performance.now();
        this.lastPongMs = now;
        this.pingMeter.record(message.sentAt, now);
      });
      return;
    }
    this.deliver(() => this.handlers.onMessage(message));
  }
}
