# v0.6 langkah 6: power-up jenis mercon dan simulasi bot

Hasil akhir:

- Tiga power-up baru dari kardus: Kembang Api Roket, Kembang Api Kincir, dan Mercon
  Tembus. Mengambilnya mengganti bentuk ledakan pemain ke bentuk dari langkah 5.
- Setiap bentuk punya model mercon sendiri di arena, ikon power-up sendiri, dan namanya
  tampil di HUD (`P1  Api 2  Mercon 1  Lari 4  Roket`).
- Halaman baru "Jenis mercon" di Cara main memperagakan ketiga bentuk.
- Script `sim:blast` mengadu bot dengan bentuk berbeda untuk memeriksa tidak ada bentuk
  yang dominan.

Aturan lengkap (bobot, siapa yang menang kalau ambil dua) ada di `game-design.md`
Bagian 5.

## Kenapa power-up, bukan dipilih di lobby

Rencana awal v0.6 membuat pemain memilih jenis mercon sebelum main. Rencana itu diganti
sebelum kode ditulis, karena pilihan di lobby mudah melahirkan strategi dominan:

- Tembus adalah plus yang menembus kardus, tanpa kekurangan. Kalau bisa dipilih, semua
  orang memilihnya, kecuali diberi kekurangan buatan.
- Pilihan terbaik tergantung peta. Di peta bertiang, roket menyapu lorong dua kali lebih
  jauh dari plus tanpa rugi, karena dua arah lainnya memang tertutup tiang. Sebelum ronde
  semua orang akan memilih bentuk yang sama untuk peta itu.
- Menyeimbangkan pilihan butuh data main yang banyak, sulit dikumpulkan untuk game yang
  dimainkan bareng teman.

Sebagai power-up, semua pemain mulai dengan perlengkapan yang sama. Bentuk yang lebih kuat
tetap aman selama langka, dan keputusannya pindah ke dalam ronde: ambil atau tidak, dan
jangan berdiri sejajar dengan pemain yang baru mengambil roket.

## Bentuk besar

```
kardus hancur -> hiddenPowerUps -> power-up tergeletak (rollPowerUp, POWER_UP_WEIGHTS)
pemain menginjak -> applyPowerUp(player, "kincir") -> player.blastType = "kincir"
taruh mercon      -> blastShapeFor(player) -> BombState.blastType       (langkah 5)

apps/web
  GameView -> buildBomb(range, blastType, axis)    model mercon per bentuk
  effects  -> ikon power-up roket / kincir / tembus
  Hud      -> describePlayer: "... Lari 4  Kincir"
  Cara main -> blastTypesScene: computeBlastArea di peta kecil, tiap 3,2 detik ganti bentuk
```

## Langkah membangun dari nol

### 1. Logic power-up (`packages/game/src/powerups.ts`, `state.ts`)

- `PowerUpKind` ditambah `"roket" | "kincir" | "tembus"`, dan `POWER_UP_KINDS` ikut.
- `BLAST_POWER_UPS` memetakan jenis power-up ke `BlastType`. Dipakai simulasi untuk
  membuang power-up jenis mercon dari isi kardus.
- `POWER_UP_WEIGHTS`: bobot 3, 3, 3 untuk statistik, 1 untuk Sandal Jepit, dan 1 untuk
  setiap jenis mercon. Total 13, jadi setiap jenis mercon sekitar 1/13 = 7,7% isi kardus.
- `applyPowerUp` untuk ketiganya: `{ ...player, blastType: kind }`.
  - Yang terakhir diambil yang berlaku. Ambil kincir lalu tembus -> tembus.
  - Mercon yang sudah ditaruh tidak berubah, karena bentuknya disalin saat ditaruh.
  - Di mode THR, pemain yang muncul kembali tetap memegang jenisnya, karena respawn
    (`thr.ts`) hanya mengganti posisi, arah hadap, status, dan masa kebal. Statistik
    power-up lain juga tetap.

### 2. Model mercon (`apps/web/src/render/effects.ts`)

`buildBomb(range, blastType, axis)` tetap memakai badan mercon yang sama, lalu menambah
ciri per bentuk:

- roket (`buildLyingRoket`): tabung tidur searah sumbu ledakan, moncong kuning di kedua
  ujung. Mercon dengan sumbu vertical diputar 90 derajat.
- kincir (`addKincirBlades`): empat bilah merah muda menunjuk ke diagonal.
- tembus (`addTembusSpikes`): empat paku perak menunjuk lurus.

Warna pita tetap menunjukkan tingkat jangkauan seperti sebelumnya. `GameView` memanggil
`buildBomb(bomb.range, bomb.blastType, bomb.axis)`, jadi model mengikuti data mercon,
bukan data pemain.

### 3. Ikon, HUD, dan Cara main

- Ikon power-up dibuat dari bentuk kode: roket kembang api di alas kuning, kincir kertas di
  alas merah muda, mercon berpaku di alas perak. Baris penggantinya untuk tahap seni
  dicatat di `assets.md`.
- `Hud.ts`: `BLAST_TYPE_LABELS`, nama bentuk ditambahkan di belakang statistik. Plus tidak
  ditulis, karena itu bawaan.
- `guideScenes.ts`: `blastTypesScene` memutar `BLAST_DEMOS` (roket, kincir di antara
  tiang, tembus di antara kardus) setiap `BLAST_DEMO_SECONDS = 3.2`, meledak di detik ke-2.
  Petak apinya dihitung `computeBlastArea` sendiri di peta peraga 9 x 7, jadi peragaan
  tidak bisa berbeda dari aturan game.
- Halaman Power-up di Cara main sekarang hanya memperagakan empat power-up statistik
  (`STAT_POWER_UPS`); jenis mercon punya halaman sendiri.

### 4. Simulasi bot (`packages/game/scripts/blastBalance.ts`)

```
untuk setiap peta (Gang Kampung, Lapangan, Pinggir Kali):
  untuk seed 0..N-1:
    createMatch 8 pemain, pocong mati, bahaya arena mati
    pemain ke-i memegang BLAST_TYPES[(i + seed) mod 4]   -> 2 bot per bentuk,
                                                            titik muncul digeser tiap seed
    buang power-up jenis mercon dari hiddenPowerUps      -> bentuk tetap sampai selesai
    jalankan 8 Bot "normal" sampai phase bukan "playing"
    pemenang tunggal +1 untuk bentuknya; beberapa selamat membagi 1; semua gosong 0
  cetak bagian menang per bentuk (seimbang = sekitar 25%)
```

- Dijalankan dengan `tsx` (devDependency paket game), jadi script mengimpor
  `../src/index` langsung tanpa build.
- Bot tidak bermain sepintar manusia. Angka ini untuk menangkap ketimpangan besar, misalnya
  satu bentuk menang dua kali lipat yang lain, bukan untuk menyetel angka halus.

Hasil 170 ronde per peta:

| Bentuk | Gang Kampung | Lapangan | Pinggir Kali |
|---|---|---|---|
| plus | 26,1% | 25,4% | 26,8% |
| roket | 27,4% | 26,9% | 22,8% |
| kincir | 14,3% | 21,2% | 18,4% |
| tembus | 31,1% | 25,9% | 32,0% |

- Tidak ada bentuk yang menang dua kali lipat bentuk lain.
- Tembus sedikit di atas, wajar untuk bentuk tanpa kekurangan, dan tetap langka.
- Kincir paling lemah untuk bot, terutama di peta bertiang. Dugaan (belum diukur): api
  diagonal lebih jarang mengenai kardus di lorong lurus, jadi pemegang kincir membuka
  jalan dan menemukan power-up lebih lambat.
- Keputusan: bobot tidak diubah sampai ada playtest. Kalau kincir terasa lemah saat
  dimainkan, kandidat pertama adalah jangkauan +1.

## Masalah yang ditemui

- **Tab Cara main jadi dua baris.** Halaman Jenis mercon membuat tab menjadi 10, dan tab
  terlipat ke baris kedua. Masih terbaca, jadi dibiarkan.
- **Bentuk bot harus tetap.** Kalau power-up jenis mercon tetap muncul dari kardus
  selama simulasi, bot berganti bentuk di tengah ronde dan hasilnya tidak bisa dibaca per
  bentuk. Script membuang power-up jenis mercon dari `hiddenPowerUps` sebelum ronde mulai.

## Cara mencoba

1. `pnpm dev`, buka `http://localhost:5173/?give=roket&players=3`: HUD menulis Roket, dan
   mercon tidur searah hadap pemain saat ditaruh.
2. Atur ronde -> power-up "banyak", main ronde biasa sampai menemukan ikon baru di kardus.
3. Layar judul -> Cara main -> Jenis.
4. Simulasi: `pnpm --filter @mercon-mania/game sim:blast -- 40` (40 ronde per peta, lebih
   cepat; angkanya lebih kasar).
5. Eksperimen: ubah bobot `tembus` jadi 6 di `POWER_UP_WEIGHTS` (peluangnya naik dari
   1/13 ke 6/18), main beberapa ronde dengan bot, dan perhatikan berapa pemain yang
   memegang Tembus di HUD menjelang akhir ronde.

Urutan membaca kode: `packages/game/src/powerups.ts` (`POWER_UP_WEIGHTS`,
`applyPowerUp`), `powerups.test.ts`, `apps/web/src/render/effects.ts` (`buildBomb`),
`ui/Hud.ts` (`describePlayer`), `render/guide/guideScenes.ts` (`blastTypesScene`),
`packages/game/scripts/blastBalance.ts`.
