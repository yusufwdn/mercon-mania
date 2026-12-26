# ADR-0012: Kicked bombs move tile by tile

Status: Accepted (2026-12-26)

## Context

Sandal Jepit (v0.3) membuat pemain bisa menendang mercon sampai mentok. Mercon yang
meluncur harus bisa berhenti di depan tembok, kardus, mercon lain, pemain, dan
power-up, bisa meledak di tengah jalan, dan bisa memicu atau dipicu ledakan berantai.
Bot juga perlu tahu di mana mercon itu akan meledak supaya bisa menghindar.

Logic game memakai satuan bulat dan tick tetap (ADR-0004), dan mercon selama ini
disimpan per petak (`tileX`, `tileY`). Ledakan, halangan gerak, dan peta bahaya bot
semuanya membaca posisi petak itu.

## Decision

1. Mercon yang meluncur tetap disimpan di satu petak. Ditambah dua isian:
   `slide: Direction | null` (arah luncuran) dan `slideTicks` (hitung mundur ke langkah
   berikutnya).
2. Setiap `SLIDE_TICKS_PER_TILE` (6 tick, artinya 10 petak per detik) mercon pindah
   satu petak, atau berhenti kalau petak berikutnya terhalang (`isSlideBlocked`).
3. Tendangan langsung memindahkan mercon satu petak, supaya pemain yang menendang tidak
   lagi tertahan oleh mercon itu di tick berikutnya.
4. `slideBombs` dijalankan sebelum sumbu dan ledakan diproses, jadi mercon yang masuk ke
   petak berapi meledak di tick itu juga, dengan aturan ledakan yang sudah ada.
5. Tampilan menggambar mercon "tertinggal" di belakang petaknya sejauh
   `slideTicks / SLIDE_TICKS_PER_TILE`, supaya gerakannya terlihat halus.
6. `predictBlastTile` menjalankan aturan yang sama ke depan untuk peta bahaya bot.
   Test memastikan perkiraan itu sama dengan petak ledakan sebenarnya.

## Alternatives considered

- Posisi mercon dalam satuan halus (x, y seperti pemain)
  - Pro: gerakan di logic sendiri sudah halus.
  - Kontra: ledakan, halangan gerak, peta bahaya, dan render perlu membulatkan posisi
    ke petak di banyak tempat, dengan kasus tepi saat mercon berada di antara dua petak
    (meledak di petak mana, menghalangi petak mana).
- Mercon langsung teleport ke petak terakhir saat ditendang
  - Pro: paling sederhana.
  - Kontra: tidak bisa dihentikan pemain yang masuk ke jalurnya, tidak bisa meledak di
    tengah jalan, dan lawan tidak punya waktu bereaksi.

## Consequences

- Semua kode yang membaca posisi mercon tetap bekerja tanpa perubahan, karena posisinya
  tetap petak.
- Kecepatan luncuran terikat ke kelipatan tick per petak. 6 tick sudah cukup cepat;
  kalau perlu diubah, cukup satu konstanta.
- Bot belum menendang dengan sengaja (keputusan v0.3 7A). Kalau nanti ditambah, bot bisa
  memakai `predictBlastTile` untuk menilai tendangan.
