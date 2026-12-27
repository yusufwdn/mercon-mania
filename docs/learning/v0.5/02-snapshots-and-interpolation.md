# v0.5 langkah 2: ronde online, snapshot, dan interpolasi

Hasil akhir:

- Host menekan Mulai, semua anggota masuk arena yang sama. Slot kosong diisi bot kalau
  pengaturan "Slot kosong" = Diisi bot.
- Server yang menjalankan `tick()` (60 per detik) dan mengirim snapshot 20 kali per detik.
  Klien hanya menggambar, sekitar 100 ms di belakang server, dan menghaluskan gerak di
  antara dua snapshot.
- Rangkaian ronde dan skor diatur server: layar hasil menghitung mundur 8 detik, lalu
  ronde berikutnya mulai sendiri, atau semua kembali ke lobby kalau sudah ada juara.

## Siapa yang memutuskan

```
klien                            server (RoomMatch)
keyboard -> input -------------> antrean input per pemain
                                 tick() 60x/detik  <- bot.decide() untuk kursi bot
          <---- snapshot ------  setiap 3 tick: toSnapshot(state) + event + ack
SnapshotBuffer -> GameView
(digambar 6 tick di belakang)
```

Server memegang satu-satunya `GameState` yang benar (keputusan v0.5 3A, ADR-0016). Isi
kardus tidak pernah keluar dari server, dan pemain yang lag tidak membuat pemain lain ikut
menunggu.

## Langkah membangun dari nol

### 1. Snapshot (`packages/protocol/src/snapshot.ts`)

`toSnapshot(state)` adalah `GameState` yang aman dikirim:

- `hiddenPowerUps` dan `hiddenEnvelopes` dibuang. Klien tahu isi kardus dari event
  `powerUpSpawned` atau `envelopeSpawned` saat kardus hancur, sama seperti pemain.
- Seed lemparan penonton dan seed bahaya arena diganti 0, supaya klien tidak bisa
  menghitung lebih awal di mana lemparan atau bahaya berikutnya datang.
- Petak peta ditulis sebagai satu string, satu huruf per petak: 21 x 15 = 315 byte.

Rencana awal mengirim peta sekali lalu hanya selisihnya. Dengan peta 315 byte, snapshot
utuh (sekitar 3,5 KB JSON untuk 8 pemain) jauh lebih sederhana: klien tidak perlu menyusun
state dari potongan, dan snapshot yang hilang tidak merusak apa-apa. Ukurannya dipangkas
belakangan dengan kompresi (06-deploy.md).

### 2. Ronde di server (`apps/server/src/RoomMatch.ts`)

- `advance(nowMs)` dipanggil setiap 4 ms. Waktu yang lewat ditampung di akumulator, lalu
  `runOneTick()` dijalankan sebanyak tick yang jatuh tempo (1 tick = 16,7 ms). Pola yang
  sama dengan `MatchRunner` di mode lokal (ADR-0004).
- Akumulator dibatasi 15 tick. Kalau server sempat tersendat (laptop tidur), ronde tidak
  melompat beberapa detik sekaligus; waktu yang hilang dibuang.
- `collectInputs()`: kursi bot memakai `bot.decide(state)`, kursi manusia mengambil dari
  antreannya (03-client-prediction.md).
- Setiap 3 tick, `broadcastSnapshot()` mengirim snapshot dan event sejak snapshot
  sebelumnya. Saat ronde selesai, snapshot terakhir langsung dikirim supaya event
  `roundEnded` tidak menunggu.

### 3. Rangkaian ronde (`apps/server/src/Room.ts`)

- `startSeries`: hanya host, semua anggota lain siap, dan minimal 2 manusia kalau slot
  kosong tidak diisi bot.
- `planSeats`: dengan bot, playerId = slot (8 pemain). Tanpa bot, anggota diberi playerId
  0, 1, 2, ... urut slot, karena titik muncul diambil dari depan. Contoh: anggota di slot
  0 dan 3 -> playerId [0, 1].
- Setelah ronde selesai: `recordRound`, kirim `roundOver`, tunggu `ROUND_GAP_MS` (8 detik),
  lalu `startMatch()` dengan seed baru, atau `endSeries()` kalau `seriesChampion` sudah ada.

### 4. Klien: jam dan buffer (`apps/web/src/online/`)

Jam browser dan jam server tidak sama, jadi `ServerClock` menyimpan selisihnya:

```
offset = waktu lokal saat snapshot tiba - tick x 16,7 ms

snapshot tick 60 tiba di waktu lokal 5000 ms -> offset 4000
waktu lokal 5050 ms -> tick server sekitar (5050 - 4000) / 16,7 = 63
yang digambar: 63 - 6 = tick 57
```

- Snapshot yang tiba lebih cepat dari perkiraan langsung dipakai (jaringan sedang lancar).
  Yang terlambat hanya menggeser perkiraan 5% per snapshot, supaya satu paket tersendat
  tidak membuat gambar tersentak mundur.
- Jeda 6 tick (100 ms) = dua jarak snapshot. Selalu ada snapshot "berikutnya" untuk
  dituju walau satu snapshot telat sedikit.

`SnapshotBuffer.sample(renderTick)` mencari dua snapshot yang mengapit tick yang digambar:

```
snapshot tick 57 dan 60, digambar tick 58 -> previous 57, current 60, alpha 1/3
```

`GameView.draw(previous, current, alpha)` sudah bisa menghaluskan dua state sejak v0.1,
jadi tampilan tidak berubah sama sekali. Event (suara, ledakan) dilepas saat snapshot
pembawanya menjadi `current`, supaya kardus hilang dan suara kardus pecah muncul di frame
yang sama. Kalau snapshot berikutnya belum datang, gambar berhenti di snapshot terakhir,
tidak menebak.

### 5. Controller (`apps/web/src/online/OnlineRoundController.ts`)

Mengambil pesan ronde dari `OnlineScreen`, membuat `OnlineMatch` saat `roundStarted`,
menggambar setiap frame, dan menampilkan HUD, banner peta, suara, dan layar hasil. Layar
hasil online tidak punya tombol lanjut: server yang memulai ronde berikutnya, klien hanya
menghitung mundur.

## Masalah yang ditemui

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Karakter sendiri terasa telat, sekitar 100 ms ditambah ping | Input harus ke server dan kembali lewat snapshot, lalu snapshot masih ditahan 100 ms untuk interpolasi | Disengaja sebagai titik berhenti: langkah ini membuat lag-nya terasa dulu. Diselesaikan dengan prediksi di 03-client-prediction.md |

## Cara mencoba

1. `pnpm dev` dan `pnpm dev:server`, dua tab di room yang sama, host menekan Mulai.
2. Gerakkan karakter di tab 1 dan lihat tab 2: gerak lawan halus walau datanya hanya
   20 kali per detik.
3. Eksperimen: ubah `INTERPOLATION_DELAY_TICKS` di `ServerClock.ts` jadi 0. Pemain lain
   mulai tersendat karena tidak ada snapshot berikutnya untuk dituju. Kembalikan setelah
   mencoba.
4. Eksperimen: ubah `SNAPSHOT_EVERY_TICKS` di `RoomMatch.ts` jadi 12 (5 per detik).
   Gerak masih tersambung, tetapi tikungan terpotong dan ledakan terasa telat.

Urutan membaca kode: `packages/protocol/src/snapshot.ts`, `apps/server/src/RoomMatch.ts`,
`Room.ts` (`startSeries`, `advanceSeries`, `planSeats`), `RoomMatch.test.ts`,
`apps/web/src/online/ServerClock.ts`, `SnapshotBuffer.ts`, `OnlineMatch.ts`,
`OnlineRoundController.ts`.
