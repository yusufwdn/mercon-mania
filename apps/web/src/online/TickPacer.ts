import { TICKS_PER_SECOND } from "@mercon-mania/game";

const TICK_MS = 1000 / TICKS_PER_SECOND;
/**
 * Jeda frame terpanjang yang dihitung, sama dengan mode lokal (MatchRunner). Tab yang
 * sempat di belakang tidak mengirim ratusan input sekaligus saat kembali.
 */
const MAX_FRAME_MS = 250;

/**
 * Menghitung berapa tick lokal yang harus dijalankan di setiap frame, supaya klien online
 * mengirim tepat 60 input per detik walau monitornya 60, 120, atau 144 Hz.
 *
 * Dipakai OnlineRoundController: advance() sekali per frame, alpha untuk menghaluskan
 * gambar karakter sendiri di antara dua tick prediksi.
 *
 * Contoh di monitor 144 Hz (frame 6,9 ms): kebanyakan frame advance() memberi 0, lalu
 * kira-kira setiap frame ke-2 atau ke-3 memberi 1. Totalnya tetap 60 per detik.
 */
export class TickPacer {
  private lastMs: number | null = null;
  private accumulatorMs = 0;

  /** Jumlah tick yang jatuh tempo sejak frame sebelumnya. Frame pertama selalu 0. */
  advance(nowMs: number): number {
    if (this.lastMs === null) {
      this.lastMs = nowMs;
      return 0;
    }
    this.accumulatorMs += Math.min(nowMs - this.lastMs, MAX_FRAME_MS);
    this.lastMs = nowMs;
    const ticks = Math.floor(this.accumulatorMs / TICK_MS);
    this.accumulatorMs -= ticks * TICK_MS;
    return ticks;
  }

  /** Seberapa jauh waktu sekarang di antara tick terakhir dan tick berikutnya (0-1). */
  get alpha(): number {
    return this.accumulatorMs / TICK_MS;
  }

  /** Mulai lagi dari nol, misalnya saat ronde baru dimulai. */
  reset(): void {
    this.lastMs = null;
    this.accumulatorMs = 0;
  }
}
