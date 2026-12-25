/**
 * Pembangkit angka acak yang bisa diulang (seeded RNG).
 *
 * Kenapa tidak memakai Math.random(): hasil Math.random() tidak bisa diulang. Logic game
 * harus deterministik, artinya seed yang sama selalu menghasilkan urutan angka yang sama.
 * Dengan begitu peta yang sama bisa dibuat ulang dari seed-nya, test bisa diulang, dan
 * nanti server online bisa menghasilkan peta yang identik dengan klien.
 *
 * Algoritma: mulberry32. Pendek, cepat, dan cukup acak untuk kebutuhan game (bukan untuk
 * kriptografi). State-nya hanya satu bilangan 32-bit, jadi mudah disimpan dan dipulihkan.
 *
 * Dipakai oleh: generateMap() di map.ts. Nanti juga oleh tick() untuk peluang power-up.
 */
export class Rng {
  private state: number;

  /**
   * Input: seed berupa bilangan bulat apa pun. Hanya 32 bit terbawah yang dipakai.
   */
  constructor(seed: number) {
    if (!Number.isInteger(seed)) {
      throw new Error(`Rng seed must be an integer, got ${seed}`);
    }
    // ">>> 0" mengubah angka menjadi bilangan bulat 32-bit tanpa tanda (0 .. 2^32 - 1).
    this.state = seed >>> 0;
  }

  /**
   * Mengembalikan angka desimal acak di rentang [0, 1).
   * Setiap panggilan memajukan state, jadi urutan panggilan menentukan hasil.
   */
  nextFloat(): number {
    // Langkah mulberry32: tambah konstanta, lalu acak bit-nya dengan perkalian dan
    // pergeseran. Math.imul dipakai supaya perkalian tetap 32-bit seperti di bahasa C.
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let mixed = this.state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    const result32 = (mixed ^ (mixed >>> 14)) >>> 0;
    // Bagi dengan 2^32 supaya hasilnya di rentang [0, 1).
    return result32 / 4294967296;
  }

  /**
   * Mengembalikan bilangan bulat acak di rentang [0, maxExclusive).
   * Contoh: nextInt(6) menghasilkan 0, 1, 2, 3, 4, atau 5.
   */
  nextInt(maxExclusive: number): number {
    if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
      throw new Error(`nextInt expects a positive integer, got ${maxExclusive}`);
    }
    return Math.floor(this.nextFloat() * maxExclusive);
  }

  /**
   * Mengembalikan true dengan peluang `probability` (0 sampai 1).
   * Contoh: chance(0.3) bernilai true sekitar 30% dari panggilan.
   */
  chance(probability: number): boolean {
    if (probability < 0 || probability > 1) {
      throw new Error(`chance expects a probability between 0 and 1, got ${probability}`);
    }
    return this.nextFloat() < probability;
  }
}
