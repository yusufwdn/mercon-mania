// Aturan nama pemain dan kode room. Dipakai server untuk membersihkan isi pesan, dan
// klien untuk membatasi isian sebelum dikirim, supaya keduanya sepakat.

/** Panjang nama paling banyak, supaya label di atas kepala tetap pendek. */
export const MAX_NAME_LENGTH = 12;

/**
 * Karakter kode room: huruf besar dan angka, tanpa yang gampang tertukar saat dibacakan
 * atau diketik (I, L, 1, O, 0, U). Kode tidak membedakan huruf besar dan kecil:
 * "ktpb7x" sama dengan "KTPB7X".
 * 30 karakter, 6 karakter per kode -> 30^6 = 729.000.000 kemungkinan.
 */
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
export const ROOM_CODE_LENGTH = 6;

/**
 * Membersihkan nama dari pemain: buang karakter kontrol, rapikan spasi, potong ke
 * MAX_NAME_LENGTH. Nama yang kosong setelah dibersihkan diganti `fallback`.
 * Contoh: "  Budi\n  Santoso  " -> "Budi Santoso"; "" -> fallback.
 */
export function sanitizeName(raw: string, fallback: string): string {
  const cleaned = Array.from(raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim())
    .slice(0, MAX_NAME_LENGTH)
    .join("")
    .trim();
  return cleaned === "" ? fallback : cleaned;
}

/**
 * Menyeragamkan kode room yang diketik pemain: huruf besar, tanpa spasi.
 * Output: kode yang valid, atau null kalau panjang atau hurufnya salah.
 * Contoh: " ktpb7x " -> "KTPB7X"; "KT1B7X" -> null (angka 1 tidak dipakai).
 */
export function normalizeRoomCode(raw: string): string | null {
  const code = raw.replace(/\s+/g, "").toUpperCase();
  if (code.length !== ROOM_CODE_LENGTH) {
    return null;
  }
  return Array.from(code).every((char) => ROOM_CODE_ALPHABET.includes(char)) ? code : null;
}

/**
 * Membuat kode room dari angka acak 0 <= random() < 1. `random` disuntikkan supaya test
 * bisa memakai angka tetap; server memakai Math.random.
 */
export function generateRoomCode(random: () => number): string {
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    const index = Math.floor(random() * ROOM_CODE_ALPHABET.length);
    code += ROOM_CODE_ALPHABET[Math.min(index, ROOM_CODE_ALPHABET.length - 1)];
  }
  return code;
}
