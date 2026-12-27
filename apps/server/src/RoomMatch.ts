import {
  Bot,
  createMatch,
  TICKS_PER_SECOND,
  tick,
  type BotDifficulty,
  type Direction,
  type GameEvent,
  type GameState,
  type MatchConfig,
  type PlayerInput,
  type RoundResult,
  type SeriesState,
} from "@mercon-mania/game";
import { toSnapshot, type RoundPlayer, type ServerMessage } from "@mercon-mania/protocol";
import type { ClientConnection } from "./Room";

/** Lama satu tick dalam milidetik (60 tick per detik -> sekitar 16,7 ms). */
const TICK_MS = 1000 / TICKS_PER_SECOND;
/** Snapshot dikirim setiap 3 tick, jadi 20 kali per detik (keputusan v0.5). */
export const SNAPSHOT_EVERY_TICKS = 3;
/**
 * Paling banyak tick yang dikejar dalam satu advance(). Kalau server sempat tersendat
 * (misalnya laptop tidur), ronde tidak "melompat" beberapa detik sekaligus; waktu yang
 * hilang dibuang saja.
 */
const MAX_CATCH_UP_TICKS = 15;

/**
 * Satu kursi di ronde: pemain manusia (client terisi) atau bot.
 * - move: arah terakhir yang dikirim pemain, dipakai terus sampai ia mengirim arah lain.
 * - bombPending: pemain menekan tombol mercon sejak tick terakhir. Dipakai sekali, jadi
 *   satu tekanan tidak menjadi dua mercon walau dua tick berjalan sekaligus.
 */
interface Seat {
  player: RoundPlayer;
  client: ClientConnection | null;
  bot: Bot | null;
  move: Direction | null;
  bombPending: boolean;
}

/** Data kursi yang diberikan Room saat ronde dibuat. client null = bot. */
export interface SeatSetup {
  playerId: number;
  name: string;
  look: unknown;
  client: ClientConnection | null;
}

/**
 * Satu ronde online yang dijalankan di server (keputusan v0.5 3A: server yang memutuskan).
 *
 * Dibuat Room saat host menekan Mulai dan untuk setiap ronde berikutnya. Room memanggil
 * advance(nowMs) berkali-kali per detik; RoomMatch menjalankan tick() sebanyak waktu
 * yang sudah lewat (60 tick per detik), memberi input pemain dan bot, lalu mengirim
 * snapshot setiap SNAPSHOT_EVERY_TICKS tick ke semua pemain manusia.
 *
 * Kelas ini tidak tahu soal skor atau lobby; itu urusan Room.
 */
export class RoomMatch {
  readonly seed: number;
  private state: GameState;
  private readonly seats: Seat[];
  private readonly difficulty: BotDifficulty;
  private pendingEvents: GameEvent[] = [];
  private lastAdvanceMs: number | null = null;
  private accumulatorMs = 0;
  private ticksSinceSnapshot = 0;

  constructor(config: MatchConfig, seed: number, setups: readonly SeatSetup[], difficulty: BotDifficulty) {
    this.seed = seed;
    this.difficulty = difficulty;
    this.state = createMatch(config, seed);
    this.seats = setups.map((setup) => ({
      player: { playerId: setup.playerId, name: setup.name, look: setup.look, bot: setup.client === null },
      client: setup.client,
      bot: setup.client === null ? new Bot(setup.playerId, difficulty, seed) : null,
      move: null,
      bombPending: false,
    }));
  }

  get isOver(): boolean {
    return this.state.phase === "ended";
  }

  /** Masih ada pemain manusia di ronde ini. */
  get hasHumans(): boolean {
    return this.seats.some((seat) => seat.client !== null);
  }

  /** Mengirim roundStarted ke setiap pemain manusia, masing-masing dengan playerId-nya sendiri. */
  announceStart(series: SeriesState): void {
    const snapshot = toSnapshot(this.state);
    const players = this.seats.map((seat) => seat.player);
    for (const seat of this.seats) {
      seat.client?.send({ type: "roundStarted", seed: this.seed, players, you: seat.player.playerId, series, snapshot });
    }
  }

  /** Mencatat input terbaru dari satu klien. Klien yang tidak punya kursi diabaikan. */
  setInput(clientId: number, move: Direction | null, bomb: boolean): void {
    const seat = this.findSeat(clientId);
    if (seat === undefined) {
      return;
    }
    seat.move = move;
    seat.bombPending = seat.bombPending || bomb;
  }

  /**
   * Klien keluar di tengah ronde: kursinya diambil alih bot sampai ronde selesai
   * (keputusan v0.5 5A), supaya karakternya tidak berdiri diam menjadi sasaran.
   */
  replaceWithBot(clientId: number): void {
    const seat = this.findSeat(clientId);
    if (seat === undefined) {
      return;
    }
    seat.client = null;
    seat.bot = new Bot(seat.player.playerId, this.difficulty, this.seed);
    seat.player = { ...seat.player, bot: true };
  }

  /**
   * Memajukan ronde sesuai waktu yang lewat sejak panggilan sebelumnya.
   * Output: hasil ronde kalau ronde selesai di panggilan ini, selain itu null.
   */
  advance(nowMs: number): RoundResult | null {
    if (this.lastAdvanceMs === null || this.isOver) {
      this.lastAdvanceMs = nowMs;
      return null;
    }
    this.accumulatorMs = Math.min(this.accumulatorMs + nowMs - this.lastAdvanceMs, MAX_CATCH_UP_TICKS * TICK_MS);
    this.lastAdvanceMs = nowMs;
    while (this.accumulatorMs >= TICK_MS && !this.isOver) {
      this.accumulatorMs -= TICK_MS;
      this.runOneTick();
    }
    if (this.isOver) {
      // Snapshot terakhir dikirim langsung, supaya event roundEnded tidak menunggu.
      this.broadcastSnapshot();
      return this.state.result;
    }
    return null;
  }

  private runOneTick(): void {
    const inputs = this.collectInputs();
    const result = tick(this.state, inputs);
    this.state = result.state;
    this.pendingEvents.push(...result.events);
    this.ticksSinceSnapshot += 1;
    if (this.ticksSinceSnapshot >= SNAPSHOT_EVERY_TICKS && !this.isOver) {
      this.broadcastSnapshot();
    }
  }

  /** Input semua pemain urut playerId: bot memutuskan dari state, manusia dari pesan terakhirnya. */
  private collectInputs(): PlayerInput[] {
    return this.state.players.map((player) => {
      const seat = this.seats.find((candidate) => candidate.player.playerId === player.id);
      if (seat === undefined) {
        return { move: null, placeBomb: false };
      }
      if (seat.bot !== null) {
        return seat.bot.decide(this.state);
      }
      const input = { move: seat.move, placeBomb: seat.bombPending };
      seat.bombPending = false;
      return input;
    });
  }

  private broadcastSnapshot(): void {
    const message: ServerMessage = { type: "snapshot", snapshot: toSnapshot(this.state), events: this.pendingEvents };
    for (const seat of this.seats) {
      seat.client?.send(message);
    }
    this.pendingEvents = [];
    this.ticksSinceSnapshot = 0;
  }

  private findSeat(clientId: number): Seat | undefined {
    return this.seats.find((seat) => seat.client?.id === clientId);
  }
}
