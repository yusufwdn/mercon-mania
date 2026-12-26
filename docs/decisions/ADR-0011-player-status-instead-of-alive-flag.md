# ADR-0011: Player status instead of an alive flag

Status: Accepted (2026-12-26)

## Context

Sampai v0.2, `PlayerState` punya `alive: boolean`. Pemain yang kena ledakan langsung
`alive: false` dan berhenti ikut bermain. Twist pocong (v0.3) membuat pemain yang kalah
tetap ada di arena dengan aturan sendiri: bangkit 2 detik setelah gosong, bergerak lebih
lambat, tidak bisa mati lagi, tidak bisa mengambil power-up, tidak bisa menendang, dan
menaruh cabe rawit, bukan mercon. Ada tiga keadaan, sedangkan boolean hanya punya dua.

Banyak bagian kode bertanya "boleh melakukan X?": gerak, taruh mercon, gosong kena api,
ambil power-up, hitung pemenang, target bot. Jawabannya berbeda per keadaan.

## Decision

1. `alive: boolean` diganti `status: PlayerStatus` dengan `PlayerStatus = "alive" |
   "burned" | "pocong"`.
2. Pertanyaan yang sering muncul dibungkus fungsi di `pocong.ts`, supaya aturan tidak
   tersebar sebagai perbandingan string:
   - `isAlive(player)`: masih bertanding. Dipakai untuk hitung akhir ronde, gosong kena
     api, dan target bot.
   - `canAct(player)`: boleh bergerak dan menaruh mercon (hidup atau pocong).
3. Data yang hanya berarti untuk keadaan tertentu tetap berupa angka biasa di
   `PlayerState`: `riseTicks` (hitung mundur bangkit) dan `cabeCooldownTicks` (jeda cabe
   rawit). Nilainya 0 kalau tidak dipakai.
4. Twist bisa dimatikan lewat `GameState.rules.pocong`. Kalau mati, pemain tetap
   `burned` sampai ronde selesai, sama seperti perilaku v0.2.

## Alternatives considered

- Tetap `alive: boolean`, ditambah `isPocong: boolean`
  - Pro: perubahan kecil, test lama tidak perlu diubah.
  - Kontra: ada kombinasi tidak masuk akal (`alive: true, isPocong: true`). Setiap
    pemeriksaan harus ingat dua flag.
- Union per keadaan (`{ status: "alive"; bombRange: number } | { status: "pocong";
  cabeCooldownTicks: number } | ...`)
  - Pro: data yang tidak berlaku tidak bisa diakses, dijaga TypeScript.
  - Kontra: setiap pembaruan pemain (gerak, power-up) harus mempersempit tipe dulu.
    Kode jadi jauh lebih panjang untuk keuntungan kecil, karena aturannya sudah
    terkumpul di `pocong.ts`.

## Consequences

- Semua test dan kode yang membaca `alive` diubah ke `status` atau `isAlive`.
- Menambah keadaan baru nanti (misalnya muncul kembali di mode THR, v0.4) cukup
  menambah satu nilai union, lalu TypeScript menunjukkan `switch` yang belum menangani.
- Server online (v0.5) mengirim `status` apa adanya. Tampilan memilih model dari
  nilainya: karakter, karakter gosong, atau pocong.
