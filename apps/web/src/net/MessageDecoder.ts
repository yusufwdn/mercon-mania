import { splitWireLines } from "@mercon-mania/protocol";

/**
 * Blok deflate kosong yang ditandai sebagai blok terakhir (BFINAL=1, Huffman tetap, langsung
 * "akhir blok"). Ini dua byte yang sama dengan yang dikeluarkan zlib saat aliran diakhiri
 * dengan Z_FINISH. Server tidak pernah mengakhiri alirannya (setiap pesan hanya di-flush),
 * jadi finish() menambahkan blok ini sendiri supaya DecompressionStream menganggap aliran
 * selesai dengan benar dan mengeluarkan semua sisa teksnya, bukan membuangnya sebagai
 * aliran terpotong.
 */
const END_OF_STREAM = new Uint8Array([0x03, 0x00]);

/**
 * Pembuka kompresi pesan server untuk SATU koneksi, pasangan MessageEncoder di server
 * (format kawat: packages/protocol/src/wire.ts).
 *
 * Dibuat RoomConnection bersama WebSocket-nya. Setiap frame biner dari server diserahkan
 * lewat push(). Semua frame masuk ke satu DecompressionStream("deflate-raw") bawaan
 * browser yang hidup selama koneksi, jadi konteks kompresinya sama dengan milik server.
 * Teks yang keluar dipecah per baris dan setiap baris JSON utuh diserahkan ke `onLine`,
 * urut sesuai urutan frame.
 *
 * Aliran ini asinkron: onLine dipanggil sedikit setelah push(), bukan di dalamnya. Karena
 * itu RoomConnection menunggu finish() sebelum mengabarkan koneksi tertutup, supaya pesan
 * terakhir dari server tidak tersalip kabar tutup.
 */
export class MessageDecoder {
  private readonly writer: WritableStreamDefaultWriter<BufferSource>;
  /** Selesai saat semua teks sudah dibaca (aliran ditutup atau gagal). */
  private readonly reading: Promise<void>;
  /** Potongan teks terakhir yang belum ada penutup barisnya. */
  private pending = "";
  /** true setelah close(): tidak ada onLine maupun onError lagi. */
  private stopped = false;
  /** true setelah finish() dipanggil: aliran rusak saat itu tidak dilaporkan ke onError. */
  private finishing = false;

  constructor(
    private readonly onLine: (line: string) => void,
    private readonly onError: (error: unknown) => void,
  ) {
    const stream = new DecompressionStream("deflate-raw");
    this.writer = stream.writable.getWriter();
    const reader = stream.readable.pipeThrough(new TextDecoderStream()).getReader();
    this.reading = this.readAll(reader);
  }

  /** Menyerahkan satu frame biner dari server. Diabaikan setelah close(). */
  push(bytes: ArrayBuffer): void {
    if (this.stopped) {
      return;
    }
    this.writer.write(new Uint8Array(bytes)).catch((error: unknown) => this.fail(error));
  }

  /**
   * Menunggu semua frame yang sudah di-push selesai dibuka dan diserahkan ke onLine.
   * Dipanggil saat koneksi tertutup dari sisi server.
   */
  async finish(): Promise<void> {
    if (!this.stopped && !this.finishing) {
      this.finishing = true;
      // Kalau koneksi putus di tengah sebuah frame, aliran memang terpotong dan pesan
      // terakhir yang belum lengkap hilang. Itu wajar untuk koneksi yang putus.
      await this.writer.write(END_OF_STREAM).catch(() => undefined);
      await this.writer.close().catch(() => undefined);
    }
    await this.reading;
  }

  /** Berhenti tanpa menunggu: frame yang belum dibuka dibuang. Dipakai saat kita menutup koneksi. */
  close(): void {
    if (this.stopped) {
      return;
    }
    this.stopped = true;
    this.writer.abort().catch(() => undefined);
  }

  /** Membaca teks hasil dekompresi sampai aliran berakhir, dan memecahnya per baris. */
  private async readAll(reader: ReadableStreamDefaultReader<string>): Promise<void> {
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done || this.stopped) {
          return;
        }
        const { lines, rest } = splitWireLines(this.pending, value);
        this.pending = rest;
        for (const line of lines) {
          if (this.stopped) {
            return;
          }
          this.onLine(line);
        }
      }
    } catch (error: unknown) {
      this.fail(error);
    }
  }

  /** Melaporkan aliran rusak sekali saja, lalu berhenti. Tidak dilaporkan setelah close(). */
  private fail(error: unknown): void {
    if (this.stopped) {
      return;
    }
    this.stopped = true;
    if (!this.finishing) {
      this.onError(error);
    }
  }
}
