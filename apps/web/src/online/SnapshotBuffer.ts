import type { GameEvent, GameState } from "@mercon-mania/game";

/** Satu snapshot yang sudah diubah menjadi GameState, dengan event sejak snapshot sebelumnya. */
interface BufferedSnapshot {
  state: GameState;
  events: GameEvent[];
}

/** Dua state untuk GameView.draw() dan seberapa jauh di antaranya (0 = previous, 1 = current). */
export interface SnapshotSample {
  previous: GameState;
  current: GameState;
  alpha: number;
  /** Event yang baru boleh ditampilkan (suara, ledakan) karena `current` sudah dicapai. */
  events: GameEvent[];
}

/**
 * Antrean snapshot dari server untuk digambar sedikit di belakang server (interpolasi).
 *
 * Dipakai OnlineMatch: push() untuk setiap snapshot yang tiba, sample() setiap frame
 * dengan tick yang harus digambar (dari ServerClock).
 *
 * Contoh: ada snapshot tick 57 dan 60, tick yang digambar 58 -> previous = 57,
 * current = 60, alpha = 1/3. GameView menggeser pemain sepertiga jalan dari posisi di
 * tick 57 ke posisi di tick 60.
 *
 * Event dilepas saat snapshot pembawanya menjadi `current`, bersamaan dengan perubahan
 * state yang sama (kardus hilang dan suara kardus pecah muncul di frame yang sama).
 */
export class SnapshotBuffer {
  private entries: BufferedSnapshot[];
  /** Indeks entri terakhir yang eventnya sudah dilepas. */
  private releasedIndex: number;

  /** `initial` adalah state awal ronde (dari roundStarted), tanpa event. */
  constructor(initial: GameState) {
    this.entries = [{ state: initial, events: [] }];
    this.releasedIndex = 0;
  }

  /** State terbaru yang diterima. */
  get latest(): GameState {
    const last = this.entries[this.entries.length - 1];
    if (last === undefined) {
      throw new Error("Snapshot buffer is empty");
    }
    return last.state;
  }

  /** Menambah snapshot. Snapshot yang tick-nya tidak lebih baru dari yang terakhir dibuang. */
  push(state: GameState, events: GameEvent[]): void {
    if (state.tick <= this.latest.tick) {
      return;
    }
    this.entries.push({ state, events });
  }

  /**
   * State untuk digambar pada `renderTick`. Kalau renderTick sudah melewati snapshot
   * terakhir (snapshot berikutnya telat), gambar berhenti di snapshot terakhir sampai
   * snapshot baru datang, daripada menebak.
   */
  sample(renderTick: number): SnapshotSample {
    const index = this.lastIndexAtOrBefore(renderTick);
    const previous = this.entryAt(index);
    const next = this.entries[index + 1];
    const currentIndex = next === undefined ? index : index + 1;
    const current = next ?? previous;
    const span = current.state.tick - previous.state.tick;
    const alpha = span <= 0 ? 1 : Math.min(1, Math.max(0, (renderTick - previous.state.tick) / span));
    const events = this.releaseEventsUpTo(currentIndex);
    this.dropBefore(index);
    return { previous: previous.state, current: current.state, alpha, events };
  }

  /** Indeks entri terakhir dengan tick <= renderTick, atau 0 kalau semua lebih baru. */
  private lastIndexAtOrBefore(renderTick: number): number {
    let index = 0;
    for (let i = 0; i < this.entries.length; i++) {
      if ((this.entries[i]?.state.tick ?? Infinity) <= renderTick) {
        index = i;
      }
    }
    return index;
  }

  private entryAt(index: number): BufferedSnapshot {
    const entry = this.entries[index];
    if (entry === undefined) {
      throw new Error(`No snapshot at index ${index}`);
    }
    return entry;
  }

  /** Event dari entri setelah releasedIndex sampai `index`, masing-masing sekali saja. */
  private releaseEventsUpTo(index: number): GameEvent[] {
    const events: GameEvent[] = [];
    for (let i = this.releasedIndex + 1; i <= index; i++) {
      events.push(...this.entryAt(i).events);
    }
    this.releasedIndex = Math.max(this.releasedIndex, index);
    return events;
  }

  /** Membuang entri sebelum `index`, yang tidak akan dipakai lagi. */
  private dropBefore(index: number): void {
    if (index <= 0) {
      return;
    }
    this.entries = this.entries.slice(index);
    this.releasedIndex -= index;
  }
}
