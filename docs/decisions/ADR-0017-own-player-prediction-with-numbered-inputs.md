# ADR-0017: Predict only the local player, with numbered inputs and server acks

Status: Accepted (2026-12-27)

## Context

Dengan ADR-0016, karakter sendiri baru bergerak setelah input sampai ke server, diproses,
kembali lewat snapshot, lalu masih ditahan 100 ms untuk interpolasi. Di internet rumah
itu 150-300 ms setelah tombol ditekan, dan terasa berat untuk game yang intinya lari dari
ledakan.

Prediksi berarti klien menghitung sendiri hasil inputnya sambil menunggu server. Supaya
hitungan klien bisa dicocokkan dengan server, klien harus tahu persis input mana yang
sudah dipakai server.

## Decision

1. Yang diprediksi hanya karakter sendiri (keputusan langkah 3 1A). Pemain lain, mercon,
   dan api tetap dari snapshot.
2. Gerak satu pemain dikeluarkan dari `tick()` menjadi `stepPlayerMovement` di
   `packages/game`. Server (lewat `tick()`) dan `Predictor` di klien memanggil fungsi yang
   sama.
3. Klien mengirim tepat satu input per tick lokal (60 per detik, dihitung `TickPacer`),
   bernomor urut (keputusan langkah 3 2A). Server mengantre input per pemain
   (`InputQueue`), memakai tepat satu per tick, dan mengirim nomor input terakhir yang
   dipakai sebagai `ack` di setiap snapshot.
4. Saat snapshot tiba, `Predictor` mengambil posisi server, menjalankan ulang input yang
   nomornya lebih besar dari `ack`, dan menggeser selisihnya dengan halus (sisa 85% per
   tick). Selisih lebih dari satu petak langsung dipindah.
5. Mercon sendiri tampil saat tombol ditekan sebagai mercon sementara, lalu diganti mercon
   asli dari snapshot (keputusan langkah 3 3A).
6. Antrean server dibatasi 6 input, mengulang arah terakhir kalau kosong, menitipkan
   tekanan mercon dari input yang dibuang, dan memangkas antrean yang mengendap
   (terpendek 2 atau lebih selama 1 detik).
7. Simulasi jaringan buruk dipasang di klien: `?lag=`, `?jitter=`, `?netdebug=1`
   (keputusan langkah 3 4A).

## Alternatives considered

- Seluruh game disimulasi di klien lalu diulang kalau snapshot beda (rollback)
  - Pro: semua benda tampil di waktu yang sama.
  - Kontra: snapshot sengaja tidak membawa isi kardus dan seed (ADR-0016), jadi simulasi
    klien pasti melenceng setiap kardus pecah. Input pemain lain juga harus ditebak.
- Input hanya dikirim saat berubah, dengan nomor urut
  - Pro: pesan lebih sedikit.
  - Kontra: lama tombol ditahan harus dipetakan ke tick server, sumber selisih yang paling
    sulit dilacak.
- Mercon menunggu server
  - Pro: tidak pernah salah tampil.
  - Kontra: aksi terpenting di game ini telat 100 ms ditambah ping.
- Simulasi lag di server per koneksi
  - Pro: lebih mirip internet asli.
  - Kontra: perlu cara mengaturnya dari luar, dan semua tab kena sekaligus. Di klien,
    satu tab bisa normal dan tab lain `?lag=200` untuk dibandingkan.

## Consequences

- Karakter sendiri responsif walau ping 200 ms. Tanpa gangguan jaringan, prediksi tepat
  sama dengan server karena fungsi, input, dan urutannya sama.
- Karakter sendiri tampil di "sekarang", benda lain di "100 ms lalu". Mercon lawan yang
  baru ditaruh tepat di depan muncul sedikit telat.
- Kalau server tidak setuju (misalnya tertahan mercon yang belum terlihat), karakter
  bergeser sedikit. Jumlahnya terlihat di panel `?netdebug=1`.
- Setiap perubahan aturan gerak harus tetap lewat `stepPlayerMovement`, kalau tidak
  prediksi dan server berbeda.
- Upload sekitar 60 pesan kecil per detik per pemain.
