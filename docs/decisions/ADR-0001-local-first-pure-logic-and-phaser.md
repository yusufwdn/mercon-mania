# ADR-0001: Local first, pure game logic, and Phaser for rendering

Status: Accepted (2026-12-25), keputusan 3 digantikan oleh ADR-0006

## Context

Mercon Mania adalah game arena maze real-time untuk 2 sampai 8 pemain di browser.
Tujuan akhirnya bisa dimainkan online bersama teman, tetapi project ini juga bahan
belajar, dan pengembangnya belum pernah membuat game.

Game real-time online jauh lebih sulit dari game turn-based. Contoh angka: pemain lari
4 petak/detik, ping ke server 100 ms, server memproses 20 kali per detik. Jeda dari
tombol ditekan sampai karakter bergerak bisa sekitar 150 ms, selama itu karakter
seharusnya sudah berpindah 0,6 petak. Tanpa teknik prediksi dan interpolasi, game terasa
lag. Kalau masalah jaringan dan aturan game di-debug bersamaan, sumber bug sulit dicari.

## Decision

1. **Bangun mode lokal dulu.** v0.1 sampai v0.4 dimainkan di satu browser (1-2 pemain di
   keyboard, gamepad, dan bot). Online baru masuk di v0.5.
2. **Logic game ditulis sebagai TypeScript murni**, terpisah dari render dan jaringan.
   Bentuk intinya: `tick(state, inputs, dt) -> state baru + daftar event`. Logic tidak
   tahu apa-apa tentang Phaser, DOM, atau WebSocket.
3. **Phaser 3 dipakai hanya sebagai lapisan tampilan dan input**: membaca state, memutar
   animasi dan suara dari event, mengirim input ke logic.

```
Keyboard/gamepad -> [ Logic murni ] -> state -> [ Phaser: gambar ]
                          |
                          +-> events (meledak, gosong) -> animasi dan suara

Nanti (v0.5): logic yang sama dijalankan di server room.
```

## Alternatives considered

### Urutan pengembangan

- Lokal dulu, online belakangan (dipilih)
  - Pro: cepat bisa dimainkan, aturan teruji sebelum ada masalah jaringan, bot yang
    dibuat nanti dipakai juga untuk mengisi slot room online.
  - Kontra: belum bisa main bareng dari perangkat masing-masing sampai v0.5.
- Online dari awal
  - Pro: langsung sesuai tujuan akhir.
  - Kontra: bug aturan dan bug jaringan bercampur, risiko project mandek tinggi.
- Single player melawan bot saja
  - Pro: paling sederhana.
  - Kontra: kehilangan daya tarik utama, yaitu main bersama teman.

### Library tampilan

- Phaser 3 (dipilih)
  - Pro: sprite, animasi, tween, audio, input keyboard dan gamepad, serta preload aset
    sudah tersedia. Dokumentasi dan contoh sangat banyak.
  - Kontra: ada API yang harus dipelajari, ukuran bundle lebih besar.
- Canvas 2D tanpa library
  - Pro: memahami game loop dari nol, ringan.
  - Kontra: animasi, preload aset, audio, dan gamepad harus ditulis sendiri.
- Godot dengan ekspor web
  - Pro: editor visual yang nyaman untuk membuat game.
  - Kontra: bahasa berbeda (GDScript), hasil ekspor web berat, multiplayer lewat
    WebSocket di web lebih rumit.

## Consequences

- Logic bisa diuji dengan unit test biasa tanpa membuka browser.
- Bot dan server online (v0.5) memakai logic yang sama, tidak ditulis ulang.
- Disiplin yang harus dijaga: kode di logic tidak boleh mengimpor Phaser. Kalau butuh
  efek visual, logic mengeluarkan event, dan lapisan tampilan yang memutuskan cara
  menampilkannya.
- Struktur folder, tooling build, dan test runner diputuskan saat Fase 1 dimulai.
