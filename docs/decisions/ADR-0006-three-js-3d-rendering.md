# ADR-0006: 3D rendering with Three.js

Status: Accepted (2026-12-25)

Supersedes: ADR-0001 keputusan 3 (Phaser sebagai lapisan tampilan), ADR-0002 seluruhnya
(kustomisasi berbasis sprite), ADR-0003 keputusan 5 (versi Phaser).

## Context

Rencana awal memakai sprite 2D bergaya kartun 3/4 yang digambar dengan Phaser. Setelah
generator peta jalan, dibuat prototipe tampilan 3D dengan Three.js dari peta dan seed
yang sama, lalu kedua versi dibandingkan langsung di browser.

Temuan dari prototipe:

- Ketinggian dan bayangan membuat tembok dan kardus terasa sebagai benda, dan arena
  terasa lebih hidup dibanding sprite datar.
- Kustomisasi karakter jauh lebih murah. Delapan variasi (warna kulit, baju, sarung,
  peci, kerudung, caping) selesai dalam sekitar 100 baris kode tanpa satu gambar pun,
  dan otomatis benar dari semua arah. Versi sprite butuh sekitar 69 gambar yang posisi
  kepala dan kakinya harus pas persis (ADR-0002).
- Image generator (Google Flow) tidak menghasilkan model 3D, tetapi cocok untuk tekstur
  permukaan, latar, partikel, ikon, dan UI. Dengan bentuk dasar Three.js sebagai
  "badan" dan gambar sebagai "kulit", kebutuhan aset tetap bisa dipenuhi Flow.
- Masalah yang muncul: dengan kamera dari selatan, blok setinggi karakter menutupi
  pemain dan mercon di utaranya, dan karakter terlihat kecil karena seluruh peta 21 x 15
  harus muat di layar.

## Decision

1. Lapisan tampilan memakai **Three.js** dengan kamera perspektif tetap, sudut 65 derajat
   dari bidang datar, yang selalu memuat seluruh peta.
2. Phaser dicopot dari project.
3. Dunia 3D memakai skala **1 petak = 1 unit Three.js**. Konversi dari unit logic
   (1200 per petak, ADR-0004) dilakukan di lapisan tampilan.
4. Ketinggian blok dibuat lebih rendah dari karakter untuk mengurangi masalah tertutup:
   tembok pinggir 0,8, tiang 0,6, kardus 0,6, karakter sekitar 1,3 unit.
5. **Karakter dibangun dari bentuk dasar** (silinder, kapsul, bola, kerucut). Kustomisasi
   dilakukan dengan mengganti warna material dan menempel bentuk penutup kepala, rambut,
   dan aksesoris di titik kepala. Motif (sarung kotak-kotak, batik) berupa tekstur.
6. Animasi karakter dibuat oleh kode (membal, squash and stretch), tanpa frame gambar.
7. HUD dan menu memakai HTML/CSS biasa di atas canvas. Input memakai event keyboard dan
   Gamepad API. Suara diputuskan saat dibutuhkan.

## Alternatives considered

- Tetap 2D dengan Phaser, digarap gaya 2.5D
  - Pro: rencana awal jalan terus, karakter bisa lebih detail lewat ilustrasi, tidak
    ada masalah tertutup blok.
  - Kontra: kustomisasi butuh puluhan gambar yang harus presisi, kesan kedalaman hanya
    dari gambar, kamera tidak bisa bergerak.
- 3D dengan Three.js (dipilih)
  - Pro: tampilan lebih hidup, kustomisasi jauh lebih murah dan fleksibel, aset Flow
    cukup sebagai tekstur, latar, dan UI, bundle lebih kecil (sekitar 138 KB gzip
    dibanding 320 KB untuk Phaser).
  - Kontra: Three.js bukan framework game, jadi input, HUD, dan suara disusun sendiri.
    Perlu memahami konsep 3D (kamera, cahaya, bayangan, material). Lebih berat untuk HP.
    Karakter bergaya pion, bukan ilustrasi detail.
- 3D dengan engine lengkap (Babylon.js, PlayCanvas)
  - Pro: banyak fitur game sudah tersedia.
  - Kontra: lebih besar dan lebih banyak konsep yang harus dipelajari, padahal lapisan
    tampilan project ini sengaja tipis.

## Consequences

- Logic di `packages/game` tidak berubah sama sekali. Yang diganti hanya `apps/web`.
- Spesifikasi aset di `docs/design/assets.md` diubah dari daftar sprite menjadi daftar
  tekstur, latar, partikel, ikon, dan UI.
- Memori GPU harus dilepas manual (`dispose()`) saat peta atau objek diganti, karena
  Three.js tidak melakukannya otomatis.
- Masalah tertutup belum hilang sepenuhnya. Kalau saat playtest masih mengganggu, opsi
  berikutnya adalah siluet pemain yang tetap terlihat di balik blok.
