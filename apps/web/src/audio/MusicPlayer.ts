import type { AudioEngine } from "./AudioEngine";
import { MUSIC_TRACKS, type MusicTrack } from "./musicTracks";

/**
 * File lagu latar. Sama seperti efek suara (soundLibrary.ts), Vite mengganti baris ini saat
 * build dengan URL file yang ada. Lagu yang filenya tidak ada cukup tidak diputar.
 */
const MUSIC_URLS = import.meta.glob<string>("../assets/music/*.mp3", {
  eager: true,
  query: "?url",
  import: "default",
});

/** Lama musik naik dari senyap saat ronde mulai, dalam detik. */
const FADE_IN_SECONDS = 1.5;

/** Lama musik turun ke senyap saat ronde selesai, supaya bedug akhir ronde terdengar jelas. */
const FADE_OUT_SECONDS = 0.8;

/** Kecepatan putar di 30 detik terakhir. Nada ikut naik sedikit, dan itu yang membuatnya terasa tegang. */
const FINAL_STRETCH_RATE = 1.08;

/** Lagu yang sedang berbunyi beserta node-nya. */
interface PlayingTrack {
  track: MusicTrack;
  source: AudioBufferSourceNode;
  fade: GainNode;
}

/**
 * Pemutar musik latar: satu lagu diulang tanpa jeda selama ronde, dengan fade in dan fade out.
 *
 * Dibuat sekali oleh AudioDirector, yang memanggil play() / stop() / setFast() setiap frame
 * sesuai keadaan ronde. Semua method aman dipanggil berulang dengan nilai yang sama.
 *
 * Loop memakai AudioBufferSourceNode.loop, bukan elemen <audio loop>, karena elemen audio
 * menyisakan jeda kecil saat mengulang. File didownload dan di-decode di load(), setelah
 * audio dibuka; kalau ronde mulai sebelum selesai, lagunya menyusul begitu siap.
 */
export class MusicPlayer {
  private readonly buffers = new Map<MusicTrack, AudioBuffer>();
  private wanted: MusicTrack | null = null;
  private playing: PlayingTrack | null = null;
  private fast = false;

  constructor(private readonly engine: AudioEngine) {}

  /**
   * Mendownload dan men-decode semua lagu. Dipanggil sekali oleh AudioDirector setelah audio
   * dibuka. Tidak pernah melempar Error: lagu yang gagal dimuat hanya dicatat di console.
   */
  async load(): Promise<void> {
    await Promise.all(
      MUSIC_TRACKS.map(async (track) => {
        const url = MUSIC_URLS[`../assets/music/${track}.mp3`];
        if (url === undefined) {
          return;
        }
        try {
          const response = await fetch(url);
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          this.buffers.set(track, await this.engine.decode(await response.arrayBuffer()));
          // Ronde mungkin sudah mulai saat lagu ini masih didownload.
          this.startWanted();
        } catch (error: unknown) {
          console.warn(`Music track "${track}" could not be loaded`, error);
        }
      }),
    );
  }

  /** Memutar `track`. Kalau lagu lain sedang berbunyi, lagu itu di-fade out dulu. */
  play(track: MusicTrack): void {
    this.wanted = track;
    this.startWanted();
  }

  /** Menghentikan musik dengan fade out. */
  stop(): void {
    this.wanted = null;
    this.fadeOutPlaying();
  }

  /** Mempercepat (true) atau mengembalikan (false) kecepatan putar. Dipakai di 30 detik terakhir ronde. */
  setFast(fast: boolean): void {
    if (fast === this.fast) {
      return;
    }
    this.fast = fast;
    const context = this.engine.audioContext;
    if (this.playing !== null && context !== null) {
      // Naik atau turun dalam sekitar 1 detik, bukan langsung, supaya tidak terdengar patah.
      this.playing.source.playbackRate.setTargetAtTime(this.currentRate(), context.currentTime, 0.3);
    }
  }

  /** Memulai lagu yang diminta kalau filenya sudah siap dan belum berbunyi. */
  private startWanted(): void {
    if (this.wanted === null || this.playing?.track === this.wanted) {
      return;
    }
    const buffer = this.buffers.get(this.wanted);
    const target = this.engine.openMusic();
    if (buffer === undefined || target === null) {
      return;
    }
    this.fadeOutPlaying();
    const { context, output } = target;
    const fade = context.createGain();
    fade.gain.setValueAtTime(0, context.currentTime);
    fade.gain.linearRampToValueAtTime(1, context.currentTime + FADE_IN_SECONDS);
    fade.connect(output);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = this.currentRate();
    source.connect(fade);
    source.start();
    this.playing = { track: this.wanted, source, fade };
  }

  /** Menurunkan lagu yang sedang berbunyi ke senyap lalu menghentikannya. */
  private fadeOutPlaying(): void {
    const playing = this.playing;
    const context = this.engine.audioContext;
    this.playing = null;
    if (playing === null || context === null) {
      return;
    }
    const now = context.currentTime;
    playing.fade.gain.cancelScheduledValues(now);
    playing.fade.gain.setValueAtTime(playing.fade.gain.value, now);
    playing.fade.gain.linearRampToValueAtTime(0, now + FADE_OUT_SECONDS);
    playing.source.stop(now + FADE_OUT_SECONDS);
  }

  private currentRate(): number {
    return this.fast ? FINAL_STRETCH_RATE : 1;
  }
}
