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
import { toSnapshot, type RoundPlayer, type SeatControl, type ServerMessage } from "@mercon-mania/protocol";
import { InputQueue } from "./InputQueue";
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
 * Satu kursi di ronde: pemain manusia (client terisi) atau bot (bot terisi). Siapa yang
 * mengendalikannya juga tercatat di player.control, untuk dikirim ke klien.
 * - inputs: antrean input bernomor dari klien pemain ini (InputQueue.ts). Diganti baru
 *   saat pemiliknya kembali, karena klien yang dimuat ulang memulai nomor input dari 1.
 */
interface Seat {
  player: RoundPlayer;
  client: ClientConnection | null;
  bot: Bot | null;
  inputs: InputQueue;
}

/**
 * Data kursi yang diberikan Room saat ronde dibuat. client null berarti bot yang
 * menggerakkan: control "bot" untuk slot kosong atau anggota yang sudah keluar, "away"
 * untuk anggota yang sedang terputus.
 */
export interface SeatSetup {
  playerId: number;
  name: string;
  look: unknown;
  client: ClientConnection | null;
  control: SeatControl;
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
      player: { playerId: setup.playerId, name: setup.name, look: setup.look, control: setup.control },
      client: setup.client,
      bot: setup.client === null ? new Bot(setup.playerId, difficulty, seed) : null,
      inputs: new InputQueue(),
    }));
  }

  get isOver(): boolean {
    return this.state.phase === "ended";
  }

  /** Mengirim roundStarted ke setiap pemain manusia, masing-masing dengan playerId-nya sendiri. */
  announceStart(series: SeriesState): void {
    for (const seat of this.seats) {
      if (seat.client !== null) {
        this.sendStartTo(seat.client, seat.player.playerId, series);
      }
    }
  }

  /**
   * Mengirim roundStarted berisi state SEKARANG ke satu klien. Dipakai announceStart di
   * awal ronde, dan oleh Room untuk pemain yang kembali di tengah ronde: klien membangun
   * ronde dari snapshot itu dan langsung ikut, tanpa mengulang dari awal.
   */
  sendStartTo(client: ClientConnection, playerId: number, series: SeriesState): void {
    const players = this.seats.map((seat) => seat.player);
    const snapshot = toSnapshot(this.state);
    client.send({ type: "roundStarted", seed: this.seed, players, you: playerId, series, snapshot });
  }

  /** Memasukkan input bernomor dari satu klien ke antreannya. Klien tanpa kursi diabaikan. */
  pushInput(clientId: number, seq: number, move: Direction | null, bomb: boolean): void {
    this.findSeat(clientId)?.inputs.push(seq, move, bomb);
  }

  /**
   * Bot mengambil alih kursi playerId, supaya karakternya tidak berdiri diam menjadi
   * sasaran (keputusan v0.5 5A dan langkah 4 2A). control "away": pemiliknya terputus dan
   * bisa kembali (restoreHuman). control "bot": pemiliknya keluar, bot sampai ronde selesai.
   * Perubahannya diumumkan ke semua pemain dengan seatControl.
   */
  handToBot(playerId: number, control: "away" | "bot"): void {
    const seat = this.seatOf(playerId);
    if (seat === undefined || seat.player.control === control) {
      return;
    }
    seat.client = null;
    seat.bot ??= new Bot(playerId, this.difficulty, this.seed);
    this.setControl(seat, control);
  }

  /**
   * Pemilik kursi kembali setelah terputus: bot dilepas dan input diambil lagi dari
   * `client`. Antrean input dibuat baru, karena klien yang dimuat ulang (F5) memulai
   * nomor input dari 1, yang akan dianggap input lama oleh antrean sebelumnya.
   * Room mengirim roundStarted ke klien itu sesudahnya (sendStartTo).
   */
  restoreHuman(playerId: number, client: ClientConnection): void {
    const seat = this.seatOf(playerId);
    if (seat === undefined) {
      return;
    }
    // Diumumkan sebelum client dipasang, supaya klien yang kembali tidak menerima
    // seatControl sebelum joined; ia mendapat keadaan lengkap dari roundStarted.
    this.setControl(seat, "human");
    seat.client = client;
    seat.bot = null;
    seat.inputs = new InputQueue();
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

  /** Input semua pemain urut playerId: bot memutuskan dari state, manusia dari antreannya. */
  private collectInputs(): PlayerInput[] {
    return this.state.players.map((player) => {
      const seat = this.seats.find((candidate) => candidate.player.playerId === player.id);
      if (seat === undefined) {
        return { move: null, placeBomb: false };
      }
      if (seat.bot !== null) {
        return seat.bot.decide(this.state);
      }
      return seat.inputs.next();
    });
  }

  /**
   * Mengirim snapshot ke setiap pemain manusia. Isinya sama untuk semua, kecuali ack:
   * nomor input terakhir milik penerima itu yang sudah dipakai, untuk prediksi geraknya.
   */
  private broadcastSnapshot(): void {
    const snapshot = toSnapshot(this.state);
    for (const seat of this.seats) {
      const message: ServerMessage = { type: "snapshot", snapshot, events: this.pendingEvents, ack: seat.inputs.ack };
      seat.client?.send(message);
    }
    this.pendingEvents = [];
    this.ticksSinceSnapshot = 0;
  }

  /** Mencatat pengendali baru satu kursi dan mengumumkannya ke semua pemain manusia. */
  private setControl(seat: Seat, control: SeatControl): void {
    seat.player = { ...seat.player, control };
    const message: ServerMessage = { type: "seatControl", playerId: seat.player.playerId, control };
    for (const other of this.seats) {
      other.client?.send(message);
    }
  }

  private findSeat(clientId: number): Seat | undefined {
    return this.seats.find((seat) => seat.client?.id === clientId);
  }

  private seatOf(playerId: number): Seat | undefined {
    return this.seats.find((seat) => seat.player.playerId === playerId);
  }
}
