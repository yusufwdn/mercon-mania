# ADR-0015: Node + ws room server with a shared protocol package

Status: Accepted (2026-12-27)

## Context

v0.5 menambah main online sampai 8 orang. Butuh server yang menyimpan room, menjalankan
ronde 60 tick per detik, dan bicara dengan browser lewat WebSocket. Logic game sudah
TypeScript murni tanpa DOM di `packages/game` (ADR-0001), jadi bisa dijalankan di Node apa
adanya.

Pertanyaannya: memakai framework multiplayer atau menulis sendiri, dan di mana bentuk
pesan klien <-> server ditulis supaya kedua sisi tidak bisa berbeda.

## Decision

1. Server di `apps/server`: Node + library `ws`, tanpa framework room (keputusan v0.5 2A).
   Logika room ditulis di `RoomServer` dan `Room`, yang hanya mengenal antarmuka
   `ClientConnection { id, send(message) }`. `main.ts` satu-satunya file yang tahu soal
   `ws`.
2. Paket baru `packages/protocol` dipakai klien dan server: union `ClientMessage` dan
   `ServerMessage`, pemeriksa `parseClientMessage` dan `parseServerMessage`, aturan nama
   dan kode room, `RoomSettings`, dan `toSnapshot`/`fromSnapshot`.
3. Pesan berupa JSON. Semua pesan dari luar diperiksa isian per isian; pesan rusak
   dijawab `badMessage`, tidak pernah melempar Error. Ukuran pesan klien dibatasi
   4096 byte di `WebSocketServer` (`maxPayload`).
4. `PROTOCOL_VERSION` dikirim saat masuk room dan dinaikkan setiap bentuk pesan berubah.
   Versi yang beda ditolak dengan `versionMismatch`.
5. Satu orang per perangkat di mode online (keputusan v0.5 6A). Mode lokal dua pemain di
   satu keyboard tetap ada.

## Alternatives considered

- Colyseus
  - Pro: room, matchmaking, dan sinkronisasi state sudah jadi.
  - Kontra: state disinkronkan lewat schema class milik Colyseus, sedangkan `GameState`
    kita data biasa yang dibuat ulang setiap tick. State harus dibungkus ulang dan
    sebagian besar bagian yang ingin dipelajari tersembunyi di framework.
- Cloudflare Durable Objects atau PartyKit
  - Pro: deploy mudah, satu objek per room.
  - Kontra: runtime bukan Node (tanpa `ws` dan tanpa server yang `listen`), loop 60 tick
    per detik yang terus berjalan tidak cocok dengan model biayanya (lihat ADR-0019), dan
    debugging lokal lebih rumit.
- Format pesan biner sejak awal
  - Pro: lebih kecil.
  - Kontra: lebih sulit dibaca saat debugging. Ukuran snapshot belakangan diselesaikan
    dengan kompresi tanpa mengubah format (ADR-0019).

## Consequences

- Satu perubahan bentuk pesan langsung ditandai TypeScript di klien dan server.
- `Room` dan `RoomServer` dites dengan koneksi palsu dan jam buatan, tanpa jaringan.
- Urusan room, sambung ulang, dan validasi ditulis sendiri. Itu kode yang lebih banyak,
  tapi juga bahan belajar utama v0.5.
- Room hanya ada di memori satu proses. Server yang dimulai ulang menghapus semua room,
  dan menjalankan lebih dari satu proses server butuh perubahan arsitektur.
