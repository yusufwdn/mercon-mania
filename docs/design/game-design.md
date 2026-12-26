# Mercon Mania: Game Design Document

Status: Draft v2 (2026-12-25), tampilan 3D

Dokumen ini adalah sumber kebenaran untuk aturan dan konten game. Keputusan teknis
(stack, arsitektur) dicatat terpisah di `docs/decisions/`. Daftar aset yang harus
diproduksi ada di `docs/design/assets.md`.

## 1. Ringkasan

Mercon Mania adalah game arena maze 3D untuk 2 sampai 8 pemain, berjalan di browser.
Pemain adalah bocah kampung di malam takbiran yang saling menjebak dengan mercon di
gang, lapangan, dan pinggir kali. Kena ledakan berarti gosong (gaya kartun), lalu
pemain tersisa terakhir menang.

- Genre: party game arena maze, real-time.
- Platform: browser di laptop/PC (keyboard dan gamepad). Kontrol layar sentuh untuk HP
  menyusul (v0.6).
- Durasi ronde: 3, 4, atau 5 menit (bisa diatur).
- Nada: konyol dan chaos, aman untuk semua umur. Tidak ada darah, kena ledakan
  menghasilkan efek gosong kartun.

## 2. Pilar desain

1. **Main bareng teman itu intinya.** Setiap fitur dinilai dari "apakah ini bikin
   sesi bareng 6-8 orang lebih seru". Pemain yang kalah duluan tetap punya kegiatan
   (lihat pocong, v0.3).
2. **Gampang dipahami dalam 10 detik.** Jalan, taruh mercon, kabur. Kedalaman datang
   dari power-up dan peta, bukan dari kontrol yang rumit.
3. **Khas kampung Indonesia saat Lebaran.** Tema, nama power-up, peta, dan suara
   mengikuti suasana malam takbiran. Tema dibawakan dengan hormat: tidak memakai audio
   takbir sebagai efek suara game.

## 3. Pemain dan kontrol

- Jumlah pemain per ronde: 2 sampai 8. Slot kosong bisa diisi bot.
- Mode lokal (v0.1 sampai v0.4): 1-2 pemain di satu keyboard, ditambah gamepad
  (sampai 4 manusia), sisanya bot.
- Mode online (v0.5): sampai 8 manusia, masing-masing di perangkatnya sendiri.

| Aksi | Pemain 1 | Pemain 2 | Gamepad |
|---|---|---|---|
| Gerak | W A S D | Panah | Stik kiri / D-pad |
| Taruh mercon | Spasi | Enter | Tombol A |

Kalau beberapa arah ditahan bersamaan, arah yang terakhir ditekan yang dipakai. Melepas
arah itu mengembalikan ke arah sebelumnya yang masih ditahan.

Tendang mercon (setelah punya Sandal Jepit, v0.3) dilakukan dengan berjalan menabrak
mercon, tanpa tombol tambahan.

Alur layar (v0.2):

```
Layar judul --Main (Enter)--> Arena --Esc--> Layar judul
     |   ^
Ganti baju (C) / Selesai (Esc)
     v   |
Layar kustomisasi
```

Di belakang layar judul dan kustomisasi, arena tetap berjalan dengan 8 bot sebagai
tontonan. Layar hasil: Spasi atau Enter untuk ronde berikutnya, Esc kembali ke menu.

## 4. Aturan inti

### 4.1 Peta dan petak

- Peta berbentuk grid petak. Ukuran acuan untuk 8 pemain: 21 x 15 petak.
- Seluruh peta selalu terlihat di layar. Kamera perspektif tetap (tidak mengikuti
  pemain), menghadap dari sisi selatan dengan sudut 65 derajat dari bidang datar.
  Jarak kamera menyesuaikan ukuran jendela supaya peta selalu muat.
- Di dunia 3D, 1 petak = 1 unit. Tinggi acuan: tembok pinggir 0,8, tiang 0,6, kardus
  0,6, karakter sekitar 1,3. Blok sengaja lebih rendah dari karakter supaya pemain di
  balik blok tetap terlihat.

Jenis petak:

| Petak | Bisa dilewati | Tahan ledakan | Keterangan |
|---|---|---|---|
| Lantai | Ya | - | Tanah, paving, atau rumput sesuai peta |
| Dinding keras | Tidak | Ya | Tembok, tiang, pagar. Pinggir peta dan pola tiang di dalam |
| Kardus (blok hancur) | Tidak | Tidak | Hancur kena ledakan, kadang menjatuhkan power-up |

Tata letak dasar (bisa berbeda per peta):

- Pinggir peta seluruhnya dinding keras.
- Tiang dinding keras di setiap petak dengan koordinat x dan y genap (pola papan
  catur klasik).
- Sekitar 65% petak lantai sisanya diisi kardus secara acak saat ronde dimulai.
- Titik muncul 8 pemain: 4 pojok dan 4 tengah sisi. Urutannya dipilih supaya pemain
  tersebar rata: 2 pemain di pojok yang berseberangan, 4 pemain di keempat pojok.
- Semua petak lantai yang bisa dicapai dalam 2 langkah dari titik muncul dijamin bebas
  kardus. Contoh pojok kiri atas: (1,1), (2,1), (3,1), (1,2), (1,3). Dengan jangkauan
  awal 2, area ini cukup untuk menaruh mercon pertama lalu berlindung di balik tiang.
- Area aman dikosongkan untuk 8 titik muncul, berapa pun jumlah pemainnya.

### 4.2 Statistik pemain

| Statistik | Awal | Maksimal | Dinaikkan oleh |
|---|---|---|---|
| Jangkauan ledakan | 2 petak | 7 petak | Bubuk Mesiu |
| Jumlah mercon aktif sekaligus | 1 | 6 | Mercon Renteng |
| Kecepatan lari | 4 petak/detik | 7 petak/detik | Sepatu Lebaran |

Batas jangkauan 7 dipilih karena bagian dalam peta 21 x 15 hanya sekitar 19 petak;
tanpa batas, satu mercon bisa menyapu satu baris penuh.

### 4.3 Mercon dan ledakan

- Pemain menaruh mercon di petak tempat ia berdiri. Satu petak hanya bisa berisi
  satu mercon.
- Mercon tidak bisa dilewati, kecuali oleh pemain yang masih berdiri di petak itu
  (biasanya yang baru menaruhnya). Pemain itu bisa berjalan keluar, tetapi tidak bisa
  masuk kembali. Ini otomatis dari aturan gerak yang hanya memeriksa petak berikutnya
  (ADR-0005).
- Sumbu: 2,5 detik, lalu meledak. (Angka awal, diatur ulang saat playtest.)
- Bentuk ledakan: plus (+), menjalar ke 4 arah sejauh jangkauan pemain yang
  menaruhnya.
- Api menyala 0,5 detik. Pemain yang masuk ke api yang masih menyala ikut terkena.

Contoh jangkauan 2:

```
Peta kosong:                 Ada penghalang:

  .  .  *  .  .                .  .  #  .  .      # = dinding keras
  .  .  *  .  .                .  .  .  .  .      K = kardus
  *  *  M  *  *                .  K  M  *  *      M = mercon
  .  .  *  .  .                .  .  *  .  .      * = kena ledakan
  .  .  *  .  .                .  .  *  .  .

  1 tengah + 4 arah x 2        Atas: mentok dinding, 0 petak
  = 9 petak kena               Kiri: kardus hancur, ledakan berhenti di situ
```

Aturan penjalaran per arah, diperiksa petak demi petak dari dekat ke jauh:

1. Dinding keras -> berhenti, petak itu tidak kena.
2. Kardus -> kardus hancur, berhenti di petak itu. Petak kardus tidak ikut menyala,
   supaya power-up yang muncul dari kardus tidak langsung terbakar api yang sama.
3. Mercon lain -> mercon itu ikut meledak saat itu juga (ledakan berantai), api tetap
   menjalar.
4. Power-up tergeletak -> power-up hancur, api tetap menjalar.
5. Pemain -> pemain terkena, api tetap menjalar.

Beberapa mercon yang meledak di tick yang sama memakai peta sebelum ledakan: kardus yang
hancur di tick itu tetap menghalangi mercon lain di tick yang sama.

Bentuk ledakan dimodelkan sebagai data (daftar arah dan jangkauan) supaya varian lain
(jenis mercon, Mercon Tembus) bisa ditambah tanpa membongkar logic.

### 4.4 Gerakan

- Gerakan berbasis lajur: pemain bergerak halus (tidak meloncat petak per petak),
  tetapi selalu berada di garis tengah sebuah baris atau kolom.
- Belok hanya bisa di dekat persimpangan. Kalau pemain menekan arah tegak lurus dan
  jaraknya ke garis tengah lajur tujuan masih dalam toleransi (acuan awal 0,4 petak),
  posisinya digeser otomatis ke lajur itu (corner sliding). Tanpa ini, pemain sering
  tersangkut di sudut tiang.
- Alasan teknis dan detailnya ada di
  `docs/decisions/ADR-0005-lane-based-movement.md`.

### 4.5 Kena ledakan

- v0.1: pemain menjadi gosong (rambut kribo, muka hitam), animasi singkat, lalu
  keluar dari ronde.
- v0.3: setelah gosong, pemain menjadi pocong (Bagian 7).

### 4.6 Akhir ronde

- Pemain atau tim terakhir yang masih hidup menang.
- Semua pemain tersisa gosong bersamaan -> seri.
- Begitu hasil ditentukan, hasil itu dikunci. Mercon dan api tetap berjalan sampai
  layar hasil muncul, tetapi pemain tidak bisa bergerak, menaruh mercon, atau gosong.
- Waktu habis:
  - v0.1 sampai v0.2: semua pemain yang masih hidup dinyatakan seri.
  - v0.3 dan seterusnya: di menit terakhir arena menyempit (Barisan Bedug), sehingga
    ronde hampir selalu punya pemenang sebelum waktu habis.

### 4.7 Bot

Bot memakai aturan yang sama dengan pemain manusia: ia hanya "menekan tombol". Urutan
pertimbangannya:

1. Berdiri di jalur ledakan -> kabur ke petak aman terdekat yang sempat dicapai.
2. Musuh di jalur ledakannya dan masih ada jalan kabur -> taruh mercon (dengan peluang).
3. Power-up dekat yang bisa dicapai lewat petak aman -> ambil.
4. Petak yang kalau dibom mengenai kardus atau musuh -> ke sana, taruh mercon, kabur.
5. Tidak ada apa-apa -> jalan-jalan, kadang mendekati musuh.

Bot tidak pernah menaruh mercon kalau tidak ada jalan kabur.

| | Mudah | Normal | Susah |
|---|---|---|---|
| Berpikir ulang setiap | 0,4 detik | 0,2 detik | 0,1 detik |
| Ragu-ragu | sering | jarang | tidak |
| Sadar ledakan berantai | tidak | ya | ya |
| Menyerang musuh di jalur ledakan | jarang | kadang | kadang, selalu kalau musuh terjebak |
| Menghindari lorong buntu dekat musuh | tidak | tidak | ya |

Angka awal, disetel saat playtest. Pada uji 8 bot, perbedaan antar level masih tipis.

## 5. Power-up

Saat kardus hancur, ada peluang (acuan awal 30%) power-up muncul di petak itu. Pemain
mengambilnya dengan berjalan di atasnya.

- Isi setiap kardus diundi sekali di awal ronde dari seed ronde, bukan saat kardus
  hancur. Hasilnya tidak bergantung pada urutan kardus dihancurkan.
- Ketiga jenis v0.1 punya peluang sama.
- Power-up diambil saat titik tengah pemain masuk ke petaknya. Kalau statistiknya sudah
  mentok, power-up tetap habis tanpa efek.

| Power-up | Efek | Versi |
|---|---|---|
| Bubuk Mesiu | Jangkauan ledakan +1 | v0.1 |
| Mercon Renteng | Jumlah mercon aktif +1 | v0.1 |
| Sepatu Lebaran | Kecepatan lari +1 petak/detik | v0.1 |
| Sandal Jepit | Bisa menendang mercon sampai mentok | v0.3 |
| Mercon Tembus | Ledakan tidak berhenti di kardus (langka) | nanti |

## 6. Karakter dan kustomisasi

Karakter adalah bocah kampung 3D bergaya pion: badan, kepala, dan pakaian dibangun dari
bentuk dasar (silinder, kapsul, bola), dengan mata sederhana. Kustomisasi murni
kosmetik dan tidak memengaruhi statistik.

Slot kustomisasi (daftar item awal, bisa bertambah):

| Slot | Pilihan awal |
|---|---|
| Warna kulit | 5 varian, dari terang sampai gelap |
| Rambut | Cepak, pendek, keriting, belah tengah, panjang diikat |
| Penutup kepala | Tidak ada, peci hitam, peci putih, kerudung, topi |
| Atasan | Baju koko, kaos, kemeja batik (warna bebas) |
| Bawahan | Sarung, celana panjang, rok (warna bebas) |
| Aksesoris | Tidak ada, kacamata, sarung diselempangkan di bahu |

Aturan kombinasi: penutup kepala yang menutup kepala penuh (kerudung) menyembunyikan
rambut.

Cara teknisnya (warna material diganti, penutup kepala dan aksesoris ditempel di titik
kepala, motif sarung dan batik sebagai tekstur, animasi membal dibuat kode) dicatat di
`docs/decisions/ADR-0006-three-js-3d-rendering.md`.

Sejak v0.2:

- Warna atasan, bawahan, dan kerudung dipilih dari palet tetap 12 warna yang tetap
  terbaca di bawah cahaya malam arena, bukan color picker bebas.
- Pemain dikenali dari penanda, bukan dari baju: cincin berwarna slot di bawah kaki dan
  label di atas kepala ("P1" di mode lokal, username di mode online). Warna slot sama
  dengan warna di HUD. Alasannya di `docs/decisions/ADR-0009-player-slot-markers.md`.
- Pilihan pemain keyboard disimpan di browser. Bot memakai baju acak dari seed ronde.
- Di luar tembok arena ada kampung: gang, rumah, lampu hias, dan penonton dengan
  aktivitas acak (menonton, menabuh bedug, kembang api lidi, obor, mondar-mandir) yang
  bereaksi ke ledakan dan pemain gosong. Penonton murni tampilan dan tidak memengaruhi
  permainan.

## 7. Twist

| Twist | Deskripsi | Versi |
|---|---|---|
| Pocong | Pemain yang gosong bangkit sebagai pocong yang bergerak lompat-lompat. Pocong tidak bisa mengambil power-up dan tidak bisa mati lagi, tetapi sesekali bisa menaruh mercon cabe rawit (jangkauan 1, jeda 8 detik). | v0.3 |
| Sandal Jepit | Power-up tendang mercon (Bagian 5). | v0.3 |
| Barisan Bedug | Di menit terakhir, dinding keras muncul berurutan dari pinggir peta ke tengah, menyempitkan arena. Pemain yang tertimpa langsung gosong. | v0.3 |
| Bahaya arena | Kejadian khas tiap peta (Bagian 8). | v0.4 |
| Jenis mercon | Pemain memilih jenis mercon sebelum main: renteng (lurus jauh), air mancur (plus), bantingan (diagonal). Perlu balancing. | v0.6 |

Angka pada tabel (jeda cabe rawit, dan lain-lain) adalah angka awal untuk playtest.

## 8. Peta

| Peta | Suasana | Bahaya arena (v0.4) | Versi |
|---|---|---|---|
| Gang Kampung | Gang sempit di antara rumah, lampu hias | Rombongan takbir keliling naik motor melintas di satu baris setiap 40 detik, didahului tanda peringatan | v0.1 (bahaya v0.4) |
| Lapangan | Lapangan terbuka, beduk di tengah | Mati lampu: hanya area di sekitar pemain dan obor yang terlihat | v0.4 |
| Pinggir Kali | Bantaran kali, jembatan bambu | Air naik bertahap dan menutup baris terbawah | v0.4 |
| Pasar | Lapak-lapak pasar malam | Belum ditentukan | nanti |

Setiap peta punya tata letak dinding keras dan kepadatan kardus sendiri, tetapi
memakai aturan inti yang sama.

## 9. Mode permainan

| Mode | Kondisi menang | Versi |
|---|---|---|
| Bertahan Hidup | Pemain terakhir yang masih hidup | v0.1 |
| THR | Pemain dengan amplop THR terbanyak saat waktu habis | v0.4 |

Draft aturan mode THR: amplop keluar dari kardus yang hancur; pemain yang gosong
menumpahkan setengah amplopnya ke petak sekitar, lalu muncul kembali setelah 3 detik.
Mode ini tidak memakai pocong.

## 10. Pengaturan ronde

Diatur oleh pembuat ronde sebelum main. Di mode lokal berupa layar pengaturan, di mode
online menjadi pengaturan lobby room.

| Pengaturan | Pilihan | Default |
|---|---|---|
| Peta | Daftar peta yang tersedia | Gang Kampung |
| Mode | Bertahan Hidup, THR | Bertahan Hidup |
| Durasi | 3, 4, 5 menit | 3 menit |
| Jumlah ronde | 1, 3, 5 | 3 |
| Isi slot kosong dengan bot | Ya, tidak | Ya |
| Frekuensi power-up | Sedikit, normal, banyak | Normal |

## 11. Visual dan audio

- Gaya: 3D kartun dari bentuk dasar, cahaya hangat malam hari dengan lampu hias,
  bayangan lembut.
- Google Flow dipakai untuk gambar: tekstur permukaan (lantai, tembok, kardus), latar
  lukisan kampung di sekeliling arena, partikel (api, asap, percikan), ikon power-up,
  dan UI. Detail spesifikasi dan daftar lengkap ada di `docs/design/assets.md`.
- Audio: bedug, suara mercon, suasana kampung malam, musik latar ceria. Tidak memakai
  rekaman takbir sebagai efek suara.

## 12. Roadmap versi

| Versi | Isi |
|---|---|
| v0.1 | Peta Gang Kampung, mode Bertahan Hidup, 3 power-up, bot, 1-2 pemain lokal, tekstur dan karakter contoh |
| v0.2 | Layar judul, kustomisasi karakter, penanda slot, jalur aset tekstur (cadangan canvas), kampung dan penonton di luar arena |
| v0.3 | Pocong, Sandal Jepit, Barisan Bedug, layar pengaturan ronde |
| v0.4 | Peta Lapangan dan Pinggir Kali, bahaya arena ketiga peta, mode THR |
| Tahap seni | Aset Google Flow sekaligus: tekstur arena, genteng, motif kain, panorama layar judul, partikel, ikon, logo, musik. Tidak terikat versi, dikerjakan paling lambat sebelum v0.5 |
| v0.5 | Online: room, kode join, sampai 8 pemain |
| v0.6 | Kontrol layar sentuh untuk HP, jenis mercon |

## 13. Pertanyaan terbuka

Diputuskan saat fase yang bersangkutan dimulai.

| Pertanyaan | Kapan |
|---|---|
| Angka toleransi corner sliding yang paling enak dirasakan (acuan awal 0,4 petak) | v0.1, saat playtest gerak |
| Perlu siluet untuk pemain yang tertutup blok, atau sudut kamera dan tinggi blok sudah cukup | v0.1, saat playtest gerak |
| Bentuk rambut dari bentuk dasar (cepak, keriting, dan lain-lain) yang tetap terbaca dari jauh | v0.2 |
| Sistem skor antar ronde dan layar hasil | v0.3 |
| Backend online dan teknik sinkronisasi (prediksi, interpolasi) | v0.5 |
