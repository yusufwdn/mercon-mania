import type { GameEvent, GameState, SeriesState } from "@mercon-mania/game";
import { fromSnapshot, type RoundPlayer, type SeatControl, type Snapshot } from "@mercon-mania/protocol";
import { ServerClock } from "./ServerClock";
import { SnapshotBuffer, type SnapshotSample } from "./SnapshotBuffer";

/** Isi pesan roundStarted yang dibutuhkan OnlineMatch. */
export interface RoundStart {
  seed: number;
  players: RoundPlayer[];
  you: number;
  series: SeriesState;
  snapshot: Snapshot;
}

/**
 * Satu ronde online di sisi klien: menerima snapshot dari server dan memberi state yang
 * harus digambar setiap frame. Klien tidak menjalankan tick() sendiri; semua keputusan
 * dari server (keputusan v0.5 3A), klien hanya menghaluskan gambarnya. Satu-satunya
 * pengecualian, gerak karakter sendiri, ditebak terpisah oleh Predictor.
 *
 * Dibuat main.ts saat pesan roundStarted tiba, dibuang saat ronde berikutnya dimulai
 * atau pemain keluar room.
 *
 *   snapshot tiba -> receive() -> ServerClock.observe + SnapshotBuffer.push
 *   setiap frame  -> frame()   -> ServerClock.renderTick -> SnapshotBuffer.sample
 */
export class OnlineMatch {
  readonly seed: number;
  /** Pemain ronde ini. control-nya diperbarui setControl() saat pesan seatControl tiba. */
  private readonly roundPlayers: RoundPlayer[];
  readonly you: number;
  /** Skor sebelum ronde ini; diganti skor baru saat roundOver tiba. */
  series: SeriesState;
  private readonly clock = new ServerClock();
  private readonly buffer: SnapshotBuffer;

  constructor(start: RoundStart, nowMs: number) {
    this.seed = start.seed;
    this.roundPlayers = start.players.map((player) => ({ ...player }));
    this.you = start.you;
    this.series = start.series;
    const initial = fromSnapshot(start.snapshot);
    this.buffer = new SnapshotBuffer(initial);
    this.clock.observe(initial.tick, nowMs);
  }

  /**
   * State terbaru yang diterima. Tepat setelah roundStarted ini state awal ronde, yang
   * dipakai untuk GameView.showMatch().
   */
  get latestState(): GameState {
    return this.buffer.latest;
  }

  get players(): readonly RoundPlayer[] {
    return this.roundPlayers;
  }

  /**
   * Nama pemain untuk HUD dan layar hasil. Kursi bot diberi tanda "(bot)". Pemain yang
   * terputus tetap memakai namanya sendiri; statusnya ditampilkan terpisah (noteOf).
   */
  nameOf(playerId: number): string {
    const player = this.findPlayer(playerId);
    if (player === undefined) {
      return `P${playerId + 1}`;
    }
    return player.control === "bot" ? `${player.name} (bot)` : player.name;
  }

  /** Keterangan tambahan untuk list pemain: "terputus" selama bot memegang kursi pemain itu. */
  noteOf(playerId: number): string {
    return this.findPlayer(playerId)?.control === "away" ? "terputus" : "";
  }

  /** Mencatat pengendali baru satu kursi dari pesan seatControl. */
  setControl(playerId: number, control: SeatControl): void {
    const player = this.findPlayer(playerId);
    if (player !== undefined) {
      player.control = control;
    }
  }

  /** Mencatat snapshot yang baru tiba. */
  receive(snapshot: Snapshot, events: GameEvent[], nowMs: number): void {
    this.clock.observe(snapshot.tick, nowMs);
    this.buffer.push(fromSnapshot(snapshot), events);
  }

  /** State dan event untuk digambar pada waktu lokal `nowMs`. */
  frame(nowMs: number): SnapshotSample {
    return this.buffer.sample(this.clock.renderTick(nowMs));
  }

  private findPlayer(playerId: number): RoundPlayer | undefined {
    return this.roundPlayers.find((candidate) => candidate.playerId === playerId);
  }
}
