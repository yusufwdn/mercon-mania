import type { AudioEngine, PanSweep } from "./AudioEngine";
import { SYNTH_RECIPES, type SoundName } from "./sounds";

/** Sumber bunyi untuk satu nama suara: resep sintesis atau file yang sudah di-decode. */
type SoundSource = { kind: "synth" } | { kind: "file"; buffer: AudioBuffer };

/** Pilihan saat memainkan suara. */
export interface PlayOptions {
  /** Arah: -1 kiri, 0 tengah, 1 kanan. Default 0. */
  pan?: number;
  /** Berapa kejadian sejenis yang digabung jadi satu bunyi. Default 1. */
  intensity?: number;
  /** Arah bergeser selama berbunyi, dari `pan` ke `sweep.to`. Default diam di `pan`. */
  sweep?: PanSweep;
}

/** Variasi kecepatan putar file, plus minus 5 persen, supaya file yang sama tidak monoton. */
const FILE_RATE_VARIATION = 0.05;

/**
 * Daftar suara: nama suara -> cara membunyikannya.
 *
 * Semua suara mulai sebagai sintesis (SYNTH_RECIPES). Satu per satu bisa diganti file
 * (misalnya hasil generator efek suara) lewat useFile(), tanpa mengubah kode yang
 * memanggil play(). Itu sebabnya pemanggil hanya tahu nama suara, bukan asalnya.
 *
 * Dipakai sound lab sekarang, dan nanti oleh AudioDirector di game.
 */
export class SoundBank {
  private readonly sources = new Map<SoundName, SoundSource>();

  constructor(private readonly engine: AudioEngine) {}

  /** Memainkan satu suara. Diam saja kalau audio belum dibuka atau efek suara dimatikan. */
  play(name: SoundName, options: PlayOptions = {}): void {
    const target = this.engine.openVoice(options.pan ?? 0, options.sweep);
    if (target === null) {
      return;
    }
    const source = this.sources.get(name) ?? { kind: "synth" };
    if (source.kind === "synth") {
      SYNTH_RECIPES[name](target, options.intensity ?? 1);
      return;
    }
    const player = target.context.createBufferSource();
    player.buffer = source.buffer;
    player.playbackRate.value = 1 + (Math.random() * 2 - 1) * FILE_RATE_VARIATION;
    player.connect(target.output);
    player.start();
  }

  /** Mengganti suara `name` dengan file audio. Melempar Error kalau file tidak bisa di-decode. */
  async useFile(name: SoundName, data: ArrayBuffer): Promise<void> {
    const buffer = await this.engine.decode(data);
    this.sources.set(name, { kind: "file", buffer });
  }

  /** Mengembalikan suara `name` ke resep sintesis. */
  useSynth(name: SoundName): void {
    this.sources.delete(name);
  }

  /** "synth" atau "file", untuk ditampilkan di sound lab. */
  sourceKind(name: SoundName): "synth" | "file" {
    return this.sources.get(name)?.kind ?? "synth";
  }
}
