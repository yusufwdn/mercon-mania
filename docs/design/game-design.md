# Mercon Mania: Game Design Document

Status: Draft v3 (2026-12-26), tampilan 3D, twist v0.3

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

Alur layar (v0.3):

```
Layar judul --Main (Enter)--> Ronde --hasil + skor--> Ronde berikutnya ... --> Juara
   |   ^                        |                                              |
   |   |                       Esc                       Spasi: rangkaian baru |
   |   +------------------------+----------------------------------------------+
   |
   +-- Atur ronde (S)    Bagian 10
   +-- Cara main (H)     tujuan, tombol, power-up, tingkat mercon, twist, aturan juara
   +-- Ganti baju (C)    Bagian 6
```

Di belakang menu, arena tetap berjalan dengan bot sebagai tontonan. Layar hasil:
Spasi atau Enter untuk lanjut, Esc kembali ke menu (skor rangkaian dibuang). R saat
ronde berjalan mengulang ronde itu dengan peta baru tanpa mengubah skor.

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
- Bentuk mercon menunjukkan jangkauannya (v0.3), supaya pemain bisa menilai bahaya
  mercon lawan:

| Tingkat | Jangkauan | Tampilan |
|---|---|---|
| Biasa | 2 | Merah, 2 pita kuning |
| Kuat | 3-4 | Oranye, 3 pita, 15% lebih besar |
| Dahsyat | 5-7 | Ungu, 4 pita emas menyala, 30% lebih besar |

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
- v0.3: 2 detik setelah gosong, pemain bangkit sebagai pocong di petak tempat ia gosong
  (Bagian 7). Kalau twist pocong dimatikan, pemain tetap gosong sampai ronde selesai.

### 4.6 Akhir ronde

- Pemain atau tim terakhir yang masih hidup menang. Pocong tidak dihitung hidup.
- Semua pemain tersisa gosong bersamaan -> seri.
- Begitu hasil ditentukan, hasil itu dikunci. Mercon dan api tetap berjalan sampai
  layar hasil muncul, tetapi pemain tidak bisa bergerak, menaruh mercon, atau gosong.
- Waktu habis: semua pemain yang masih hidup dinyatakan seri. Kalau hanya satu yang
  hidup, ia menang. Sejak v0.3, Lemparan Penonton di menit terakhir (Bagian 7) membuat
  bertahan di satu tempat sampai waktu habis jadi berbahaya.

### 4.8 Skor antar ronde (v0.3)

Satu rangkaian terdiri dari 1, 3, atau 5 ronde (Bagian 10).

- Pemenang ronde mendapat 1 poin. Seri tidak memberi poin.
- Pemain yang lebih dulu mengumpulkan poin lebih dari setengah jumlah ronde jadi juara
  (1 ronde -> 1 poin, 3 -> 2, 5 -> 3). Ronde sisanya tidak dimainkan.
- Kalau semua ronde sudah dimainkan dan hanya satu pemain dengan poin terbanyak, ia
  juara walau belum mencapai lebih dari setengah.
- Kalau poin terbanyak masih seri, dimainkan ronde penentuan (semua pemain ikut) sampai
  ada satu pemimpin.
- Layar hasil menampilkan papan skor. Setelah juara, Spasi memulai rangkaian baru.

### 4.7 Bot

Bot memakai aturan yang sama dengan pemain manusia: ia hanya "menekan tombol". Urutan
pertimbangannya:

1. Berdiri di jalur ledakan -> kabur ke petak aman terdekat yang sempat dicapai.
2. Musuh di jalur ledakannya dan masih ada jalan kabur -> taruh mercon (dengan peluang).
3. Power-up dekat yang bisa dicapai lewat petak aman -> ambil.
4. Petak yang kalau dibom mengenai kardus atau musuh -> ke sana, taruh mercon, kabur.
5. Tidak ada apa-apa -> jalan-jalan, kadang mendekati musuh.

Bot tidak pernah menaruh mercon kalau tidak ada jalan kabur.

Sejak v0.3:

- Mercon yang meluncur dihitung meledak di petak tempat luncurannya diperkirakan
  berakhir, bukan di petaknya sekarang.
- Petak tujuan Lemparan Penonton dihitung berbahaya sejak ditandai, jadi bot sudah
  menyingkir sebelum mercon mendarat.
- Bot yang jadi pocong mengejar pemain hidup terdekat dan menaruh cabe rawit kalau ada
  pemain hidup di jangkauannya.
- Bot belum menendang mercon dengan sengaja.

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
- Peluang kardus berisi power-up mengikuti pengaturan frekuensi: sedikit 15%, normal
  30%, banyak 45%.
- Jenisnya diundi dengan bobot: Bubuk Mesiu, Mercon Renteng, dan Sepatu Lebaran
  masing-masing 3, Sandal Jepit 1 (langka).
- Power-up diambil saat titik tengah pemain masuk ke petaknya. Kalau statistiknya sudah
  mentok, power-up tetap habis tanpa efek.

| Power-up | Efek | Versi |
|---|---|---|
| Bubuk Mesiu | Jangkauan ledakan +1 | v0.1 |
| Mercon Renteng | Jumlah mercon aktif +1 | v0.1 |
| Sepatu Lebaran | Kecepatan lari +1 petak/detik | v0.1 |
| Sandal Jepit | Bisa menendang mercon sampai mentok | v0.3 |

Aturan tendangan (Sandal Jepit):

- Pemain hidup yang punya Sandal Jepit menendang dengan berjalan menabrak mercon yang
  sedang diam, kalau petak sesudah mercon itu kosong.
- Mercon meluncur 10 petak per detik, petak demi petak, sampai berhenti di depan
  tembok, kardus, mercon lain, pemain, atau power-up. Sumbunya tetap berjalan, jadi
  mercon bisa meledak di tengah jalan.
- Mercon tanpa pemilik (Lemparan Penonton) juga bisa ditendang. Pocong tidak bisa
  menendang.
- Alasan teknisnya di `docs/decisions/ADR-0012-tile-stepped-bomb-slides.md`.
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
| Pocong | Pemain yang gosong bangkit 2 detik kemudian sebagai pocong tembus pandang yang bergerak lompat-lompat (3 petak/detik, tidak terpengaruh power-up). Pocong tidak bisa mengambil power-up, menendang, atau mati lagi, tetapi bisa menaruh mercon cabe rawit (jangkauan 1, jeda 8 detik). Cabe rawit memakai aturan ledakan biasa: menghancurkan kardus, membuat pemain hidup gosong, dan memicu ledakan berantai. | v0.3 |
| Sandal Jepit | Power-up tendang mercon (Bagian 5). | v0.3 |
| Lemparan Penonton | Di 60 detik terakhir, penonton di luar arena melempar mercon ke petak lantai acak yang kosong. Jeda lemparan menyempit dari 3 detik ke 0,5 detik. Petak tujuan ditandai cincin merah selama mercon terbang (1 detik); setelah mendarat, mercon meledak 1,5 detik kemudian dengan jangkauan 2. Mercon lemparan tidak punya pemilik dan memakai aturan mercon biasa. Urutan petak diundi dari seed ronde. | v0.3 |
| Bahaya arena | Kejadian khas tiap peta (Bagian 8). | v0.4 |
| Jenis mercon | Pemain memilih jenis mercon sebelum main: renteng (lurus jauh), air mancur (plus), bantingan (diagonal). Perlu balancing. | v0.6 |

Angka pada tabel (jeda cabe rawit, jeda lemparan, dan lain-lain) adalah angka awal
untuk playtest. Pocong dan Lemparan Penonton bisa dimatikan di pengaturan ronde.

Lemparan Penonton menggantikan rencana awal Barisan Bedug (dinding keras muncul dari
pinggir ke tengah di menit terakhir). Tujuannya sama, yaitu membuat menit terakhir
tidak bisa dilewati dengan diam, tetapi lebih nyambung dengan penonton kampung yang
sudah ada di luar arena dan lebih mudah dipahami.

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

Diatur oleh pembuat ronde sebelum main. Di mode lokal berupa layar Atur ronde (v0.3),
disimpan di browser. Di mode online menjadi pengaturan lobby room.

| Pengaturan | Pilihan | Default |
|---|---|---|
| Peta | Daftar peta yang tersedia (v0.3: hanya Gang Kampung, terkunci) | Gang Kampung |
| Mode | Bertahan Hidup, THR (v0.3: hanya Bertahan Hidup, terkunci) | Bertahan Hidup |
| Durasi | 3, 4, 5 menit | 3 menit |
| Jumlah ronde | 1, 3, 5 | 3 |
| Isi slot kosong dengan bot | Lokal: jumlah pemain total 2-8, slot setelah pemain keyboard diisi bot. Online: ya, tidak | Lokal: 8 pemain |
| Level bot | Mudah, normal, susah | Normal |
| Frekuensi power-up | Sedikit, normal, banyak | Normal |
| Pocong | Nyala, mati | Nyala |
| Lemparan Penonton | Nyala, mati | Nyala |

Untuk dev, pengaturan lokal bisa ditimpa lewat URL (`?players=`, `?humans=`, `?bots=`,
`?time=`, `?rounds=`). Nilai dari URL tidak disimpan.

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
| v0.3 | Pocong, Sandal Jepit, Lemparan Penonton, tingkat mercon, layar Atur ronde dan Cara main, skor antar ronde |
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
| Backend online dan teknik sinkronisasi (prediksi, interpolasi) | v0.5 |
