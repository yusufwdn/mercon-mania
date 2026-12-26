import type { AmbientSoundName } from "./sounds";

/** Satu lapisan suasana: suara apa, dan jeda acak antar bunyi dalam detik. */
interface AmbientLayer {
  sound: AmbientSoundName;
  minGapSec: number;
  maxGapSec: number;
}

/**
 * Lapisan suasana malam takbiran. Dua jangkrik dengan jeda berbeda supaya tidak terdengar
 * berirama seperti metronom. Dua lapis dengung keramaian (masing-masing 6 detik, jeda
 * 2,5-3,5 detik) saling tumpang tindih jadi satu dengung yang menyambung, ditambah
 * obrolan samar sesekali. Bedug dan mercon tetangga jarang, supaya tidak mengganggu
 * suara mercon di arena.
 */
const AMBIENT_LAYERS: readonly AmbientLayer[] = [
  { sound: "cricket", minGapSec: 0.6, maxGapSec: 1.4 },
  { sound: "cricket", minGapSec: 0.9, maxGapSec: 2.2 },
  { sound: "crowdMurmur", minGapSec: 2.5, maxGapSec: 3.5 },
  { sound: "crowdMurmur", minGapSec: 2.5, maxGapSec: 3.5 },
  { sound: "crowdChatter", minGapSec: 1.2, maxGapSec: 3 },
  { sound: "distantBedug", minGapSec: 9, maxGapSec: 20 },
  { sound: "distantFirecrackers", minGapSec: 5, maxGapSec: 14 },
];

/** Fungsi yang benar-benar membunyikan suara. Biasanya SoundBank.play. */
export type PlayAmbient = (sound: AmbientSoundName, pan: number) => void;

/**
 * Memainkan suara latar secara acak terus-menerus sampai stop().
 *
 * Setiap lapisan punya timer sendiri: bunyi, lalu tunggu jeda acak, lalu bunyi lagi.
 * Arah tiap bunyi juga acak, supaya terasa datang dari sekeliling kampung.
 * Dibuat oleh sound lab, dan nanti oleh main.ts saat game dimulai.
 */
export class AmbientScheduler {
  private timers: number[] = [];

  constructor(private readonly play: PlayAmbient) {}

  get isRunning(): boolean {
    return this.timers.length > 0;
  }

  start(): void {
    if (this.isRunning) {
      return;
    }
    this.timers = AMBIENT_LAYERS.map((layer, index) => this.scheduleNext(layer, index));
  }

  stop(): void {
    this.timers.forEach((timer) => window.clearTimeout(timer));
    this.timers = [];
  }

  /** Memasang timer untuk bunyi berikutnya dari satu lapisan, lalu menyimpan id timernya. */
  private scheduleNext(layer: AmbientLayer, index: number): number {
    const gapSec = layer.minGapSec + Math.random() * (layer.maxGapSec - layer.minGapSec);
    return window.setTimeout(() => {
      this.play(layer.sound, Math.random() * 1.6 - 0.8);
      if (this.isRunning) {
        this.timers[index] = this.scheduleNext(layer, index);
      }
    }, gapSec * 1000);
  }
}
