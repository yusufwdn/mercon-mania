import type { Direction, PlayerInput } from "@mercon-mania/game";

/**
 * Paling banyak input yang boleh menunggu di antrean, 6 input = 100 ms. Kalau jam klien
 * sedikit lebih cepat dari jam server, antrean pelan-pelan memanjang dan setiap input
 * makin lama menunggu; batas ini membuang input tertua supaya jeda tidak menumpuk.
 */
export const MAX_QUEUED_INPUTS = 6;
/**
 * Panjang jendela pengamatan antrean, 60 tick = 1 detik. Kalau sepanjang jendela antrean
 * tidak pernah kurang dari 2 input, sisanya dianggap mengendap dan dipangkas sampai 1.
 */
export const BACKLOG_WINDOW_TICKS = 60;

/** Satu input bernomor dari klien. */
interface QueuedInput {
  seq: number;
  move: Direction | null;
  bomb: boolean;
}

/**
 * Antrean input satu pemain manusia di server (keputusan v0.5 langkah 3, 2A).
 *
 * Klien mengirim satu input per tick-nya, bernomor urut. Server memakai tepat satu input
 * per tick server, urut nomornya, jadi klien bisa menghitung ulang gerak yang sama persis
 * untuk prediksi. Nomor input terakhir yang dipakai (ack) dikirim balik di snapshot.
 *
 * Dipakai RoomMatch: push() saat pesan input tiba, next() sekali per tick.
 *
 *   klien:  #41 #42 #43 #44 ...      (60 per detik)
 *   antrean:      [#43, #44]
 *   tick server: next() -> #43, ack = 43
 *
 * Kalau antrean kosong (input telat karena jaringan tersendat), arah terakhir dipakai
 * lagi supaya karakter tidak tersendat di layar pemain lain. Tekanan mercon tidak pernah
 * hilang: input yang dibuang menitipkan tekanannya ke input berikutnya.
 *
 * Antrean yang mengendap: input yang datang bergerombol (jitter) membuat antrean memanjang,
 * lalu panjangnya bertahan karena input masuk dan dipakai sama cepat. Setiap input yang
 * menunggu menambah jeda 16,7 ms yang dilihat pemain lain. Karena itu next() mencatat
 * panjang antrean terpendek selama BACKLOG_WINDOW_TICKS; kalau masih 2 atau lebih, input
 * tertua dibuang sampai tinggal 1 sebagai cadangan.
 * Contoh: selama 1 detik antrean selalu 3-5 input -> terpendek 3 -> 2 input tertua dibuang.
 * Klien melihatnya sebagai koreksi kecil (posisi server mundur 2 tick gerak) yang digeser halus.
 */
export class InputQueue {
  private readonly pending: QueuedInput[] = [];
  private lastReceivedSeq = 0;
  private heldMove: Direction | null = null;
  private carriedBomb = false;
  private lastUsedSeq = 0;
  private ticksInWindow = 0;
  private shortestBacklog = Infinity;

  /** Nomor input terakhir yang sudah dipakai (atau dibuang), 0 kalau belum ada. */
  get ack(): number {
    return this.lastUsedSeq;
  }

  /**
   * Mencatat input yang baru tiba. Input yang nomornya tidak lebih besar dari input
   * sebelumnya diabaikan (duplikat atau sisa dari ronde sebelumnya).
   */
  push(seq: number, move: Direction | null, bomb: boolean): void {
    if (seq <= this.lastReceivedSeq) {
      return;
    }
    this.lastReceivedSeq = seq;
    this.pending.push({ seq, move, bomb });
    while (this.pending.length > MAX_QUEUED_INPUTS) {
      const dropped = this.pending.shift();
      this.drop(dropped);
    }
  }

  /** Input untuk satu tick server. */
  next(): PlayerInput {
    const result = this.takeOne();
    // Dipangkas setelah input tick ini dipakai, supaya ack tidak pernah mundur.
    this.watchBacklog();
    return result;
  }

  /** Memakai input tertua, atau mengulang arah terakhir kalau antrean kosong. */
  private takeOne(): PlayerInput {
    const input = this.pending.shift();
    if (input === undefined) {
      const repeated = { move: this.heldMove, placeBomb: this.carriedBomb };
      this.carriedBomb = false;
      return repeated;
    }
    this.heldMove = input.move;
    this.lastUsedSeq = input.seq;
    const placeBomb = input.bomb || this.carriedBomb;
    this.carriedBomb = false;
    return { move: input.move, placeBomb };
  }

  /** Mencatat panjang antrean tick ini, dan memangkas endapan di akhir setiap jendela. */
  private watchBacklog(): void {
    this.shortestBacklog = Math.min(this.shortestBacklog, this.pending.length);
    this.ticksInWindow += 1;
    if (this.ticksInWindow < BACKLOG_WINDOW_TICKS) {
      return;
    }
    for (let i = 1; i < this.shortestBacklog; i++) {
      this.drop(this.pending.shift());
    }
    this.ticksInWindow = 0;
    this.shortestBacklog = Infinity;
  }

  /** Membuang satu input tanpa memakainya, tapi tekanan merconnya tetap dititipkan. */
  private drop(input: QueuedInput | undefined): void {
    if (input === undefined) {
      return;
    }
    this.carriedBomb = this.carriedBomb || input.bomb;
    this.heldMove = input.move;
    this.lastUsedSeq = input.seq;
  }
}
