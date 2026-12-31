# v0.6 langkah 1-2: kontrol sentuh dan layar HP

Hasil akhir:

- Ronde bisa dimainkan dari HP landscape: joystick mengambang di separuh kiri layar untuk
  gerak, tombol DOR besar di kanan bawah untuk menaruh mercon. Berlaku di ronde lokal dan
  online.
- Semua layar bisa dipakai dengan jari: judul, Atur ronde, Cara main, Ganti baju, lobby
  online, dan layar hasil ("Ketuk layar: ronde 2 dari 3").
- Tombol ronde kecil di kiri atas sebagai pengganti Esc, V, R, M, dan N.
- Layar "Putar HP kamu" saat HP dipegang tegak, dan tombol Layar penuh di Android.
- `pnpm dev:lan` membuka dev server ke jaringan lokal supaya bisa dicoba dari HP.

Alasan model kontrolnya (joystick mengambang, muncul otomatis saat disentuh, landscape
saja) ada di ADR-0022.

## Bentuk besar

```
                         apps/web                                    packages/game
pointerdown (jari) -> TouchInput --+
  joystick: geseran -> 4 arah      |
  DOR: pendingBomb                 +--> LocalInput.getInputs() --> PlayerInput { move, placeBomb }
keydown -----------> KeyboardInput-+     (sentuh digabung ke         -> tick() lokal
                                          pemain 1)                  -> OnlineRoundController
                                                                        (prediksi + kirim)
body.touch-mode  <- TouchInput.setTouchMode()
  CSS: sembunyikan petunjuk tombol keyboard, tampilkan tombol khusus sentuh
```

Logic game tidak berubah sama sekali. `TouchInput` hanya menghasilkan arah dan tekanan
mercon, lalu `LocalInput` menggabungkannya dengan keyboard menjadi `PlayerInput` yang
sama seperti sebelumnya. Ronde online ikut jalan karena `OnlineRoundController` juga
mengambil input dari `LocalInput`.

## Langkah membangun dari nol

### 1. Arah dari geseran jempol (`apps/web/src/input/joystick.ts`)

Bagian ini murni angka tanpa DOM, jadi dites di `joystick.test.ts`.

- `joystickDirection(dx, dy, previous)` mengubah geseran dari titik sentuh awal (piksel
  CSS) menjadi salah satu dari empat arah, atau `null`.
- Zona mati `DEAD_ZONE_PX` = 30% dari jari-jari 56 px, sekitar 17 px. Jempol yang baru
  menempel selalu bergeser sedikit; tanpa zona mati karakter langsung jalan ke arah acak.
- Histeresis `AXIS_SWITCH_RATIO` = 1,25. Arah baru dipakai setelah sumbu lain 1,25 kali
  lebih besar, sekitar 51 derajat, bukan tepat di 45 derajat. Contoh dengan arah
  sebelumnya `right`:
  - `(40, 30)`: 30 < 40 x 1,25 -> tetap `right`
  - `(40, 55)`: 55 > 50 -> pindah ke `down`
- `clampToRadius` hanya untuk menggambar tombol kecil di dalam lingkaran. Arah tetap
  dihitung dari geseran asli, jadi jempol yang keluar lingkaran tetap terbaca.

Sumbu layar sama dengan sumbu peta di kedua mode kamera, karena kamera hanya miring
maju-mundur (v0.5 langkah 3b). Geser ke atas layar selalu berarti `up`.

### 2. Lapisan sentuh (`apps/web/src/input/TouchInput.ts`, `styles/touch.css`)

- Dua elemen: area joystick (55% kiri layar, di bawah HUD) dan tombol DOR 104 px di
  kanan bawah, keduanya dengan `touch-action: none` supaya sentuhan tidak menggulir atau
  memperbesar halaman.
- Joystick mengambang: di `pointerdown` lingkaran dipindah ke titik jempol, dan titik itu
  jadi pusat geseran. `setPointerCapture` membuat gerakan tetap sampai walau jempol keluar
  dari area kiri.
- Multi-sentuh: jari pertama di area kiri disimpan `pointerId`-nya dan memegang joystick
  sampai diangkat. Jari kedua yang menekan DOR tidak mengubah arah.
- DOR memakai pola yang sama dengan Spasi di `KeyboardInput`: tekanan disimpan di
  `pendingBomb`, lalu `takeBomb()` memakainya tepat sebelum tick. Satu ketukan menjadi
  tepat satu mercon walau satu frame menjalankan beberapa tick.
- Mode sentuh menyala di `pointerdown` apa pun dengan `pointerType === "touch"` (listener
  capture di `window`), dan mati lagi di `keydown` yang bukan ketikan di kolom isian.
  Mode ini memasang kelas `touch-mode` di `body`.
- `blur` jendela melepas joystick dan tekanan yang tertunda, sama seperti keyboard.

### 3. Gabung dengan keyboard (`apps/web/src/input/LocalInput.ts`)

`LocalInput.getInputs()` mengambil input keyboard, lalu menimpa pemain 1:

- arah: joystick kalau sedang menunjuk arah, selain itu WASD;
- mercon: DOR atau Spasi, mana saja.

`main.ts` membuat satu `TouchInput` dan satu `LocalInput`, lalu memberikan `LocalInput`
ke ronde lokal dan ke `OnlineRoundController`.

### 4. Layar untuk jari (`ui/RoundButtons.ts`, `ui/fullscreen.ts`, `styles/mobile.css`)

- `RoundButtons`: Menu, Kamera, Peta baru (ronde lokal saja), ikon efek suara dan musik.
  Kelas ini hanya mencatat aksi (`takeAction`), `main.ts` yang mengerjakannya, sama
  seperti layar lain. Di ronde online Menu berganti jadi Keluar.
- `main.ts` `updateTouchLayers()` dipanggil setiap frame:
  - joystick dan DOR aktif hanya selama ronde dan saat layar hasil tidak tampil;
  - tombol ronde tampil selama ronde dalam mode sentuh, termasuk di atas layar hasil;
  - ikon suara di pojok kanan bawah disembunyikan selama ronde sentuh, karena pojok itu
    milik DOR.
- Layar hasil menulis `Ketuk layar: ronde 2 dari 3` di mode sentuh, selain itu petunjuk
  Spasi/Enter dan Esc.
- `withKeyHint` (`ui/keyHint.ts`) menambah petunjuk tombol seperti "Esc" ke tombol menu
  dengan kelas `key-hint`, yang disembunyikan CSS di mode sentuh.
- `mobile.css`:
  - `@media (orientation: portrait) and (pointer: coarse)` menampilkan `#rotate-hint`
    ("Putar HP kamu"), elemen statis di `index.html`.
  - `@media (max-height: 520px)` meringkas HUD, daftar pemain, banner, judul, layar hasil,
    dan Ganti baju untuk HP landscape (tinggi sekitar 360-430 px). Tombol aksi menu
    menempel di bawah saat isinya digulir, jadi Selesai dan Kembali selalu terlihat.
- `fullscreen.ts`: `enterFullscreen()` memanggil `requestFullscreen`, lalu mencoba
  mengunci orientasi ke landscape. Tombolnya disembunyikan kalau `canGoFullscreen()`
  false, misalnya di Safari iPhone.
- Halaman Tombol di Cara main menjelaskan kontrol sentuh.

### 5. Mencoba dari HP (`package.json`)

`pnpm dev:lan` menjalankan `vite --host` untuk paket web, jadi dev server bisa dibuka dari
HP di WiFi yang sama lewat alamat yang dicetak Vite. Server room (port 8787) sudah
mendengarkan di semua alamat sejak v0.5, dan klien menyambung ke host yang sama dengan
halaman (`net/serverUrl.ts`), jadi HP otomatis memakai `ws://<ip-laptop>:8787`.

## Masalah yang ditemui

- **Sentuhan pertama hilang.** Rancangan awal memasang lapisan joystick setelah sentuhan
  pertama terdeteksi. Akibatnya sentuhan itu sudah jatuh ke canvas, dan pemain harus
  menyentuh dua kali. Solusinya: selama ronde lapisan selalu terpasang, hanya transparan
  sebelum mode sentuh menyala. Area joystick dan DOR mengabaikan `pointerType === "mouse"`,
  jadi klik mouse di laptop tidak menyalakan joystick yang tidak terlihat.
- **Arah berkedip di dekat diagonal.** Tanpa histeresis, jempol yang diam di sekitar
  45 derajat membuat arah berganti kanan-atas-kanan-atas setiap frame. Diatasi dengan
  `AXIS_SWITCH_RATIO`.
- **Ketukan "lanjut" di layar hasil menaruh mercon.** Joystick dan DOR masih aktif di
  bawah layar hasil. Keduanya sekarang dimatikan selama layar hasil tampil, sedangkan
  tombol Menu tetap di atasnya.
- **Menu kesenggol.** Jempol sering menyentuh pinggir layar. Satu ketukan Menu membuang
  skor rangkaian, atau di online mengeluarkan pemain dari room. Menu sekarang harus
  diketuk dua kali dalam 2 detik (`MENU_CONFIRM_MS`), sama dengan Esc dua kali di lobby.
- **Preview Ganti baju menggulir halaman.** Geser jari untuk memutar karakter ikut
  menggulir layar. Canvas preview diberi `touch-action: pan-y`: geser mendatar memutar
  karakter, geser tegak tetap menggulir panel.
- **Tekan lama membuka menu konteks.** `contextmenu` di lapisan sentuh di-`preventDefault`.
- **iPhone tidak punya layar penuh untuk halaman biasa.** Tombolnya disembunyikan di sana.
  Game tetap jalan dengan bar browser.

## Cara mencoba

1. `pnpm dev:lan` dan `pnpm --filter @mercon-mania/server dev`, buka alamat jaringan yang
   dicetak Vite dari HP, pegang HP tidur.
2. Tanpa HP: DevTools -> mode perangkat, ukuran 844 x 390, sentuhan simulasi. Ketuk sekali
   di arena, joystick dan DOR muncul. Tekan satu tombol keyboard, keduanya hilang.
3. Pegang HP tegak: layar "Putar HP kamu" muncul.
4. Main sampai layar hasil, ketuk layar untuk lanjut. Ketuk Menu sekali (label berubah
   jadi "Yakin? Ketuk lagi"), lalu sekali lagi dalam 2 detik.
5. Eksperimen: ubah `AXIS_SWITCH_RATIO` jadi 1 di `joystick.ts`, lalu gerakkan jempol
   pelan di sekitar diagonal. Karakter terlihat zig-zag.

Urutan membaca kode: `input/joystick.ts`, `joystick.test.ts`, `input/TouchInput.ts`,
`input/LocalInput.ts`, `main.ts` (`updateTouchLayers`), `ui/RoundButtons.ts`,
`ui/fullscreen.ts`, `styles/touch.css`, `styles/mobile.css`.
