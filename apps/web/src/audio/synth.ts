import type { SoundTarget } from "./AudioEngine";

// Dua bahan dasar semua suara sintesis: nada (oscillator) dan noise yang disaring.
// Keduanya diberi envelope: naik cepat ke puncak, lalu meluruh sampai senyap.
// Resep di sounds.ts hanya menyusun dua fungsi ini dengan angka yang berbeda.

/** Nada dari oscillator, frekuensinya bergeser dari startHz ke endHz. */
export interface ToneOptions {
  wave: OscillatorType;
  startHz: number;
  endHz: number;
  durationSec: number;
  /** Puncak volume, 0 sampai 1. */
  volume: number;
  /** Mulai berapa detik dari sekarang. Default 0. */
  delaySec?: number;
  /** Lama naik dari senyap ke puncak. Default 5 ms. */
  attackSec?: number;
}

/** Noise putih yang disaring filter, frekuensi filternya bergeser dari startHz ke endHz. */
export interface NoiseOptions {
  /** lowpass: sisakan yang rendah (gemuruh). highpass: sisakan yang tinggi (desis). bandpass: sisakan satu pita. */
  filter: BiquadFilterType;
  startHz: number;
  endHz: number;
  durationSec: number;
  volume: number;
  /** Ketajaman filter. Makin besar, makin sempit pitanya. Default 1. */
  q?: number;
  delaySec?: number;
  attackSec?: number;
}

const DEFAULT_ATTACK_SEC = 0.005;
/** exponentialRamp tidak boleh ke 0, jadi "senyap" adalah angka sangat kecil ini. */
const SILENT = 0.0001;

/**
 * Membunyikan satu nada. Dipanggil resep di sounds.ts.
 * Melempar Error kalau angka tidak valid, supaya salah ketik di resep langsung ketahuan.
 */
export function playTone(target: SoundTarget, options: ToneOptions): void {
  assertPositive("startHz", options.startHz);
  assertPositive("endHz", options.endHz);
  assertPositive("durationSec", options.durationSec);
  assertPositive("volume", options.volume);

  const { context, output } = target;
  const start = context.currentTime + (options.delaySec ?? 0);
  const end = start + options.durationSec;

  const oscillator = context.createOscillator();
  oscillator.type = options.wave;
  oscillator.frequency.setValueAtTime(options.startHz, start);
  oscillator.frequency.exponentialRampToValueAtTime(options.endHz, end);

  const envelope = createEnvelope(context, start, end, options.volume, options.attackSec);
  oscillator.connect(envelope).connect(output);
  oscillator.start(start);
  oscillator.stop(end + 0.05);
}

/**
 * Membunyikan noise yang disaring. Dipanggil resep di sounds.ts.
 * Setiap panggilan mulai dari posisi acak di buffer noise, jadi dua ledakan yang sama
 * tidak pernah terdengar persis identik.
 */
export function playNoise(target: SoundTarget, options: NoiseOptions): void {
  assertPositive("startHz", options.startHz);
  assertPositive("endHz", options.endHz);
  assertPositive("durationSec", options.durationSec);
  assertPositive("volume", options.volume);

  const { context, output, noise } = target;
  const start = context.currentTime + (options.delaySec ?? 0);
  const end = start + options.durationSec;

  const source = context.createBufferSource();
  source.buffer = noise;
  source.loop = true;

  const filter = context.createBiquadFilter();
  filter.type = options.filter;
  filter.Q.value = options.q ?? 1;
  filter.frequency.setValueAtTime(options.startHz, start);
  filter.frequency.exponentialRampToValueAtTime(options.endHz, end);

  const envelope = createEnvelope(context, start, end, options.volume, options.attackSec);
  source.connect(filter).connect(envelope).connect(output);
  source.start(start, Math.random() * noise.duration);
  source.stop(end + 0.05);
}

/** GainNode yang naik dari senyap ke `peak`, lalu meluruh eksponensial sampai `end`. */
function createEnvelope(
  context: AudioContext,
  start: number,
  end: number,
  peak: number,
  attackSec = DEFAULT_ATTACK_SEC,
): GainNode {
  const gain = context.createGain();
  const peakTime = Math.min(start + attackSec, end);
  gain.gain.setValueAtTime(SILENT, start);
  gain.gain.exponentialRampToValueAtTime(peak, peakTime);
  gain.gain.exponentialRampToValueAtTime(SILENT, end);
  return gain;
}

function assertPositive(name: string, value: number): void {
  if (!(value > 0)) {
    throw new Error(`Sound option ${name} must be greater than 0, got ${value}`);
  }
}
