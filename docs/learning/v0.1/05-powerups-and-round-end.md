# v0.1 langkah 5: power-up, akhir ronde, dan layar hasil

Hasil akhir langkah ini: kardus yang hancur kadang memunculkan Bubuk Mesiu, Mercon
Renteng, atau Sepatu Lebaran. Ronde berakhir saat tinggal satu pemain hidup, saat semua
gosong bersamaan, atau saat 3 menit habis. Layar hasil muncul 1,5 detik kemudian, dan
Spasi atau Enter memulai ronde berikutnya dengan peta baru.

## Alur

```
createMatch(config, seed)
  generateMap(seed)                       tata letak kardus
  rollHiddenPowerUps(map, Rng(seed ^ salt))  isi setiap kardus, sekali di awal

tick(state, inputs)
  phase "ended"? -> tickAfterRoundEnd: hanya langkah 2, pemain tidak disentuh
  1. gerak
  2. advanceWorld
       updateBombs   -> blastTiles, destroyedCrates
       updatePowerUps-> power-up di blastTiles hancur, isi destroyedCrates muncul
  3. taruh mercon
  4. gosong
  5. collectPowerUps -> stat +1, mentok di batas
  6. checkRoundEnd   -> phase "ended", result, event roundEnded

main.ts setiap frame
  tombol R atau lanjut dari layar hasil?  -> ronde baru (di awal frame)
  runner.advance -> events
  ada roundEnded? catat waktunya; 1,5 detik kemudian overlay.show(result)
  hud.update(state), view.draw(...)
```

## Langkah membangun dari nol

### 1. Tipe baru (`packages/game/src/state.ts`)

- `PowerUpKind`: `"range" | "bombs" | "speed"`. Nama di kode memakai efeknya, nama tema
  (Bubuk Mesiu dan lainnya) hanya di tampilan dan dokumen, supaya mengganti nama tema
  tidak mengubah logic.
- `PowerUpState`: petak dan jenis. Bentuk yang sama dipakai untuk power-up tersembunyi dan
  yang tergeletak.
- `RoundResult`: union tiga bentuk (`lastStanding`, `allBurned`, `timeUp`). Setiap bentuk
  hanya membawa data yang masuk akal untuknya, misalnya `winnerId` hanya ada di
  `lastStanding`. TypeScript memaksa kode tampilan menangani ketiganya (lihat `switch` di
  `ResultOverlay.ts`).
- `GameState` mendapat `powerUps`, `hiddenPowerUps`, `timeLimitTicks`, `phase`, `result`.

### 2. Isi kardus diundi di awal (`packages/game/src/powerups.ts`)

`rollHiddenPowerUps` memeriksa setiap petak urut baris. Untuk setiap kardus: 30% peluang
berisi, lalu jenisnya dipilih rata dari tiga.

Rng-nya terpisah dari Rng peta dan seed-nya dicampur angka tetap (`seed ^ 0x5bd1e995`).
Kalau memakai seed yang sama persis, urutan angka acaknya identik dengan yang dipakai
`generateMap`, dan isi kardus jadi berkorelasi dengan tata letaknya.

Hasilnya disimpan di `hiddenPowerUps`. Ini keputusan 1B: logic tick tidak pernah
menyentuh RNG, test cukup menulis "kardus di (4, 1) berisi Bubuk Mesiu", dan hasilnya
tidak bergantung pada urutan kardus dihancurkan. Harganya, isi kardus sudah ada di state
sejak awal. `GameView` tidak pernah membaca field itu, dan server online (v0.5) harus
membuangnya sebelum mengirim state ke klien.

### 3. Muncul, hancur, dan diambil

`updatePowerUps` berjalan tepat setelah `updateBombs`, dengan dua langkah berurutan:

1. Power-up yang tergeletak di `blastTiles` hancur.
2. Isi kardus di `destroyedCrates` muncul.

Kalau urutannya dibalik, power-up yang baru muncul bisa langsung hancur oleh ledakan yang
membuka kardusnya. Untuk v0.1 ini kebetulan tidak terjadi (petak kardus tidak pernah
masuk `blastTiles`), tetapi Mercon Tembus nanti menembus kardus, dan urutan ini membuat
aturannya tetap benar.

`collectPowerUps` berjalan setelah langkah gosong, jadi pemain yang gosong di tick yang
sama tidak sempat mengambil. `applyPowerUp` menaikkan stat dengan `Math.min` ke batasnya.
Kecepatan dihitung dalam unit per tick: +1 petak/detik = +20, jadi 80 -> 100 -> 120 -> 140.
Semuanya bilangan bulat dan di bawah setengah petak (600), syarat ADR-0004 dan ADR-0005.

### 4. Akhir ronde (`packages/game/src/match.ts`)

`checkRoundEnd` dipanggil paling akhir di tick, dengan aturan berurutan:

```
2+ pemain dan tinggal 1 hidup  -> lastStanding (pemenang)
0 hidup                        -> allBurned (seri)
tick >= timeLimitTicks         -> timeUp (seri antara yang hidup)
```

Contoh seri "gosong bersamaan": P1 dan P2 sama-sama di jangkauan mercon yang meledak di
tick 900. Langkah 4 menandai keduanya gosong di tick yang sama, lalu langkah 6 melihat
0 pemain hidup -> `allBurned`. Karena cek dilakukan sekali di akhir tick, urutan pemain
di array tidak memengaruhi hasil.

Setelah `phase` menjadi `"ended"`, `tick` langsung ke `tickAfterRoundEnd` (keputusan 2B):
mercon, api, kardus, dan power-up tetap berjalan, pemain tidak diproses sama sekali.
Pemenang yang berdiri di jangkauan mercon yang belum meledak tetap hidup, dan hasil tidak
bisa berubah. Test `does not burn the winner, so the result stays locked` membuktikannya.

### 5. HUD (`apps/web/src/ui/Hud.ts`)

Sisa waktu, jumlah pemain hidup, dan stat P1/P2. Sisa waktu dibulatkan ke atas: sisa 10799
tick = 179,98 detik -> "3:00", jadi "0:00" baru tampil tepat saat waktu habis. `setText`
hanya mengubah DOM kalau teksnya berbeda.

### 6. Layar hasil (`apps/web/src/ui/ResultOverlay.ts` dan `main.ts`)

Overlay HTML (keputusan 3A). Kelas ini hanya mencatat "pemain minta lanjut". Ronde baru
dibuat oleh `main.ts` di awal frame berikutnya, bukan di dalam listener keyboard.
Alasannya urutan listener:

```
keydown Spasi
  listener KeyboardInput  -> pendingBomb[P1] = true
  listener ResultOverlay  -> continueRequested = true
frame berikutnya
  startMatch() -> keyboard.clearPresses()   pendingBomb dibuang
  runner.advance()                          tick pertama ronde baru tanpa mercon
```

Kalau ronde baru dibuat langsung di listener overlay dan listener itu kebetulan terdaftar
lebih dulu, `clearPresses()` berjalan sebelum `pendingBomb` diisi, dan P1 menaruh mercon di
titik muncul pada tick pertama.

### 7. Tampilan power-up (`apps/web/src/render/effects.ts`, `GameView.ts`)

Alas bulat menyala dengan warna per jenis (oranye, merah, biru) dan ikon dari bentuk dasar
yang melayang dan berputar: karung mesiu, tiga mercon terikat, sepatu. Disamakan dengan
state setiap frame seperti api, dengan kunci `indeksPetak:jenis`. Pemain yang masih hidup
saat ronde selesai menghadap kamera dan melompat di tempat (`celebrate`).

## Masalah yang ditemui dan dihindari

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Tekanan Spasi untuk menutup layar hasil bisa jadi mercon di ronde baru | Listener keyboard game dan overlay sama-sama menerima tekanan yang sama | Ronde baru dibuat di awal frame, lalu `clearPresses()` |
| Dengan 8 pemain, ronde hampir selalu berakhir karena waktu habis | Pemain 3 sampai 8 diam sampai bot ada | `?players=` di URL, bawaan 2 sampai langkah 6 |

## Urutan membaca kode

1. `packages/game/src/state.ts` (tipe baru di bagian bawah)
2. `packages/game/src/powerups.ts`, lalu `powerups.test.ts`
3. `packages/game/src/bombs.ts` (`blastTiles`, `destroyedCrates` di `updateBombs`)
4. `packages/game/src/match.ts` (`tick`, `advanceWorld`, `checkRoundEnd`), lalu
   `round.test.ts`
5. `apps/web/src/main.ts` (`handleRoundEnd`, awal frame)
6. `apps/web/src/ui/ResultOverlay.ts`, `apps/web/src/ui/Hud.ts`
7. `apps/web/src/render/effects.ts` (bagian power-up), `GameView.ts` (`syncPowerUps`,
   `celebrate`)

## Cara mencoba

```
pnpm test    # 86 test
pnpm dev     # http://localhost:5173/?seed=133
```

Di seed 133, P1 mulai di (1, 1). Kardus (4, 1) berisi Bubuk Mesiu dan kardus (3, 2) berisi
Mercon Renteng. Jalan kanan dua petak ke (3, 1), taruh mercon, kembali ke (1, 1), lalu
turun satu petak ke (1, 2) untuk berlindung. Setelah api padam, ambil keduanya dan lihat HUD
berubah menjadi `Api 3  Mercon 2`.

Eksperimen yang disarankan:

- Di `powerups.ts`, ubah `POWER_UP_DROP_CHANCE` ke `1`: setiap kardus berisi power-up.
  Jalankan `pnpm test` dan lihat test "roughly 30%" gagal, lalu kembalikan.
- Di `match.ts`, hapus `^ POWER_UP_SEED_SALT` dan bandingkan isi kardus beberapa seed.
  Hasilnya masih acak, tetapi berkorelasi dengan tata letak kardus karena kedua Rng
  menghasilkan urutan angka yang sama.
- Buka `?players=3` lalu ledakkan P2: ronde belum selesai karena P3 masih hidup (diam di
  pojok kanan atas).
- Di `main.ts`, ubah `createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount }, seed)` menjadi
  `createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount, roundSeconds: 10 }, seed)` untuk
  melihat hasil "Waktu habis!" tanpa menunggu 3 menit.
