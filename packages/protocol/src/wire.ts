// Format kawat pesan server -> klien (v0.5 langkah 5).
//
// Pesan server tidak dikirim sebagai frame teks JSON satu per satu. Server menulis setiap
// pesan sebagai satu baris JSON (diakhiri WIRE_DELIMITER) ke SATU aliran kompresi
// deflate-raw milik koneksi itu, lalu mengirim byte hasilnya sebagai frame biner. Aliran
// di-flush setelah setiap pesan, jadi byte satu pesan langsung lengkap dan bisa dibuka
// tanpa menunggu pesan berikutnya.
//
//   server: {"type":"snapshot",...}\n  -> deflate (ingat pesan sebelumnya) -> frame biner
//   klien : frame biner -> inflate (ingat juga) -> teks -> dipecah per \n -> JSON
//
// Kenapa tidak memakai kompresi bawaan WebSocket (permessage-deflate): kompresi itu bagian
// dari "amplop" WebSocket dan disepakati saat jabat tangan, sehingga proxy di tengah jalan
// (Cloudflare di depan Render) bisa membuangnya, dan memang membuangnya. Isi frame biner
// diteruskan proxy apa adanya. Penjelasan lengkap: docs/notes/websocket-compression.md.
//
// Batas frame tidak harus sama dengan batas pesan. Klien memperlakukan semua frame sebagai
// satu aliran byte, jadi satu pesan boleh terbagi ke dua frame dan sebaliknya.
//
// Pesan klien -> server tetap frame teks JSON biasa: kecil (input sekitar 50 byte) dan
// tidak sebanding dengan kerja kompresinya.

/** Penutup setiap pesan di dalam aliran. JSON.stringify tidak pernah menghasilkan \n mentah. */
export const WIRE_DELIMITER = "\n";

/** Hasil splitWireLines: baris yang sudah lengkap, dan sisa yang belum ada penutupnya. */
export interface WireLines {
  lines: string[];
  rest: string;
}

/**
 * Memecah teks hasil dekompresi menjadi pesan utuh. Dipanggil decoder klien setiap kali
 * potongan teks baru keluar dari aliran.
 *
 * `pending` adalah sisa potongan sebelumnya yang belum lengkap. Contoh:
 *   splitWireLines('{"a":1}\n{"b"', ':2}\n')  -> lines ['{"b":2}'], rest ''
 * dengan pending '{"b"' dari panggilan sebelumnya yang menghasilkan lines ['{"a":1}'].
 * Baris kosong dibuang.
 */
export function splitWireLines(pending: string, chunk: string): WireLines {
  const parts = (pending + chunk).split(WIRE_DELIMITER);
  const rest = parts.pop() ?? "";
  return { lines: parts.filter((line) => line !== ""), rest };
}
