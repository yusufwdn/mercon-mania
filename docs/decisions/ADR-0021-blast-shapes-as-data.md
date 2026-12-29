# ADR-0021: Blast shapes as data, copied onto the bomb at placement

Status: Accepted (2026-12-29)

## Context

v0.6 menambah tiga jenis mercon yang didapat sebagai power-up dari kardus: Kembang Api
Roket (lurus jauh), Kembang Api Kincir (diagonal), dan Mercon Tembus (plus yang tembus
kardus). Sampai sekarang `computeBlastArea` hanya mengenal bentuk plus, dan fungsi ini
dipakai bersama oleh `updateBombs`, perhitungan bahaya bot (`bot/danger.ts`), dan
pilihan tempat menaruh mercon bot (`Bot.ts`). Klien online juga menggambar dari state
yang sama.

Ada tiga hal yang harus diputuskan: di mana aturan bentuk disimpan, kapan bentuk
sebuah mercon ditentukan, dan bagaimana Kincir memperlakukan tiang. Di pola tiang klasik,
semua petak diagonal dari persimpangan adalah tiang, jadi Kincir yang berhenti di tiang
tidak akan pernah menyala.

## Decision

1. Bentuk ledakan adalah data: tabel `BLAST_RULES` di `bombs.ts` berisi arah,
   tambahan jangkauan, jangkauan maksimum, dan dua saklar (`passesCrates`,
   `jumpsInnerWalls`) untuk setiap `BlastType`. `computeBlastArea` tetap satu loop yang
   membaca tabel itu, tanpa cabang per jenis.
2. `PlayerState.blastType` menyimpan bentuk yang sedang dipegang pemain ("plus" di awal
   ronde). Saat mercon ditaruh, `blastType` dan `axis` (dari arah hadap) disalin ke
   `BombState`, sama seperti `range`. Mercon yang sudah ditaruh atau ditendang tidak
   berubah bentuk walaupun pemiliknya mengambil power-up lain.
3. Satu fungsi `blastShapeFor(player)` menentukan bentuk mercon baru, dipakai
   `tryPlaceBomb` dan mercon khayalan bot, supaya keduanya tidak bisa berbeda.
4. Kincir melompati dinding di dalam arena (tiang, dan tembok dari cetakan peta) tanpa
   menyalakannya, tetapi berhenti di pagar arena (`isMapBorder`). Langkah yang melompat
   tetap dihitung dalam jangkauan.
5. Roket memakai jangkauan mercon + 2, paling jauh 9, dihitung saat meledak. `range`
   di mercon tetap jangkauan pemain, jadi warna pita (tingkat jangkauan) tetap sama arti.
6. Cabe rawit pocong dan Lemparan Penonton selalu plus (`PLUS_BLAST`).
7. Versi protokol naik ke 8 karena bentuk state di snapshot berubah.

## Alternatives considered

- Satu fungsi per bentuk (`plusBlast`, `roketBlast`, ...)
  - Pro: tiap aturan bisa dibaca sendiri.
  - Kontra: loop dan aturan dinding, kardus, dan pinggir peta tersalin empat kali, jadi
    perbaikan di satu bentuk mudah lupa di bentuk lain.
- Bentuk dibaca dari pemain saat meledak, bukan disalin ke mercon
  - Pro: state mercon tidak bertambah.
  - Kontra: mercon yang sudah ditaruh berubah bentuk saat pemiliknya mengambil power-up,
    dan lawan tidak bisa menebak ledakan dari mercon yang terlihat.
- Kincir berhenti di tiang seperti bentuk lain
  - Pro: aturan dinding sama untuk semua bentuk.
  - Kontra: di persimpangan pola tiang klasik keempat diagonalnya tiang, jadi Kincir
    hanya membakar petaknya sendiri.
- Roket menyimpan jangkauan yang sudah ditambah di `range`
  - Pro: tidak ada tambahan saat meledak.
  - Kontra: tampilan memakai `range` untuk warna pita, jadi roket terlihat seperti
    mercon dengan Bubuk Mesiu lebih banyak.

## Consequences

- Bentuk baru cukup satu baris di `BLAST_RULES` plus nilai di `BlastType`; bot dan
  klien online langsung mengikuti karena memakai `computeBlastArea` yang sama.
- Bot memperkirakan sumbu roket dari arah hadapnya sekarang. Bot tidak menengok dulu
  sebelum menaruh mercon, jadi perkiraan bisa meleset satu sumbu kalau bot berbelok di
  petak tujuan. Perhitungan bahaya untuk mercon yang sudah ditaruh tetap tepat.
- Mercon Tembus bisa menghancurkan beberapa kardus sekaligus. Petak kardus tetap tidak
  menyala, jadi power-up yang muncul dari kardus-kardus itu selamat.
- Untuk mencoba tanpa mencari power-up: `?give=roket`, `?give=kincir`, atau
  `?give=tembus` di main lokal.
- Aturan bentuk dites di `packages/game/src/blastShapes.test.ts`.
