# ADR-0022: Floating joystick, automatic touch mode, landscape only

Status: Accepted (2026-12-28)

## Context

Sejak v0.5 game bisa dimainkan online, tetapi hanya dengan keyboard. Link room paling
gampang dibagikan dan dibuka di HP, dan di sana game belum bisa dimainkan. v0.6 menambah
kontrol layar sentuh.

Batasan yang sudah ada:

- Logic game menerima `PlayerInput { move, placeBomb }` per pemain. `move` hanya empat
  arah atau diam, dan corner sliding (toleransi 0,4 petak) sudah membantu belok di
  persimpangan.
- Ronde online mengambil input dari `LocalInput` yang sama dengan ronde lokal.
- Arena 21 x 15 lebih lebar daripada tingginya.

Yang harus diputuskan: bentuk kontrol gerak, kapan kontrol sentuh tampil, dan orientasi
layar yang didukung.

## Decision

1. **Joystick mengambang di separuh kiri layar, dibaca jadi empat arah.** Lingkaran
   muncul di titik jempol menyentuh, dan arah dihitung dari geseran terhadap titik itu.
   Zona mati 30% dari jari-jari, dan histeresis 1,25 supaya arah tidak berkedip di sekitar
   45 derajat (`input/joystick.ts`). Mercon ditaruh dengan tombol DOR di kanan bawah.
2. **Mode sentuh menyala otomatis.** Sentuhan jari di mana saja menyalakan kontrol sentuh,
   dan tombol keyboard mematikannya lagi. Selama ronde lapisan kontrol selalu terpasang,
   hanya transparan saat mode sentuh mati, supaya sentuhan pertama langsung menggerakkan
   joystick.
3. **Landscape saja.** HP yang dipegang tegak menampilkan "Putar HP kamu". Di browser yang
   mendukung (Android), tombol Layar penuh juga mengunci orientasi ke landscape.
4. **Kontrol sentuh hanya menghasilkan input.** `TouchInput` digabung ke pemain 1 oleh
   `LocalInput`, jadi `packages/game` dan protokol tidak berubah.

## Alternatives considered

- D-pad tetap dengan empat tombol panah
  - Pro: presisi, sama persis dengan tombol keyboard.
  - Kontra: tanpa umpan balik fisik, jempol mudah meleset dari tombolnya tanpa disadari.
- Geser layar (swipe) untuk mengganti arah
  - Pro: layar bersih tanpa kontrol.
  - Kontra: sulit untuk gerak terus-menerus; lebih cocok untuk game yang bergerak per
    petak.
- Mode sentuh dari media query `(pointer: coarse)` saat halaman dibuka
  - Pro: paling sederhana.
  - Kontra: laptop layar sentuh dan tablet dengan keyboard tertebak salah, dan tebakan
    tidak bisa berubah tanpa memuat ulang halaman.
- Mendukung portrait juga
  - Pro: pemain bebas memegang HP.
  - Kontra: arena jadi sangat kecil, kontrol menutupi arena, dan kamera serta HUD butuh
    tata letak sendiri.

## Consequences

- Pemain HP bisa ikut ronde online tanpa perubahan di server.
- Joystick sedikit kurang presisi dibanding tombol untuk belok tepat di persimpangan.
  Corner sliding menutupi sebagian besar kekurangan ini.
- Area joystick dan tombol DOR mengabaikan `pointerType === "mouse"`, supaya klik mouse
  di laptop tidak menyalakan joystick yang tidak terlihat.
- CSS memakai kelas `body.touch-mode` untuk menyembunyikan petunjuk tombol keyboard dan
  menampilkan tombol khusus sentuh. Layar baru yang punya petunjuk tombol memakai
  `withKeyHint` supaya ikut tersembunyi.
- Safari di iPhone tidak menyediakan layar penuh untuk halaman biasa. Tombolnya
  disembunyikan dan game tetap jalan dengan bar browser.
- Hanya satu pemain sentuh per perangkat. Dua pemain di satu HP tidak didukung.
- Detail pembuatan dan masalah yang ditemui: `docs/learning/v0.6/01-touch-controls.md`.
