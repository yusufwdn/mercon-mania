# v0.5 langkah 3b: daftar pemain, ping, dan mode kamera

Tiga tambahan kecil setelah prediksi, sebelum sambung ulang. Daftar pemain dikerjakan di
sini karena langkah sambung ulang butuh tempat untuk menampilkan "terputus".

Hasil akhir:

- Tombol V selama ronde (lokal dan online) mengganti kamera: miring 65 derajat atau
  tepat dari atas. Perpindahannya halus 400 ms dan pilihannya disimpan di browser.
- Daftar pemain di kanan atas arena: nama, status (gosong, pocong, "muncul 2" di THR),
  jumlah menang di rangkaian, dan kolom amplop di mode THR.
- Ping ke server di HUD ronde online, berwarna hijau, kuning, atau merah.

## Langkah membangun dari nol

### 1. Kamera (`apps/web/src/render/cameraMode.ts`, `GameView.ts`)

- `cameraMode.ts` murni angka dan dites tanpa Three.js: sudut per mode
  (`tilted: 65`, `top: 90`), nilai campuran 0..1, dan `advanceCameraBlend` yang menggeser
  campuran dengan kecepatan tetap sehingga perpindahan penuh memakan 400 ms.
- Kamera hanya miring maju-mundur (sumbu x), tidak pernah berputar ke kiri atau kanan.
  Jadi W tetap berarti "ke atas layar" di kedua mode, termasuk saat dua pemain berbagi
  satu keyboard.
- `GameView` memasang `camera.up.set(0, 0, -1)`: "atas layar" = arah -z arena, yaitu
  utara peta (lihat Masalah di bawah).

### 2. Daftar pemain (`apps/web/src/ui/playerListRows.ts`, `PlayerList.ts`)

`buildPlayerListRows(state, context)` murni dan dites. Urutan baris:

- Bertahan Hidup: tetap urut id. Status berubah terus, dan baris yang berpindah tempat
  justru susah diikuti. Yang gosong cukup diredupkan.
- THR: urut amplop terbanyak, karena itulah yang menentukan pemenang. Seri -> id kecil di
  atas. Contoh: P1 3 amplop, P2 7, P3 3 -> P2, P1, P3.

Nama dan keterangan diambil lewat fungsi (`nameOf`, `noteOf`) yang dipanggil setiap frame,
jadi perubahan di tengah ronde (misalnya kursi diambil bot) langsung tampil tanpa membuat
ulang daftar.

### 3. Ping (`apps/web/src/net/PingMeter.ts`)

```
klien: ping { sentAt: 5000 } --->  server: langsung dibalas, tanpa melihat room
       pong { sentAt: 5000 } <---
klien: tiba di 5048 -> ping 48 ms
```

- `sentAt` adalah jam klien sendiri (`performance.now()`), jadi tidak perlu menyamakan jam
  dengan server.
- Ping dikirim setiap 2 detik. Satu ukuran bisa melonjak karena satu paket tersendat, jadi
  yang tampil adalah rata-rata bergerak: ping 50, lalu satu ukuran 150 ->
  50 + (150 - 50) x 0,3 = 80.
- Warna: di bawah 80 ms hijau, di bawah 150 ms kuning, sisanya merah.
- Pong tidak diteruskan ke `onMessage`; hanya `RoomConnection` yang memakainya. Di
  langkah berikutnya pong juga dipakai untuk mendeteksi koneksi yang mati diam-diam.

## Masalah yang ditemui

Tidak ada masalah baru di langkah ini. Satu jebakan sudah diketahui sebelum menulis kode
dan langsung dihindari: dari posisi tepat di atas, arah pandang sejajar dengan `camera.up`
bawaan `(0, 1, 0)`, sehingga `lookAt` tidak bisa menyusun orientasi dan gambar rusak.
`camera.up` dipasang `(0, 0, -1)` sejak kamera dibuat. Untuk sudut miring hasilnya sama
persis dengan `+y`, jadi kamera miring lama tidak berubah.

## Cara mencoba

1. Main lokal, tekan V beberapa kali. Coba berdua di satu keyboard: arah W tetap sama.
2. Mode THR: perhatikan daftar pemain berganti urutan saat ada yang mengambil amplop.
3. Ronde online dengan `?lag=150`: ping di HUD sekitar 150 ms dan berwarna kuning.
4. Eksperimen: ubah `PING_SMOOTHING` jadi 1. Angka ping langsung mengikuti setiap ukuran
   dan terlihat melompat-lompat.

Urutan membaca kode: `render/cameraMode.ts`, `cameraMode.test.ts`, `GameView.ts`
(`setCameraMode`), `ui/playerListRows.ts`, `playerListRows.test.ts`, `ui/PlayerList.ts`,
`net/PingMeter.ts`, `ui/Hud.ts`.
