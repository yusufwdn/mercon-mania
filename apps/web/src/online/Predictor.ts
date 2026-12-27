import {
  bombTileIndices,
  stepPlayerMovement,
  TILE_UNITS,
  tryPlaceBomb,
  type BombState,
  type Direction,
  type GameState,
  type PlayerState,
} from "@mercon-mania/game";
import type { PredictedPlayer } from "../render/GameView";

/** Paling banyak input yang disimpan menunggu ack (2 detik). Lebih dari itu, server dianggap diam. */
export const MAX_PENDING_INPUTS = 120;
/**
 * Selisih prediksi dan server yang dianggap "lompatan", bukan meleset sedikit: lebih dari
 * satu petak (misalnya muncul kembali di THR). Karakter langsung dipindah, tidak digeser.
 */
export const SNAP_DISTANCE_UNITS = TILE_UNITS;
/**
 * Sisa geseran koreksi setelah satu tick. 0,85 per tick berarti selisih tinggal sekitar
 * seperlimanya setelah 10 tick (167 ms): cukup cepat supaya tidak terasa melayang, cukup
 * pelan supaya tidak terlihat tersentak.
 */
const CORRECTION_KEEP_PER_TICK = 0.85;
/** Geseran koreksi di bawah ini dianggap sudah habis (1 unit = 1/1200 petak). */
const CORRECTION_EPSILON_UNITS = 1;
/** Bobot ukuran jeda input terbaru dalam rata-rata berjalan (0-1). */
const LATENCY_SMOOTHING = 0.2;

/** Satu input lokal yang sudah dikirim tetapi belum dikonfirmasi server. */
interface PendingInput {
  seq: number;
  move: Direction | null;
  sentAtMs: number;
}

/**
 * Mercon "sementara" yang ditampilkan begitu tombol ditekan (keputusan v0.5 langkah 3, 3A).
 * - seq: input yang menaruhnya.
 * - ackedAtTick: tick snapshot yang pertama kali mengonfirmasi input itu. Mercon sementara
 *   dibuang begitu tick itu ikut digambar: saat itu mercon asli (kalau server setuju)
 *   sudah ada di layar, jadi tidak ada frame tanpa mercon.
 */
interface GhostBomb {
  seq: number;
  bomb: BombState;
  ackedAtTick: number | null;
}

/**
 * Prediksi gerak karakter sendiri di klien online (keputusan v0.5 langkah 3, 1A).
 *
 * Dipakai OnlineRoundController:
 *   setiap tick lokal  -> step(): gerakkan karakter dengan input tick ini, simpan inputnya
 *   setiap snapshot    -> reconcile(): ambil posisi server, jalankan ulang input yang
 *                         belum dikonfirmasi (seq > ack), geser halus kalau beda
 *   setiap frame       -> playerFrame() dan ghostBombs() untuk digambar
 *
 * Contoh: input #50..#57 sudah dikirim. Snapshot tiba dengan ack 52 dan posisi server
 * x 6000. Input #53..#57 (5 tick) dijalankan ulang dari x 6000 dengan kecepatan 80 ->
 * x 6400. Kalau prediksi sebelumnya juga 6400, tidak ada yang berubah. Kalau prediksi
 * 6440 (misalnya server sempat mengulang arah lama), selisih 40 unit digeser pelan-pelan.
 *
 * Gerak dihitung dengan stepPlayerMovement dari package game, fungsi yang sama yang
 * dipakai tick() di server, jadi tanpa gangguan jaringan prediksinya tepat sama.
 */
export class Predictor {
  private pending: PendingInput[] = [];
  private ghosts: GhostBomb[] = [];
  private before: PlayerState;
  private after: PlayerState;
  /** Geseran tampilan yang tersisa dari koreksi terakhir, menyusut setiap tick. */
  private offsetX = 0;
  private offsetY = 0;
  private nextGhostId = -1;
  /** Jumlah snapshot yang posisinya beda dari prediksi, untuk panel ?netdebug=1. */
  corrections = 0;
  /** Rata-rata jeda dari input dikirim sampai ack-nya tiba (ms), null sebelum ada ack. */
  latencyMs: number | null = null;

  constructor(
    private readonly playerId: number,
    initial: GameState,
  ) {
    const player = findPlayer(initial, playerId);
    if (player === undefined) {
      throw new Error(`Player ${playerId} is not in the round`);
    }
    this.before = player;
    this.after = player;
  }

  /** Jumlah input yang belum dikonfirmasi server. */
  get pendingCount(): number {
    return this.pending.length;
  }

  /**
   * Satu tick lokal: menggerakkan karakter dengan input tick ini, lalu memasang mercon
   * sementara kalau tombol mercon ditekan dan aturannya mengizinkan.
   *
   * Input: nomor input, arah, tombol mercon, state terbaru dari server (peta, mercon,
   * bahaya arena), dan waktu lokal saat input dikirim.
   * Urutannya sama dengan tick() di server: gerak dulu, baru taruh mercon di posisi baru.
   */
  step(seq: number, move: Direction | null, bomb: boolean, world: GameState, nowMs: number): void {
    this.pending.push({ seq, move, sentAtMs: nowMs });
    if (this.pending.length > MAX_PENDING_INPUTS) {
      this.pending.shift();
    }
    const tickNumber = world.tick + this.pending.length;
    const bombTiles = bombTileIndices(world.map.width, world.bombs);
    this.before = this.after;
    this.after = stepPlayerMovement(this.after, move, world.map, bombTiles, world.hazard, tickNumber);
    if (bomb) {
      this.placeGhostBomb(seq, world);
    }
    this.tickGhosts();
    this.shrinkCorrection();
  }

  /**
   * Snapshot baru tiba. Posisi server menjadi dasar, lalu input yang belum dikonfirmasi
   * dijalankan ulang di atasnya. Selisih dengan prediksi lama menjadi geseran tampilan
   * yang menyusut (atau langsung pindah kalau lebih dari satu petak).
   *
   * Mercon sementara tidak ikut menghalangi saat menjalankan ulang: di server mercon itu
   * baru ada setelah pemain berdiri di petaknya.
   */
  reconcile(server: GameState, ack: number, nowMs: number): void {
    this.measureLatency(ack, nowMs);
    this.pending = this.pending.filter((input) => input.seq > ack);
    for (const ghost of this.ghosts) {
      if (ghost.seq <= ack && ghost.ackedAtTick === null) {
        ghost.ackedAtTick = server.tick;
      }
    }
    const serverPlayer = findPlayer(server, this.playerId);
    if (serverPlayer === undefined) {
      return;
    }
    if (server.phase === "ended") {
      // Setelah ronde selesai pemain tidak bergerak lagi di server, jadi tidak ada yang diprediksi.
      this.pending = [];
      this.resetTo(serverPlayer);
      return;
    }
    const replayed = this.replayPending(serverPlayer, server);
    const dx = this.after.x - replayed.x;
    const dy = this.after.y - replayed.y;
    if (dx !== 0 || dy !== 0) {
      this.corrections += 1;
    }
    if (Math.abs(dx) + Math.abs(dy) > SNAP_DISTANCE_UNITS) {
      this.resetTo(replayed);
      return;
    }
    // Tampilan = posisi + geseran. Posisi pindah sejauh (dx, dy), geseran menambah selisih
    // yang sama, jadi di layar karakter belum berpindah sama sekali di frame ini.
    this.offsetX += dx;
    this.offsetY += dy;
    this.before = { ...this.before, x: this.before.x - dx, y: this.before.y - dy };
    this.after = replayed;
  }

  /**
   * Posisi karakter sendiri untuk digambar. Status, kebal, dan data lain diambil dari
   * `rendered` (pemain di state yang sedang digambar), supaya tetap serempak dengan event
   * seperti ledakan; hanya posisi dan arah hadap yang dari prediksi.
   */
  playerFrame(rendered: PlayerState, alpha: number): PredictedPlayer {
    return {
      before: { ...rendered, x: this.before.x + this.offsetX, y: this.before.y + this.offsetY, facing: this.before.facing },
      after: { ...rendered, x: this.after.x + this.offsetX, y: this.after.y + this.offsetY, facing: this.after.facing },
      alpha,
    };
  }

  /**
   * Mercon sementara yang masih perlu digambar, di atas state yang sedang digambar.
   * Yang sudah dikonfirmasi dan tick konfirmasinya sudah tergambar dibuang di sini.
   */
  ghostBombs(rendered: GameState): BombState[] {
    this.ghosts = this.ghosts.filter((ghost) => ghost.ackedAtTick === null || rendered.tick < ghost.ackedAtTick);
    return this.ghosts
      .filter((ghost) => !rendered.bombs.some((bomb) => bomb.tileX === ghost.bomb.tileX && bomb.tileY === ghost.bomb.tileY))
      .map((ghost) => ghost.bomb);
  }

  private replayPending(serverPlayer: PlayerState, server: GameState): PlayerState {
    const bombTiles = bombTileIndices(server.map.width, server.bombs);
    let player = serverPlayer;
    this.pending.forEach((input, index) => {
      player = stepPlayerMovement(player, input.move, server.map, bombTiles, server.hazard, server.tick + index + 1);
    });
    return player;
  }

  /** Memasang mercon sementara dengan aturan yang sama dengan server (tryPlaceBomb). */
  private placeGhostBomb(seq: number, world: GameState): void {
    const known = [...world.bombs, ...this.ghosts.map((ghost) => ghost.bomb)];
    const bomb = tryPlaceBomb(this.after, known, this.nextGhostId);
    if (bomb === null) {
      return;
    }
    // Id negatif supaya tidak pernah bentrok dengan id mercon dari server.
    this.nextGhostId -= 1;
    this.ghosts.push({ seq, bomb, ackedAtTick: null });
  }

  /** Sumbu mercon sementara ikut berkurang; yang sumbunya habis tanpa konfirmasi dibuang. */
  private tickGhosts(): void {
    this.ghosts = this.ghosts
      .map((ghost) => ({ ...ghost, bomb: { ...ghost.bomb, fuseTicks: ghost.bomb.fuseTicks - 1 } }))
      .filter((ghost) => ghost.bomb.fuseTicks > 0);
  }

  private shrinkCorrection(): void {
    this.offsetX = shrink(this.offsetX);
    this.offsetY = shrink(this.offsetY);
  }

  private resetTo(player: PlayerState): void {
    this.before = player;
    this.after = player;
    this.offsetX = 0;
    this.offsetY = 0;
  }

  private measureLatency(ack: number, nowMs: number): void {
    const acked = this.pending.find((input) => input.seq === ack);
    if (acked === undefined) {
      return;
    }
    const sample = nowMs - acked.sentAtMs;
    this.latencyMs = this.latencyMs === null ? sample : this.latencyMs + (sample - this.latencyMs) * LATENCY_SMOOTHING;
  }
}

function findPlayer(state: GameState, playerId: number): PlayerState | undefined {
  return state.players.find((player) => player.id === playerId);
}

/** Mengecilkan geseran koreksi satu tick, dan membulatkannya ke 0 kalau sudah sangat kecil. */
function shrink(offset: number): number {
  const next = offset * CORRECTION_KEEP_PER_TICK;
  return Math.abs(next) < CORRECTION_EPSILON_UNITS ? 0 : next;
}
