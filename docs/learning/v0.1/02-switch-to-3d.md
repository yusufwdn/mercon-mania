# v0.1 langkah 2b: prototipe 3D dan pindah ke Three.js

Hasil akhir langkah ini: `pnpm dev` menampilkan peta yang sama seperti sebelumnya,
tetapi sebagai arena 3D dengan cahaya malam, bayangan, dan 8 karakter bergaya pion yang
membal di titik muncul. Phaser sudah dicopot. Alasan keputusannya ada di ADR-0006.

## Kenapa ada langkah ini

Setelah peta 2D jalan, muncul pertanyaan apakah gaya visualnya sebaiknya 3D. Keputusan
sebesar ini lebih aman diambil dengan melihat, bukan membayangkan. Karena logic sudah
terpisah dari tampilan (ADR-0001), prototipe 3D cukup membaca `GameMap` yang sama dan
menggambarnya dengan cara lain. Prototipe dibuat sebagai halaman terpisah supaya versi
2D tetap utuh untuk dibandingkan, lalu dijadikan tampilan utama setelah diputuskan.

## Langkah membangun dari nol

### 1. Pasang Three.js

```
pnpm add three --filter @mercon-mania/web
pnpm add -D @types/three --filter @mercon-mania/web
pnpm remove phaser --filter @mercon-mania/web
```

### 2. Konsep dasar Three.js yang dipakai

```
WebGLRenderer  -> menggambar ke <canvas>
Scene          -> wadah semua objek
  Mesh = Geometry (bentuk) + Material (warna/tekstur/kekasaran)
  Group        -> mengelompokkan Mesh supaya bisa digeser/dihapus bersama
  Light        -> tanpa cahaya, MeshStandardMaterial terlihat hitam
PerspectiveCamera -> dari mana scene dilihat
```

Setiap frame: `renderer.render(scene, camera)`.

### 3. Petak menjadi kotak (`render/buildMap3d.ts`)

Petak grid (x, y) menjadi posisi dunia (x, 0, y). Sumbu y di Three.js adalah "atas",
jadi baris peta berjalan di sumbu z. Seluruh peta lalu digeser setengah ukurannya
supaya titik tengah peta berada di (0, 0, 0). Contoh peta 21 x 15: petak (0, 0) berada
di (-10, 0, -7), petak (20, 14) di (10, 0, 7).

Geometri dan material dibuat sekali, lalu dipakai bersama oleh semua petak sejenis.
315 petak tetap hanya memakai beberapa material.

### 4. Karakter dari bentuk dasar (`render/buildCharacter.ts`)

```
kepala      SphereGeometry   (warna kulit)
badan/baju  CapsuleGeometry  (warna baju)
sarung      CylinderGeometry (warna sarung)
peci        CylinderGeometry pendek di atas kepala
kerudung    SphereGeometry dengan celah 90 derajat untuk wajah
caping      ConeGeometry
```

Ganti warna = ganti `color` di material. Tidak ada gambar per arah.

### 5. Kamera yang selalu memuat peta (`render/GameView.ts`, `fitCamera`)

Kamera berada di bidang y-z, membentuk sudut 65 derajat dengan lantai, dan melihat ke
titik tengah peta. Jaraknya dihitung dua kali:

- jarak supaya **lebar** peta muat: `halfWidth / (tan(fov/2) * aspect)`
- jarak supaya **kedalaman** peta muat: `(halfDepth * sin(sudut) + 1) / tan(fov/2)`

Yang terbesar dipakai, dikali 1,05 sebagai ruang tepi. Di layar lebar (aspect besar)
yang menentukan biasanya kedalaman; di layar sempit, lebar.

### 6. Melepas memori GPU (`disposeMap`)

Geometri, material, dan tekstur menempati memori GPU dan tidak dilepas otomatis saat
objek dihapus dari scene. Setiap kali peta diganti (tombol R), semuanya di-`dispose()`.

## Masalah yang ditemui

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Karakter terlalu kecil dari kamera penuh | Ukuran asli 0,9 petak, seluruh peta harus muat | Model diperbesar 1,4x di Group dalam, supaya skala tidak tertimpa animasi membal di Group luar |
| Pemain di utara blok tertutup | Kamera dari selatan, blok hampir setinggi karakter | Sudut kamera 55 -> 65 derajat, tinggi blok diturunkan ke 0,6-0,8 |
| Kerudung terlihat seperti helm, wajah di samping | Celah `SphereGeometry` berada di arah -x | Celah dilebarkan ke 90 derajat dan diputar 90 derajat ke arah +z (depan) |
| Dev server kedua menolak jalan | Vite 8 punya kunci satu dev server per project, dan proses vite lama masih hidup | Matikan proses lama (cara mengecek ada di bawah), jangan pakai `--bypass-lock` |

Mengecek proses yang memegang port 5173 (PowerShell):

```
Get-NetTCPConnection -LocalPort 5173 -State Listen | Select-Object OwningProcess
Get-CimInstance Win32_Process -Filter "ProcessId = <PID>" | Select-Object CommandLine
Stop-Process -Id <PID>
```

## Urutan membaca kode

1. `apps/web/src/main.ts`: perangkai, sangat pendek.
2. `apps/web/src/render/GameView.ts`: renderer, cahaya, kamera, loop gambar.
3. `apps/web/src/render/buildMap3d.ts`: petak menjadi kotak.
4. `apps/web/src/render/buildCharacter.ts`: karakter dari bentuk dasar.
5. `apps/web/src/render/textures.ts` dan `palette.ts`: placeholder warna dan tekstur.

## Cara mencoba

```
pnpm dev     # http://localhost:5173/?seed=2026
```

Eksperimen yang disarankan:

- Ubah `CAMERA_ANGLE_DEG` di `GameView.ts` ke `45`, lalu `85`. Perhatikan pemain di
  baris atas mulai tertutup di 45, dan kesan 3D hilang di 85.
- Ubah `PILLAR_HEIGHT` di `buildMap3d.ts` ke `1.2` dan lihat masalah tertutup kembali.
- Ganti `headwear` di `SAMPLE_LOOKS` dan warna `skin`, lihat hasilnya langsung.
- Hapus `HemisphereLight` di `addLights()` dan lihat sisi yang tidak terkena lampu
  menjadi hitam pekat: itu fungsi cahaya lingkungan.
