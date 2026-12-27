// Mengukur ping (waktu bolak-balik pesan ke server) untuk HUD ronde online.
//
// RoomConnection mengirim ping setiap PING_INTERVAL_MS dan menyerahkan setiap pong yang
// tiba ke PingMeter.record(). Satu ukuran bisa melonjak karena satu paket tersendat,
// jadi yang ditampilkan adalah rata-rata bergerak: setiap ukuran baru hanya menarik
// angka lama sebanyak PING_SMOOTHING.
//
// Contoh: ping 50, lalu satu ukuran 150 -> 50 + (150 - 50) x 0,3 = 80, bukan langsung 150.

/** Jeda antar ping. 2 detik cukup untuk HUD dan hampir tidak menambah lalu lintas. */
export const PING_INTERVAL_MS = 2000;
/**
 * Koneksi dianggap putus kalau tidak ada pong selama ini (keputusan langkah 4 5A): tiga
 * jeda ping. Satu atau dua pong yang tersendat belum dianggap putus. Simulasi ?lag=
 * paling lambat sekitar 3 detik bolak-balik, jadi masih aman di bawah batas ini.
 */
export const PONG_TIMEOUT_MS = 6000;
/** Seberapa kuat satu ukuran baru menggeser rata-rata (0-1). */
const PING_SMOOTHING = 0.3;
/** Batas warna ping di HUD, dalam milidetik. */
const GOOD_PING_MS = 80;
const FAIR_PING_MS = 150;

/** Kategori ping untuk warna di HUD: hijau, kuning, merah. */
export type PingLevel = "good" | "fair" | "poor";

/** Rata-rata bergerak waktu bolak-balik ping. Dipakai RoomConnection. */
export class PingMeter {
  private averageMs: number | null = null;

  /**
   * Mencatat satu pong. Input: sentAt dari pong (jam klien saat ping dikirim) dan jam
   * klien sekarang. Ukuran negatif (jam berbeda, seharusnya tidak terjadi) dibuang.
   */
  record(sentAtMs: number, nowMs: number): void {
    const sample = nowMs - sentAtMs;
    if (sample < 0) {
      return;
    }
    this.averageMs = this.averageMs === null ? sample : this.averageMs + (sample - this.averageMs) * PING_SMOOTHING;
  }

  /** Ping dibulatkan ke milidetik, atau null kalau belum ada pong sama sekali. */
  get pingMs(): number | null {
    return this.averageMs === null ? null : Math.round(this.averageMs);
  }
}

/** Kategori warna untuk satu angka ping. Contoh: 48 -> good, 120 -> fair, 300 -> poor. */
export function pingLevel(pingMs: number): PingLevel {
  if (pingMs < GOOD_PING_MS) {
    return "good";
  }
  return pingMs < FAIR_PING_MS ? "fair" : "poor";
}
