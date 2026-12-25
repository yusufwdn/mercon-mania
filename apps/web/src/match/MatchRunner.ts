import {
  TICKS_PER_SECOND,
  tick,
  type GameEvent,
  type GameState,
  type PlayerInput,
} from "@mercon-mania/game";

/** Lama satu tick dalam milidetik: 1000 / 60 = 16,67 ms. */
const TICK_MS = 1000 / TICKS_PER_SECOND;

/**
 * Batas waktu yang diproses dalam satu frame. Kalau tab sempat tidak aktif beberapa
 * detik, frame berikutnya bisa membawa jeda sangat besar. Tanpa batas, game mencoba
 * mengejar ratusan tick sekaligus dan browser tersendat.
 */
const MAX_FRAME_MS = 250;

/**
 * Game loop fixed timestep (ADR-0004): mengubah waktu nyata antar frame menjadi
 * sejumlah panggilan tick() dengan langkah tetap 1/60 detik.
 *
 * Dipanggil dari: main.ts, sekali setiap frame lewat advance().
 *
 * Cara kerja akumulator, contoh di monitor 144 Hz (frame tiap 6,9 ms):
 *   frame 1: akumulator 6,9   -> 0 tick, sisa 6,9
 *   frame 2: akumulator 13,8  -> 0 tick, sisa 13,8
 *   frame 3: akumulator 20,7  -> 1 tick, sisa 4,0
 * Di monitor 60 Hz hampir setiap frame menjalankan tepat 1 tick.
 *
 * `previous` dan `current` disimpan supaya tampilan bisa menggambar posisi di antara
 * keduanya (interpolasi) memakai `alpha`, jadi gerakan tetap halus di frame yang tidak
 * menjalankan tick.
 */
export class MatchRunner {
  private previousState: GameState;
  private currentState: GameState;
  private accumulatorMs = 0;
  private lastFrameMs: number | null = null;
  /** Event dari semua tick sejak drainEvents() terakhir. */
  private pendingEvents: GameEvent[] = [];

  constructor(initialState: GameState) {
    this.previousState = initialState;
    this.currentState = initialState;
  }

  /** State hasil tick sebelum yang terakhir. */
  get previous(): GameState {
    return this.previousState;
  }

  /** State terbaru. */
  get current(): GameState {
    return this.currentState;
  }

  /**
   * Seberapa jauh waktu nyata sudah berjalan menuju tick berikutnya, 0 sampai 1.
   * Tampilan menggambar posisi previous + (current - previous) * alpha: 0 berarti tepat
   * di previous, mendekati 1 berarti hampir di current. Akibatnya gambar tertinggal
   * paling banyak satu tick (16,7 ms), harga kecil untuk gerakan yang halus.
   */
  get alpha(): number {
    return this.accumulatorMs / TICK_MS;
  }

  /** Mengganti ronde (misalnya peta baru) dan mengosongkan akumulator. */
  reset(state: GameState): void {
    this.previousState = state;
    this.currentState = state;
    this.accumulatorMs = 0;
    this.pendingEvents = [];
  }

  /**
   * Mengambil dan mengosongkan event yang terkumpul. Dipanggil tampilan sekali per frame,
   * jadi event dari beberapa tick dalam satu frame tetap sampai semua.
   */
  drainEvents(): GameEvent[] {
    const events = this.pendingEvents;
    this.pendingEvents = [];
    return events;
  }

  /**
   * Dipanggil setiap frame dengan waktu frame (dari requestAnimationFrame). Menjalankan
   * tick sebanyak yang dibutuhkan untuk mengejar waktu nyata.
   *
   * readInputs dipanggil tepat sebelum setiap tick, bukan sekali per frame. Dengan begitu
   * tekanan tombol mercon dipakai tepat satu tick: tidak hilang di frame tanpa tick, dan
   * tidak terulang di frame yang menjalankan dua tick.
   */
  advance(frameTimeMs: number, readInputs: () => readonly PlayerInput[]): void {
    if (this.lastFrameMs === null) {
      this.lastFrameMs = frameTimeMs;
      return;
    }
    const elapsed = Math.min(frameTimeMs - this.lastFrameMs, MAX_FRAME_MS);
    this.lastFrameMs = frameTimeMs;
    this.accumulatorMs += elapsed;

    while (this.accumulatorMs >= TICK_MS) {
      this.previousState = this.currentState;
      const result = tick(this.currentState, readInputs());
      this.currentState = result.state;
      this.pendingEvents.push(...result.events);
      this.accumulatorMs -= TICK_MS;
    }
  }
}
