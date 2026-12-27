# ADR-0016: Server-authoritative rounds with snapshots and client interpolation

Status: Accepted (2026-12-27)

## Context

Delapan pemain di perangkat berbeda harus melihat ronde yang sama. Game ini deterministik
(seed dan input yang sama memberi hasil yang sama, ADR-0004), jadi ada dua model umum:
semua klien menjalankan `tick()` sendiri dan hanya bertukar input (lockstep atau
rollback), atau satu server menjalankan ronde dan mengirim hasilnya (snapshot).

Ada juga data rahasia: isi kardus (`hiddenPowerUps`, `hiddenEnvelopes`) dan seed lemparan
penonton serta bahaya arena. Klien yang tahu data itu bisa curang.

## Decision

1. Server yang memutuskan (keputusan v0.5 3A). `RoomMatch` menjalankan `tick()` 60 kali
   per detik dengan input pemain dan bot, lalu mengirim snapshot setiap 3 tick (20 kali
   per detik) beserta event sejak snapshot sebelumnya.
2. Snapshot adalah `GameState` utuh tanpa isi kardus, dengan kedua seed diganti 0, dan peta
   ditulis sebagai string satu huruf per petak (`toSnapshot`). Tidak ada pengiriman
   selisih.
3. Klien tidak menjalankan `tick()`. `ServerClock` memperkirakan tick server dari waktu
   kedatangan snapshot, dan klien menggambar 6 tick (100 ms, dua jarak snapshot) di
   belakang perkiraan itu. `SnapshotBuffer` memberi dua snapshot yang mengapit tick itu ke
   `GameView.draw(previous, current, alpha)` yang sudah ada sejak v0.1.
4. Event dilepas saat snapshot pembawanya menjadi `current`, supaya suara dan perubahan
   state tampil di frame yang sama.
5. Pengecualian satu-satunya, gerak karakter sendiri, diatur ADR-0017.

## Alternatives considered

- Lockstep (semua klien menjalankan `tick()`, menunggu input semua pemain)
  - Pro: data yang dikirim kecil, hanya input.
  - Kontra: semua klien harus tahu isi kardus dan seed. Satu pemain yang lag membuat
    semua pemain ikut menunggu.
- Rollback (lockstep yang menebak input lawan lalu mengulang kalau salah)
  - Pro: terasa responsif tanpa menunggu.
  - Kontra: tetap membuka isi kardus, dan mengulang beberapa tick untuk 8 pemain di setiap
    koreksi jauh lebih rumit.
- Snapshot berisi selisih saja
  - Pro: lebih kecil.
  - Kontra: klien harus menyusun state dari potongan dan menangani snapshot yang hilang.
    Dengan peta 315 byte dan kompresi (ADR-0019), snapshot utuh sudah cukup kecil.

## Consequences

- Isi kardus tidak pernah keluar dari server; klien mengetahuinya dari event saat kardus
  hancur, sama seperti pemain.
- Pemain lain, mercon, dan api tampil sekitar 100 ms ditambah setengah ping di belakang
  server. Ini wajar untuk model ini dan hampir tidak terasa untuk benda lain, tapi terasa
  untuk karakter sendiri, sehingga butuh ADR-0017.
- Snapshot yang telat membuat gambar berhenti di snapshot terakhir, tidak menebak.
- Aturan game tetap ditulis sekali di `packages/game`; server dan mode lokal memakai
  `tick()` yang sama.
