import { constants, createDeflateRaw, type DeflateRaw } from "node:zlib";
import { WIRE_DELIMITER } from "@mercon-mania/protocol";

/**
 * Pengompres pesan untuk SATU koneksi, sesuai format kawat di packages/protocol/src/wire.ts.
 *
 * Dibuat main.ts setiap ada WebSocket baru dan ditutup saat koneksinya tertutup. Setiap
 * write() memasukkan satu pesan JSON ke aliran deflate-raw yang hidup selama koneksi.
 * Karena alirannya sama, kompresor "ingat" sekitar 32 KB data terakhir: snapshot yang
 * hampir sama dengan snapshot sebelumnya ditulis sebagai rujukan ke snapshot itu, jadi
 * 3,5 KB JSON menjadi sekitar 140 byte.
 *
 * Opsi flush Z_SYNC_FLUSH membuat setiap write langsung mengeluarkan byte pesan itu sampai
 * lengkap (tanpa menunggu pesan berikutnya), tapi konteks kompresinya tetap disimpan.
 * Byte yang keluar diserahkan ke `onBytes` dalam urutan yang sama dengan urutan write,
 * dan main.ts mengirimnya sebagai frame biner.
 *
 * Kompresi zlib berjalan di thread terpisah, jadi onBytes dipanggil sedikit setelah
 * write(), bukan di dalamnya.
 */
export class MessageEncoder {
  private readonly stream: DeflateRaw;

  constructor(onBytes: (bytes: Buffer) => void) {
    this.stream = createDeflateRaw({ flush: constants.Z_SYNC_FLUSH });
    this.stream.on("data", (bytes: Buffer) => onBytes(bytes));
    this.stream.on("error", (error: Error) => console.warn("Message encoder error:", error.message));
  }

  /** Memasukkan satu pesan (teks JSON tanpa baris baru) ke aliran. Diabaikan setelah close(). */
  write(json: string): void {
    if (this.stream.destroyed) {
      return;
    }
    this.stream.write(json + WIRE_DELIMITER);
  }

  /** Menutup aliran dan melepas memori zlib-nya (sekitar 256 KB per koneksi). */
  close(): void {
    this.stream.destroy();
  }
}
