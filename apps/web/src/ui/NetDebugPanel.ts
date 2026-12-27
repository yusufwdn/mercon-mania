import type { NetOptions } from "../net/netOptions";

/** Seberapa sering teks panel diperbarui. Lebih sering dari ini angkanya sulit dibaca. */
const REFRESH_MS = 250;

/** Angka yang ditampilkan panel, diambil dari Predictor setiap frame. */
export interface NetDebugStats {
  latencyMs: number | null;
  pendingInputs: number;
  corrections: number;
}

/**
 * Panel kecil di pojok kiri atas selama ronde online, hanya dengan ?netdebug=1 di URL.
 *
 * Dibuat OnlineRoundController. Isinya:
 * - jeda input: rata-rata waktu dari input dikirim sampai server mengonfirmasinya.
 *   Kira-kira ping ditambah antrean server dan jarak snapshot (sampai 50 ms).
 * - menunggu: input yang sudah dijalankan prediksi tapi belum dikonfirmasi server.
 *   Pada ping 200 ms sekitar 12-15 (60 input per detik x 0,2 detik ditambah antrean).
 * - koreksi: berapa snapshot yang posisinya beda dari prediksi sejak ronde mulai.
 *   Tanpa gangguan seharusnya hampir tidak bertambah saat berjalan lurus.
 * - pengingat tombol K: memutus koneksi paksa untuk mencoba sambung ulang (langkah 4).
 */
export class NetDebugPanel {
  private readonly root: HTMLElement;
  private lastRefreshMs = -Infinity;

  constructor(
    parent: HTMLElement,
    private readonly net: NetOptions,
  ) {
    this.root = document.createElement("div");
    this.root.className = "net-debug";
    this.root.hidden = true;
    parent.append(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  /** Memperbarui teks, paling sering sekali per REFRESH_MS. */
  update(stats: NetDebugStats, timeMs: number): void {
    if (timeMs - this.lastRefreshMs < REFRESH_MS) {
      return;
    }
    this.lastRefreshMs = timeMs;
    const latency = stats.latencyMs === null ? "-" : `${Math.round(stats.latencyMs)} ms`;
    const simulated = this.net.lagMs === 0 && this.net.jitterMs === 0 ? "mati" : `${this.net.lagMs} +- ${this.net.jitterMs} ms`;
    this.root.textContent = [
      `jeda input  ${latency}`,
      `menunggu    ${stats.pendingInputs} input`,
      `koreksi     ${stats.corrections}`,
      `lag buatan  ${simulated}`,
      "K = putus paksa",
    ].join("\n");
  }
}
