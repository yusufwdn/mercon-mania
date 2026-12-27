import { TICKS_PER_SECOND } from "@mercon-mania/game";

const TICK_MS = 1000 / TICKS_PER_SECOND;

/**
 * Seberapa jauh di belakang server klien menggambar, dalam tick: 6 tick = 100 ms, yaitu
 * dua jarak snapshot (snapshot datang setiap 3 tick). Selalu ada snapshot "berikutnya"
 * untuk dituju, jadi gerak pemain lain bisa dihaluskan walau satu snapshot telat sedikit.
 */
export const INTERPOLATION_DELAY_TICKS = 6;
/** Seberapa cepat perkiraan jam bergeser ke snapshot yang datang terlambat (0-1 per snapshot). */
const LATE_DRIFT = 0.05;

/**
 * Memperkirakan tick server "sekarang" dari waktu kedatangan snapshot, lalu memberi tick
 * yang harus digambar (sedikit di belakang).
 *
 * Dipakai OnlineMatch. Jam browser dan jam server tidak sama, jadi yang disimpan adalah
 * selisihnya: offset = waktu lokal saat snapshot tiba - tick x 16,7 ms.
 * - Snapshot yang tiba lebih cepat dari perkiraan (offset lebih kecil) langsung dipakai:
 *   itu tanda jaringan sedang lancar.
 * - Snapshot yang tiba terlambat hanya menggeser perkiraan pelan-pelan, supaya satu
 *   paket yang tersendat tidak membuat gambar tersentak mundur.
 *
 * Contoh: snapshot tick 60 tiba pada waktu lokal 5000 ms -> offset 4000. Pada waktu lokal
 * 5050 ms, tick server diperkirakan (5050 - 4000) / 16,7 = 63, dan yang digambar tick 57.
 */
export class ServerClock {
  private offsetMs: number | null = null;

  /** Mencatat kedatangan snapshot bertanda `tick` pada waktu lokal `localMs`. */
  observe(tick: number, localMs: number): void {
    const target = localMs - tick * TICK_MS;
    if (this.offsetMs === null || target < this.offsetMs) {
      this.offsetMs = target;
      return;
    }
    this.offsetMs += (target - this.offsetMs) * LATE_DRIFT;
  }

  /** Tick (boleh pecahan) yang digambar pada waktu lokal `localMs`. 0 sebelum ada snapshot. */
  renderTick(localMs: number): number {
    if (this.offsetMs === null) {
      return 0;
    }
    return (localMs - this.offsetMs) / TICK_MS - INTERPOLATION_DELAY_TICKS;
  }
}
