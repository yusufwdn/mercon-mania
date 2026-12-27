/**
 * Pengaturan jaringan khusus pengembangan, dibaca dari URL (keputusan v0.5 langkah 3, 4A).
 * - lagMs: ping buatan pulang-pergi. Separuhnya ditambahkan ke pesan keluar, separuhnya
 *   ke pesan masuk. Contoh: ?lag=150 -> kirim +75 ms, terima +75 ms.
 * - jitterMs: naik-turun acak ping, +- nilai ini. Contoh: ?lag=150&jitter=30 -> ping
 *   antara 120 dan 180 ms.
 * - debug: ?netdebug=1 menampilkan panel jeda input, input menunggu, dan koreksi.
 */
export interface NetOptions {
  lagMs: number;
  jitterMs: number;
  debug: boolean;
}

/** Batas atas supaya salah ketik (?lag=20000) tidak membuat game seolah mati. */
const MAX_LAG_MS = 2000;
const MAX_JITTER_MS = 1000;

/**
 * Membaca pengaturan dari query string, misalnya "?room=ABC234&lag=200&netdebug=1".
 * Nilai yang tidak valid dianggap 0; nilai di luar batas dipotong ke batasnya.
 */
export function readNetOptions(search: string): NetOptions {
  const params = new URLSearchParams(search);
  return {
    lagMs: readMs(params.get("lag"), MAX_LAG_MS),
    jitterMs: readMs(params.get("jitter"), MAX_JITTER_MS),
    debug: params.get("netdebug") === "1",
  };
}

function readMs(raw: string | null, max: number): number {
  const value = Number(raw);
  if (raw === null || !Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.min(Math.round(value), max);
}

/** Satu pesan yang ditahan DelayLine, dengan waktu kapan boleh dilepas. */
interface DelayedItem {
  atMs: number;
  action: () => void;
}

/**
 * Menahan pesan selama waktu tertentu tanpa mengubah urutannya, untuk simulasi ping.
 *
 * Dipakai RoomConnection: satu DelayLine untuk pesan keluar, satu untuk pesan masuk.
 * WebSocket tidak pernah mengubah urutan pesan, jadi simulasinya juga tidak boleh:
 * pesan dengan jitter kecil yang datang setelah pesan dengan jitter besar tetap menunggu
 * pesan itu dilepas dulu.
 *
 * Contoh: delay 75 ms +- 15. Pesan A dijadwalkan +88 ms, pesan B (2 ms kemudian) +62 ms.
 * B tetap dilepas setelah A, pada +88 ms.
 */
export class DelayLine {
  private readonly queue: DelayedItem[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly delayMs: number,
    private readonly jitterMs: number,
    private readonly now: () => number = () => performance.now(),
    private readonly random: () => number = Math.random,
  ) {}

  /** Menjalankan `action` setelah delay. Tanpa delay dan jitter, langsung dijalankan. */
  schedule(action: () => void): void {
    if (this.delayMs === 0 && this.jitterMs === 0) {
      action();
      return;
    }
    const jitter = (this.random() * 2 - 1) * this.jitterMs;
    const lastAt = this.queue[this.queue.length - 1]?.atMs ?? 0;
    const atMs = Math.max(this.now() + Math.max(0, this.delayMs + jitter), lastAt);
    this.queue.push({ atMs, action });
    this.armTimer();
  }

  /** Membuang semua pesan yang masih ditahan (koneksi ditutup). */
  clear(): void {
    this.queue.length = 0;
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  /** Melepas semua pesan yang sudah jatuh tempo, urut. Dipanggil timer dan test. */
  flushDue(): void {
    this.timer = null;
    const nowMs = this.now();
    while ((this.queue[0]?.atMs ?? Infinity) <= nowMs) {
      this.queue.shift()?.action();
    }
    this.armTimer();
  }

  private armTimer(): void {
    const first = this.queue[0];
    if (first === undefined || this.timer !== null) {
      return;
    }
    this.timer = setTimeout(() => this.flushDue(), Math.max(0, first.atMs - this.now()));
  }
}
