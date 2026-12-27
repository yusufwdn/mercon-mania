# v0.5 langkah 3: prediksi gerak pemain sendiri

Hasil akhir:

- Karakter sendiri langsung bergerak saat tombol ditekan, tanpa menunggu server.
  Pemain lain, mercon, dan api tetap digambar dari snapshot 100 ms di belakang server.
- Mercon yang baru ditaruh langsung tampil (mercon sementara), lalu diganti mercon asli
  dari server.
- Simulasi jaringan buruk di klien: `?lag=150`, `?jitter=30`, dan panel `?netdebug=1`
  berisi jeda input, jumlah input yang menunggu, dan jumlah koreksi.

## Alur

```
pencet D -> Predictor.step(): stepPlayerMovement langsung, karakter jalan di layar
        \-> input #57 { move: "right", bomb: false } dikirim ke server

server: antrean [#55, #56, #57] -> satu per tick -> snapshot { ..., ack: 52 }

klien menerima snapshot (ack 52, posisi server x 6000):
  buang input <= 52 dari daftar tunggu
  jalankan ulang #53..#57 dari x 6000 -> x 6400
  prediksi lama juga 6400 -> tidak ada yang berubah
  prediksi lama 6440      -> selisih 40 unit digeser halus beberapa tick
  selisih > 1 petak       -> langsung pindah (misalnya muncul kembali di THR)
```

Supaya "jalankan ulang" memberi hasil yang sama persis dengan server, ada tiga syarat:
fungsi gerak yang sama, input yang sama, dan urutan yang sama. Langkah-langkah di bawah
memenuhi ketiganya.

## Langkah membangun dari nol

### 1. Fungsi gerak yang bisa dipakai sendiri (`packages/game/src/playerStep.ts`)

Gerak satu pemain di `tick()` dikeluarkan menjadi `stepPlayerMovement(player, move, map,
bombTiles, hazard, tickNumber)`, termasuk aturan air pasang (setengah kecepatan di baris
tergenang). `tick()` di server dan `Predictor` di klien memanggil fungsi yang sama.
Hitungan memakai bilangan bulat (ADR-0004), jadi hasilnya sama di Node dan di browser.

### 2. Input bernomor dan antrean server (`apps/server/src/InputQueue.ts`)

- Klien mengirim tepat satu input per tick lokal, bernomor urut. `TickPacer` menghitung
  berapa tick yang jatuh tempo di setiap frame, jadi monitor 60, 120, atau 144 Hz tetap
  mengirim 60 input per detik.
- Server memakai tepat satu input per tick, urut nomornya. Nomor input terakhir yang
  dipakai dikirim balik sebagai `ack` di setiap snapshot.
- Antrean kosong (input telat): arah terakhir dipakai lagi, supaya karakter tidak
  tersendat di layar pemain lain. Tekanan mercon dari input yang dibuang dititipkan ke
  input berikutnya, jadi tidak pernah hilang.
- Antrean paling panjang 6 input (100 ms). Lebih dari itu, input tertua dibuang.
- Antrean yang mengendap: input yang datang bergerombol membuat antrean memanjang lalu
  panjangnya bertahan, karena input masuk dan dipakai sama cepat. Setiap input yang
  menunggu menambah jeda 16,7 ms yang dilihat pemain lain. `watchBacklog()` mencatat
  panjang terpendek selama 60 tick; kalau masih 2 atau lebih, sisanya dipangkas sampai 1.

### 3. Predictor (`apps/web/src/online/Predictor.ts`)

- `step()`: simpan input di daftar tunggu, gerakkan karakter dengan
  `stepPlayerMovement`. Urutannya sama dengan server: gerak dulu, baru taruh mercon.
- `reconcile(server, ack)`: posisi server menjadi dasar, input dengan nomor > ack
  dijalankan ulang. Selisih dengan prediksi lama disimpan sebagai geseran tampilan yang
  menyusut 15% per tick (tinggal sekitar seperlimanya setelah 10 tick, 167 ms).
- Jeda input (`latencyMs`) diukur dari input dikirim sampai ack-nya datang, rata-rata
  berjalan. Ini yang tampil di panel debug.

Karakter sendiri tampil di "sekarang", benda lain di "100 ms lalu". Status karakter
(gosong, kebal) tetap diambil dari state yang sedang digambar, supaya serempak dengan
ledakan; hanya posisi dan arah hadap yang dari prediksi.

### 4. Mercon sementara

`tryPlaceBomb` dipakai dengan aturan yang sama dengan server. Mercon sementara diberi id
negatif supaya tidak bentrok dengan id dari server, sumbunya ikut berkurang, dan dibuang
begitu tick snapshot yang mengonfirmasi inputnya ikut digambar. Pada saat itu mercon asli
sudah ada di layar, jadi tidak ada frame tanpa mercon.

### 5. Simulasi jaringan (`apps/web/src/net/netOptions.ts`)

`DelayLine` menahan setiap pesan keluar dan masuk (`?lag=150` -> 75 ms kirim, 75 ms
terima), termasuk kabar koneksi terbuka dan tertutup. Urutan pesan tidak pernah diubah,
sama seperti WebSocket asli.

## Masalah yang ditemui

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| `ack` sesekali mundur ke nomor yang lebih kecil | Pemangkasan antrean yang mengendap berjalan sebelum input tick itu dipakai, jadi `lastUsedSeq` sempat diisi nomor yang lebih tua | Pemangkasan dipindah ke akhir `next()`, setelah input tick ini dipakai |
| Dengan `?lag=200&jitter=30`, jeda tampak lebih dekat ke batas atas, bukan rata-rata | `DelayLine` sengaja tidak mengubah urutan: pesan dengan jitter kecil menunggu pesan sebelumnya yang jitter-nya besar | Bukan bug. Perilaku ini sama dengan koneksi TCP asli |
| Jeda yang dilihat pemain lain pelan-pelan bertambah setelah jaringan sempat tersendat | Antrean input mengendap di 3-5 input | `watchBacklog()` di `InputQueue` (lihat bagian 2 di atas) |

## Cara mencoba

1. Dua tab di room yang sama. Tab 2 dibuka dengan `&lag=200&netdebug=1` di akhir link.
2. Gerakkan karakter di tab 2: tetap responsif walau ping 200 ms. Angka "koreksi" di
   panel tetap kecil selama tidak ada yang menabrak atau menendang.
3. Bandingkan dengan menonton karakter tab 2 dari tab 1: terlihat sekitar 200-300 ms
   lebih lambat, wajar untuk pemain lain.
4. Eksperimen: di `OnlineRoundController.ts`, gambar karakter sendiri dari snapshot saja
   (abaikan `predicted`). Rasa telat dari 02-snapshots-and-interpolation.md
   kembali.
5. `pnpm --filter @mercon-mania/web test prediction` menjalankan simulasi prediksi tanpa
   browser.

Urutan membaca kode: `packages/game/src/playerStep.ts`, `apps/server/src/InputQueue.ts`,
`InputQueue.test.ts`, `apps/web/src/online/TickPacer.ts`, `Predictor.ts`,
`prediction.test.ts`, `net/netOptions.ts`, `ui/NetDebugPanel.ts`.
