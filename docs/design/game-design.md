# Mercon Mania: Game Design Document

Status: Draft v5 (2026-12-27), tampilan 3D, peta, bahaya arena, mode THR v0.4, dan main online v0.5

Dokumen ini adalah sumber kebenaran untuk aturan dan konten game. Keputusan teknis
(stack, arsitektur) dicatat terpisah di `docs/decisions/`. Daftar aset yang harus
diproduksi ada di `docs/design/assets.md`.

## 1. Ringkasan

Mercon Mania adalah game arena maze 3D untuk 2 sampai 8 pemain, berjalan di browser.
Pemain adalah bocah kampung di malam takbiran yang saling menjebak dengan mercon di
gang, lapangan, dan pinggir kali. Kena ledakan berarti gosong (gaya kartun). Di mode
Bertahan Hidup pemain tersisa terakhir menang; di mode THR pemegang amplop THR terbanyak
saat waktu habis yang menang.

- Genre: party game arena maze, real-time.
- Platform: browser di laptop/PC (keyboard) dan HP posisi landscape (layar sentuh, v0.6).
  Gamepad direncanakan tetapi belum dibuat.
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
- Mode lokal (v0.1 sampai v0.4): 1-2 pemain di satu keyboard, sisanya bot. Gamepad
  (sampai 4 manusia) direncanakan tetapi belum dibuat.
- Mode online (v0.5): sampai 8 manusia, satu orang per perangkat. Slot kosong diisi bot
  kalau host memilih Diisi bot. Di perangkat sendiri, kedua set tombol keyboard bisa
  dipakai.

| Aksi | Pemain 1 | Pemain 2 | Gamepad (belum dibuat) |
|---|---|---|---|
| Gerak | W A S D | Panah | Stik kiri / D-pad |
| Taruh mercon | Spasi | Enter | Tombol A |

Kalau beberapa arah ditahan bersamaan, arah yang terakhir ditekan yang dipakai. Melepas
arah itu mengembalikan ke arah sebelumnya yang masih ditahan.

Layar sentuh (v0.6, ADR-0022): joystick mengambang di separuh kiri layar untuk gerak
empat arah, tombol DOR di kanan bawah untuk menaruh mercon. Kontrol sentuh muncul
otomatis begitu layar disentuh, hilang lagi kalau keyboard dipakai, dan digabung ke
pemain 1. Menu, Kamera, Peta baru, efek suara, dan musik ada di tombol kecil kiri atas.
HP dipakai landscape; saat dipegang tegak muncul layar "Putar HP kamu".

Tendang mercon (setelah punya Sandal Jepit, v0.3) dilakukan dengan berjalan menabrak
mercon, tanpa tombol tambahan.

Alur layar (v0.3):

```
Layar judul --Main (Enter)--> Ronde --hasil + skor--> Ronde berikutnya ... --> Juara
   |   ^                        |                                              |
   |   |                       Esc                       Spasi: rangkaian baru |
   |   +------------------------+----------------------------------------------+
   |
   +-- Main online (O)   v0.5, lihat di bawah
   +-- Atur ronde (S)    Bagian 10
   +-- Cara main (H)     tujuan, tombol, power-up, tingkat mercon, twist, aturan juara
   +-- Ganti baju (C)    Bagian 6
```

Alur main online (v0.5):

```
Main online --Bikin room--> Lobby (kode 6 karakter, link ?room=KODE) --host Mulai-->
   |                          ^   anggota: nama, baju, Siap             Ronde ... Juara
   +--ketik kode, Gabung------+                                            |
                              +-------- kembali ke lobby setelah juara ----+
```

Host mengatur pengaturan ronde di lobby (Bagian 10). Layar hasil online tidak punya
tombol lanjut: ronde berikutnya mulai sendiri setelah 8 detik. Pemain yang koneksinya
putus dimainkan bot sementara dan bisa masuk lagi ke ronde yang sama.

Tombol V selama ronde (lokal dan online) mengganti kamera: miring atau tepat dari atas.

Di belakang menu, arena tetap berjalan dengan bot sebagai tontonan. Layar hasil:
Spasi atau Enter untuk lanjut, Esc kembali ke menu (skor rangkaian dibuang). R saat
ronde berjalan mengulang ronde itu dengan peta baru tanpa mengubah skor.

## 4. Aturan inti

### 4.1 Peta dan petak

- Peta berbentuk grid petak. Ukuran acuan untuk 8 pemain: 21 x 15 petak.
- Seluruh peta selalu terlihat di layar. Kamera perspektif tetap (tidak mengikuti
  pemain), menghadap dari sisi selatan dengan sudut 65 derajat dari bidang datar.
  Jarak kamera menyesuaikan ukuran jendela supaya peta selalu muat.
- Tombol V selama ronde mengganti kamera ke tampilan tepat dari atas (90 derajat) dan
  kembali lagi. Kamera hanya miring maju-mundur, tidak pernah berputar, jadi arah tombol
  tetap sama dengan arah layar. Pilihannya disimpan di browser.
- Di dunia 3D, 1 petak = 1 unit. Tinggi acuan: tembok pinggir 0,8, tiang 0,6, kardus
  0,6, karakter sekitar 1,3. Blok sengaja lebih rendah dari karakter supaya pemain di
  balik blok tetap terlihat.

Jenis petak:

| Petak | Bisa dilewati | Tahan ledakan | Keterangan |
|---|---|---|---|
| Lantai | Ya | - | Tanah, paving, atau rumput sesuai peta |
| Dinding keras | Tidak | Ya | Tembok, tiang, pagar. Pinggir peta dan pola tiang di dalam |
| Kardus (blok hancur) | Tidak | Tidak | Hancur kena ledakan, kadang menjatuhkan power-up |

Tata letak dasar (bisa berbeda per peta, Bagian 8):

- Pinggir peta seluruhnya dinding keras.
- Gang Kampung: tiang dinding keras di setiap petak dengan koordinat x dan y genap (pola
  papan catur klasik). Peta lain memakai cetakan tembok sendiri.
- Sekitar 60-65% petak lantai sisanya (tergantung peta) diisi kardus secara acak saat
  ronde dimulai.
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

Bentuk ledakan dimodelkan sebagai data (tabel `BLAST_RULES` di `bombs.ts`, ADR-0021),
jadi aturan di atas berlaku untuk semua bentuk dengan dua pengecualian yang ditulis di
tabelnya:

| Bentuk | Arah | Jangkauan | Pengecualian |
|---|---|---|---|
| Plus (bawaan) | 4 arah lurus | jangkauan pemain | - |
| Kembang Api Roket | 2 arah lurus di sumbu hadap pemain saat menaruh | jangkauan pemain + 2, paling jauh 9 | - |
| Kembang Api Kincir | 4 arah diagonal | jangkauan pemain | Melompati dinding di dalam arena (tiang); pagar arena tetap menghentikan |
| Mercon Tembus | 4 arah lurus | jangkauan pemain | Kardus hancur lalu api jalan terus; petak kardus tetap tidak menyala |

Bentuk dan sumbu disalin ke mercon saat ditaruh, sama seperti jangkauan. Cabe rawit
pocong dan Lemparan Penonton selalu berbentuk plus. Contoh di tempat terbuka dengan
jangkauan 2 (M = mercon, X = api):

```
plus          roket (hadap kanan)    kincir
. . X . .     . . . . . . . . .      X . . . X
. . X . .     . . . . . . . . .      . X . X .
X X M X X     X X X X M X X X X      . . M . .
. . X . .     . . . . . . . . .      . X . X .
. . X . .     . . . . . . . . .      X . . . X
```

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
- v0.4, mode THR: separuh amplop tumpah, lalu pemain muncul kembali di titik awalnya
  3 detik kemudian (Bagian 9).

### 4.6 Akhir ronde

Aturan di bawah untuk mode Bertahan Hidup. Ronde mode THR selalu berjalan sampai waktu
habis (Bagian 9).

- Pemain atau tim terakhir yang masih hidup menang. Pocong tidak dihitung hidup.
- Semua pemain tersisa gosong bersamaan -> seri.
- Begitu hasil ditentukan, hasil itu dikunci. Mercon dan api tetap berjalan sampai
  layar hasil muncul, tetapi pemain tidak bisa bergerak, menaruh mercon, atau gosong.
- Waktu habis: semua pemain yang masih hidup dinyatakan seri. Kalau hanya satu yang
  hidup, ia menang. Sejak v0.3, Lemparan Penonton di menit terakhir (Bagian 7) membuat
  bertahan di satu tempat sampai waktu habis jadi berbahaya.

### 4.8 Skor antar ronde (v0.3)

Satu rangkaian terdiri dari 1, 3, atau 5 ronde (Bagian 10).

- Pemenang ronde mendapat 1 poin. Seri tidak memberi poin. Di mode THR pemenang ronde
  adalah satu-satunya pemegang amplop terbanyak; kalau terbanyaknya sama, seri.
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
  masing-masing 3, Sandal Jepit dan setiap jenis mercon 1 (langka). Dari total 13,
  setiap power-up statistik sekitar 23% dan setiap power-up langka sekitar 7,7%.
- Power-up diambil saat titik tengah pemain masuk ke petaknya. Kalau statistiknya sudah
  mentok, power-up tetap habis tanpa efek.

| Power-up | Efek | Versi |
|---|---|---|
| Bubuk Mesiu | Jangkauan ledakan +1 | v0.1 |
| Mercon Renteng | Jumlah mercon aktif +1 | v0.1 |
| Sepatu Lebaran | Kecepatan lari +1 petak/detik | v0.1 |
| Sandal Jepit | Bisa menendang mercon sampai mentok | v0.3 |
| Kembang Api Roket | Bentuk ledakan jadi roket: lurus searah hadap, jangkauan +2 | v0.6 |
| Kembang Api Kincir | Bentuk ledakan jadi kincir: 4 arah diagonal, melompati tiang | v0.6 |
| Mercon Tembus | Bentuk ledakan jadi tembus: plus yang menembus kardus | v0.6 |

Aturan jenis mercon (aturan bentuknya di Bagian 4.3):

- Jenis yang terakhir diambil yang berlaku, sampai mengambil jenis lain. Tidak bisa
  kembali ke bentuk plus dalam ronde itu.
- Tetap terbawa saat muncul kembali di mode THR, sama seperti power-up lain.
- Mercon yang sudah ditaruh tidak berubah bentuk.
- HUD menulis nama jenis di belakang statistik, contoh `P1  Api 3  Mercon 2  Lari 5  Roket`.
- Model mercon menunjukkan jenisnya: roket rebah searah ledakan dengan moncong kuning,
  kincir dengan baling-baling merah muda ke arah diagonal, tembus dengan paku perak.
- Keseimbangan dicek dengan simulasi bot: `pnpm --filter @mercon-mania/game sim:blast`.

Aturan tendangan (Sandal Jepit):

- Pemain hidup yang punya Sandal Jepit menendang dengan berjalan menabrak mercon yang
  sedang diam, kalau petak sesudah mercon itu kosong.
- Mercon meluncur 10 petak per detik, petak demi petak, sampai berhenti di depan
  tembok, kardus, mercon lain, pemain, atau power-up. Sumbunya tetap berjalan, jadi
  mercon bisa meledak di tengah jalan.
- Mercon tanpa pemilik (Lemparan Penonton) juga bisa ditendang. Pocong tidak bisa
  menendang.
- Alasan teknisnya di `docs/decisions/ADR-0012-tile-stepped-bomb-slides.md`.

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
  label di atas kepala ("P1" di mode lokal, nama pemain di mode online). Warna slot sama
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
| Lemparan Penonton | Di 60 detik terakhir, penonton di luar arena melempar mercon ke arena. Jeda lemparan menyempit dari 3 detik ke 0,5 detik. Setiap lemparan mengincar satu pemain hidup yang diundi (pocong dan pemain gosong tidak diincar), lalu petak tujuannya diundi dari petak lantai kosong yang berjarak 0 sampai 5 petak (Manhattan) dari pemain itu, termasuk petak tempat ia berdiri. Kalau tidak ada pemain hidup atau semua petak di sekitarnya terisi, petak diundi dari seluruh arena. Petak tujuan ditandai cincin merah selama mercon terbang (1 detik); setelah mendarat, mercon meledak 1,5 detik kemudian dengan jangkauan 2. Mercon lemparan tidak punya pemilik dan memakai aturan mercon biasa. Urutan undian berasal dari seed ronde. | v0.3, sasaran dekat pemain sejak v0.6 |
| Bahaya arena | Kejadian khas tiap peta (Bagian 8). Kemunculan pertama di detik acak 15-30 (dari seed ronde), lalu setiap 20 detik dihitung dari awal kemunculan sebelumnya. Setiap kemunculan didahului peringatan 2 detik (tanda di arena, banner, dan suara). Bahaya yang sedang berjalan saat ronde selesai dihentikan. | v0.4 |
| Jenis mercon | Kembang Api Roket, Kembang Api Kincir, dan Mercon Tembus mengubah bentuk ledakan pemain (Bagian 4.3). Didapat sebagai power-up dari kardus (Bagian 5), bukan dipilih sebelum main: pilihan di lobby membuat satu jenis selalu paling untung untuk tiap peta, sedangkan sebagai power-up semua pemain mulai sama dan jenis yang kuat tetap langka. | v0.6 |

Angka pada tabel (jeda cabe rawit, jeda lemparan, dan lain-lain) adalah angka awal
untuk playtest. Pocong, Lemparan Penonton, dan Bahaya arena bisa dimatikan di
pengaturan ronde.

Lemparan Penonton menggantikan rencana awal Barisan Bedug (dinding keras muncul dari
pinggir ke tengah di menit terakhir). Tujuannya sama, yaitu membuat menit terakhir
tidak bisa dilewati dengan diam, tetapi lebih nyambung dengan penonton kampung yang
sudah ada di luar arena dan lebih mudah dipahami.

## 8. Peta

Semua peta berukuran 21 x 15 dengan 8 titik muncul di tempat yang sama. Tembok tiap peta
tetap, kardusnya diundi dari seed ronde.

| Peta | Tata letak | Bahaya arena (v0.4) | Versi |
|---|---|---|---|
| Gang Kampung | Pola tiang klasik, kardus 65%. Di luar arena: rumah kampung dan lampu hias | Rombongan takbir bermotor (3 motor) melintasi satu lorong ganjil 10 petak per detik dari kiri atau kanan. Jejaknya berupa api 0,3 detik per petak: pemain gosong, mercon terpicu, kardus hancur dan isinya jatuh. Peringatan: garis merah di lorong itu dan klakson | v0.1 (bahaya v0.4) |
| Lapangan | Terbuka, tiang jarang, bedug besar (3 petak) di tengah dengan lantai bebas kardus di sekelilingnya, kardus 60%. Di luar arena: rumput, masjid, tenda, gerobak, motor, umbul-umbul | Mati lampu 6 detik: yang terlihat hanya cahaya di sekitar pemain hidup, 4 obor di pojok, percikan sumbu, dan api. Bot tidak terpengaruh. Peringatan: lampu byar-pet | v0.4 |
| Pinggir Kali | Bagian atas berpola tiang dengan pagar bambu dua petak, tiga baris bawah tepian kali tanpa tiang, kardus 60%. Di luar arena: rumah di utara, kali lebar dengan perahu di selatan, pohon pisang, rumpun bambu, gubuk | Air pasang naik dari bawah sampai 3 baris (1,5 detik per baris), bertahan 3 detik, lalu surut. Di air pemain berjalan setengah kecepatan dan mercon melempem (hilang tanpa meledak, jatah mercon kembali). Peringatan: riak air | v0.4 |
| Pasar | Lapak-lapak pasar malam | Belum ditentukan | nanti |

Properti di dalam arena (bedug, pagar bambu) hanya tampilan; di aturan mereka dinding
keras biasa.

## 9. Mode permainan

| Mode | Kondisi menang | Versi |
|---|---|---|
| Bertahan Hidup | Pemain terakhir yang masih hidup | v0.1 |
| THR | Pemain dengan amplop THR terbanyak saat waktu habis | v0.4 |

Aturan mode THR:

- Kardus yang tidak berisi power-up berpeluang 50% berisi 1 amplop. Amplop keluar saat
  kardus hancur (oleh ledakan atau rombongan motor) dan diambil dengan berjalan di
  atasnya. Ledakan tidak menghancurkan amplop.
- Pemain yang gosong menumpahkan separuh amplopnya, dibulatkan ke atas, ke petak lantai
  dalam 2 langkah dari tempatnya (tidak menembus tembok atau kardus). Amplop yang jatuh
  di petak yang sama menumpuk.
- 3 detik kemudian pemain muncul kembali di titik muncul miliknya, kebal api selama
  2 detik (badannya berkedip). Power-up yang sudah dikumpulkan tetap dipegang.
- Ronde selalu berjalan sampai waktu habis. Pemegang amplop terbanyak menang ronde;
  kalau terbanyaknya sama (termasuk semua 0), seri. Amplop pemain yang sedang gosong
  tetap dihitung.
- Pocong tidak dipakai. Lemparan Penonton dan Bahaya arena tetap berlaku sesuai
  pengaturan.

## 10. Pengaturan ronde

Diatur oleh pembuat ronde sebelum main. Di mode lokal berupa layar Atur ronde (v0.3),
disimpan di browser. Di mode online menjadi pengaturan lobby room.

| Pengaturan | Pilihan | Default |
|---|---|---|
| Peta | Gang Kampung, Lapangan, Pinggir Kali, Acak tiap ronde (diundi dari seed) | Acak tiap ronde |
| Mode | Bertahan Hidup, THR | Bertahan Hidup |
| Durasi | 3, 4, 5 menit | 3 menit |
| Jumlah ronde | 1, 3, 5 | 3 |
| Isi slot kosong dengan bot | Lokal: jumlah pemain total 2-8, slot setelah pemain keyboard diisi bot. Online: ya, tidak | Lokal: 8 pemain |
| Level bot | Mudah, normal, susah | Normal |
| Frekuensi power-up | Sedikit, normal, banyak | Normal |
| Pocong | Nyala, mati (tidak dipakai di mode THR) | Nyala |
| Lemparan Penonton | Nyala, mati | Nyala |
| Bahaya arena | Nyala, mati | Nyala |

Untuk dev, pengaturan lokal bisa ditimpa lewat URL (`?players=`, `?humans=`, `?bots=`,
`?time=`, `?rounds=`, `?map=`, `?mode=`, `?hazards=`). Nilai dari URL tidak disimpan.

## 11. Visual dan audio

- Gaya: 3D kartun dari bentuk dasar, cahaya hangat malam hari dengan lampu hias,
  bayangan lembut.
- Google Flow dipakai untuk gambar: tekstur permukaan (lantai, tembok, kardus), latar
  lukisan kampung di sekeliling arena, partikel (api, asap, percikan), ikon power-up,
  dan UI. Detail spesifikasi dan daftar lengkap ada di `docs/design/assets.md`.
- Audio: bedug, suara mercon, suasana kampung malam (jangkrik, dengung keramaian),
  musik latar ceria (dua lagu, dipilih di layar Pengaturan, ADR-0020). Suara mulai sebagai
  sintesis dan bisa diganti file satu per satu (`docs/design/assets.md` Bagian 9). Tidak
  memakai rekaman takbir sebagai efek suara.

## 12. Roadmap versi

| Versi | Isi |
|---|---|
| v0.1 | Peta Gang Kampung, mode Bertahan Hidup, 3 power-up, bot, 1-2 pemain lokal, tekstur dan karakter contoh |
| v0.2 | Layar judul, kustomisasi karakter, penanda slot, jalur aset tekstur (cadangan canvas), kampung dan penonton di luar arena |
| v0.3 | Pocong, Sandal Jepit, Lemparan Penonton, tingkat mercon, layar Atur ronde dan Cara main, skor antar ronde |
| v0.4 | Peta Lapangan dan Pinggir Kali, bahaya arena ketiga peta, mode THR |
| Tahap seni | Aset Google Flow sekaligus: tekstur arena, genteng, motif kain, panorama layar judul, partikel, ikon, logo, musik. Tidak terikat versi. Online dikerjakan lebih dulu (keputusan v0.5), aset menyusul paling lambat sebelum rilis publik |
| v0.5 | Online: room, kode join 6 karakter, sampai 8 pemain, prediksi gerak, sambung ulang, daftar pemain dan ping, mode kamera, deploy |
| v0.6 | Kontrol layar sentuh untuk HP, lemparan penonton mengincar pemain, file efek suara dan musik latar, bentuk ledakan dan power-up jenis mercon |

## 13. Pertanyaan terbuka

Diputuskan saat fase yang bersangkutan dimulai.

| Pertanyaan | Kapan |
|---|---|
| Angka toleransi corner sliding yang paling enak dirasakan (acuan awal 0,4 petak) | v0.1, saat playtest gerak |
| Perlu siluet untuk pemain yang tertutup blok, atau sudut kamera dan tinggi blok sudah cukup | v0.1, saat playtest gerak |
| Bentuk rambut dari bentuk dasar (cepak, keriting, dan lain-lain) yang tetap terbaca dari jauh | v0.2 |
| Backend online dan teknik sinkronisasi (prediksi, interpolasi) | Terjawab di v0.5: ADR-0015 sampai ADR-0019 |
