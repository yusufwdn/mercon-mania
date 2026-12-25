# v0.1 langkah 3: gerak pemain dan game loop

Hasil akhir langkah ini: pemain 1 berjalan dengan W A S D, pemain 2 dengan panah. Gerakan
mengikuti lajur, berhenti tepat di depan tembok dan kardus, bisa berbelok walau posisi
sedikit meleset dari persimpangan, dan terlihat halus di monitor berapa pun refresh
rate-nya. Pemain 3 sampai 8 berdiri diam sampai bot dibuat di langkah 6.

## Alur satu frame

```
requestAnimationFrame (60/144/... kali per detik)
  |
  v
main.ts: runner.advance(waktu, keyboard.getInputs())
  |        MatchRunner menambah waktu ke akumulator,
  |        lalu memanggil tick() setiap 16,67 ms yang terkumpul
  |          tick() -> movePlayer() untuk setiap pemain
  v
main.ts: view.draw(previous, current, alpha)
           GameView menggambar posisi di antara previous dan current
```

## Langkah membangun dari nol

### 1. Satuan (`packages/game/src/units.ts`)

Semua angka posisi adalah bilangan bulat, 1 petak = 1200 unit (ADR-0004). Fungsi yang
paling sering dipakai:

| Fungsi | Contoh |
|---|---|
| `tileCenterUnits(3)` | 4200 |
| `unitsToTile(4799)` | 3 |
| `tilesPerSecondToUnitsPerTick(4)` | 80 |

### 2. Bentuk state (`packages/game/src/state.ts`)

`GameState` berisi `tick`, `map`, dan `players`. Setiap `PlayerState` menyimpan `x`, `y`
(unit), `facing`, dan `speed` (unit per tick). Semuanya data biasa supaya mudah disalin
dan dibandingkan.

### 3. Aturan gerak (`packages/game/src/movement.ts`)

`movePlayer` mengubah posisi ke dua koordinat: `along` (sumbu gerak) dan `across` (sumbu
tegak lurus), supaya satu logic berlaku untuk empat arah.

Langkah 1, corner sliding. Kalau `across` belum di garis tengah lajur:

```
offset = across - tengah petak yang memuat across

|offset| > 480 (0,4 petak)      -> terlalu jauh, diam
petak tujuan tertutup           -> diam
selain itu                      -> geser across ke tengah sejauh min(80, |offset|)
                                   sisa jatah gerak dipakai untuk maju
```

Contoh angka: pemain di x 4250 (meleset 50 dari tengah kolom 3 = 4200), menekan bawah.
50 dipakai untuk menggeser x ke 4200, sisa 30 dipakai untuk turun. Dalam satu tick pemain
sudah mulai berbelok.

Langkah 2, maju di sepanjang lajur. Kalau petak berikutnya tertutup, pemain boleh maju
paling jauh sampai titik tengah petak saat ini (`moveAlongLane`). Karena kecepatan
maksimal 140 lebih kecil dari setengah petak (600), pemain tidak mungkin melompati titik
tengah dalam satu tick. Ini dijaga dengan pengecekan di `createMatch`.

### 4. Ronde dan tick (`packages/game/src/match.ts`)

- `createMatch(config, seed)`: membuat peta, menaruh pemain di tengah titik muncul.
- `tick(state, inputs)`: memanggil `movePlayer` untuk setiap pemain, mengembalikan state
  baru tanpa mengubah state lama.

### 5. Keyboard (`apps/web/src/input/KeyboardInput.ts`)

- Memakai `event.code` (posisi fisik tombol), jadi WASD tetap benar di layout lain.
- Arah yang terakhir ditekan menang. Tahan kanan, tekan atas -> atas. Lepas atas ->
  kembali kanan. Disimpan sebagai daftar arah yang sedang ditahan.
- Saat jendela kehilangan fokus, semua tombol dianggap dilepas. Tanpa ini, setelah
  alt-tab pemain terus berjalan sendiri karena `keyup` tidak pernah datang.

### 6. Game loop (`apps/web/src/match/MatchRunner.ts`)

Akumulator mengubah waktu nyata menjadi tick tetap. Contoh di monitor 144 Hz (frame
tiap 6,9 ms):

| Frame | Akumulator sebelum | Tick dijalankan | Sisa |
|---|---|---|---|
| 1 | 6,9 | 0 | 6,9 |
| 2 | 13,8 | 0 | 13,8 |
| 3 | 20,7 | 1 | 4,0 |

Jeda per frame dibatasi 250 ms. Tanpa batas ini, kembali dari tab lain bisa memicu
ratusan tick sekaligus.

### 7. Interpolasi (`apps/web/src/render/GameView.ts`)

Di frame 1 dan 2 pada tabel di atas tidak ada tick, jadi tanpa interpolasi karakter
terlihat diam lalu melompat. `draw` menggambar posisi
`previous + (current - previous) * alpha`, dengan `alpha = akumulator / 16,67`. Gambar
tertinggal paling banyak satu tick (16,67 ms), tidak terasa oleh pemain.

Konversi ke dunia 3D: `unit / 1200 - 0,5`. Tengah petak 1 (1800 unit) -> 1.

## Masalah yang ditemui

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| `structuredClone` error saat typecheck test | `packages/game` sengaja hanya mengenal `lib: ES2022`, sedangkan `structuredClone` berasal dari DOM/Node | Salin dengan `JSON.parse(JSON.stringify(...))` di test |
| Saat diuji dengan alat otomatis, pemain tidak bergerak | Alat menekan dan melepas tombol di saat yang sama, sebelum ada tick yang jalan | Bukan bug. Diuji dengan menahan tombol (keydown, tunggu, keyup) |

## Urutan membaca kode

1. `packages/game/src/units.ts`
2. `packages/game/src/state.ts`
3. `packages/game/src/movement.ts`, lalu `movement.test.ts` (skenario dalam peta ASCII)
4. `packages/game/src/match.ts`, lalu `match.test.ts`
5. `apps/web/src/input/KeyboardInput.ts`
6. `apps/web/src/match/MatchRunner.ts`
7. `apps/web/src/main.ts` -> `apps/web/src/render/GameView.ts` (`draw`, `placeCharacter`)

## Cara mencoba

```
pnpm test    # 39 test
pnpm dev     # http://localhost:5173/?seed=2026
```

Eksperimen yang disarankan:

- Ubah `CORNER_TOLERANCE_UNITS` ke `100`, lalu coba belok sambil berlari. Terasa
  "nyangkut". Ubah ke `590` dan rasakan belokan yang terlalu memaafkan.
- Ubah `BASE_SPEED_TILES_PER_SECOND` ke `4.5`: 4,5 x 1200 / 60 = 90 unit per tick, game
  jalan dan pemain lebih cepat. Lalu ubah ke `4.01`: hasilnya 80,2, bukan bilangan bulat,
  dan `createMatch` langsung melempar Error. Itu pengaman dari ADR-0004.
- Di `GameView.draw`, ganti `alpha` dengan `1` dan lihat gerakan jadi patah-patah di
  monitor di atas 60 Hz. Di monitor 60 Hz perbedaannya kecil.
- Tahan kanan, lalu tekan dan lepas atas berulang. Perhatikan pemain kembali ke kanan
  setiap atas dilepas.
