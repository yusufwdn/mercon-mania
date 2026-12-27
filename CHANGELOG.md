# Catatan perubahan

Setiap versi di roadmap ditandai tag git `vX.Y.0`. Bagian di bawah bisa dipakai langsung
sebagai catatan rilis di GitHub. Detail cara membangun tiap versi ada di
[docs/learning/](docs/learning/), alasan keputusan teknis di
[docs/decisions/](docs/decisions/).

## v0.5.0 (2026-12-27): main online

Main bareng sampai 8 orang, masing-masing di perangkatnya sendiri:
https://mercon-mania.onrender.com

- Room dengan kode 6 karakter atau link `?room=KODE`. Lobby menampilkan karakter setiap
  anggota, status siap, dan pengaturan ronde yang diatur host. Slot kosong bisa diisi bot.
- Server room (Node + ws) menjalankan ronde 60 tick per detik dan mengirim snapshot
  20 kali per detik. Pemain lain digambar halus 100 ms di belakang server.
- Gerak dan mercon sendiri langsung tampil tanpa menunggu server (prediksi), lalu
  dicocokkan dengan server.
- Koneksi putus atau F5 di tengah ronde: bot memainkan karakter sementara, lalu kursinya
  dikembalikan saat tersambung lagi.
- Daftar pemain dan ping di HUD, tombol V untuk kamera miring atau dari atas.
- Deploy ke Render dari `Dockerfile` dan `render.yaml`. Pesan server dikompres dalam
  aliran deflate per koneksi: snapshot 3,5 KB menjadi sekitar 160 byte.
- Alat dev: `?lag=`, `?jitter=`, `?netdebug=1`.
- README baru dengan screenshot, dan lisensi MIT.

## v0.4.0 (2026-12-26): peta baru, bahaya arena, mode THR

- Peta Lapangan (bedug besar di tengah, masjid dan tenda di luar arena) dan Pinggir Kali
  (pagar bambu, tepian kali, perahu).
- Bahaya arena per peta: rombongan takbir bermotor di Gang Kampung, mati lampu di
  Lapangan, air pasang di Pinggir Kali. Didahului peringatan 2 detik.
- Mode THR: kumpulkan amplop dari kardus, yang gosong menumpahkan separuh amplop lalu
  muncul kembali, pemegang amplop terbanyak saat waktu habis menang.
- Efek suara bisa diganti file `.mp3`, `.ogg`, atau `.wav` tanpa mengubah kode.

## v0.3.0 (2026-12-26): twist dan rangkaian ronde

- Pocong: pemain yang gosong bangkit sebagai pocong yang bisa menaruh mercon cabe rawit.
- Sandal Jepit: power-up untuk menendang mercon.
- Lemparan Penonton di 60 detik terakhir.
- Tingkat mercon (biasa, kuat, dahsyat) terlihat dari bentuk dan warnanya.
- Layar Atur ronde dan Cara main, rangkaian ronde dengan skor sampai ada juara.

## v0.2.0 (2026-12-26): tampilan dan karakter

- Layar judul dengan arena bot sebagai tontonan.
- Ganti baju: warna kulit, rambut, penutup kepala, atasan, bawahan, aksesoris.
- Penanda slot (cincin warna dan label) untuk mengenali pemain.
- Jalur tekstur dari file dengan cadangan canvas.
- Kampung dan penonton di luar arena yang bereaksi ke ledakan.

## v0.1.0 (2026-12-26): arena pertama

- Arena 3D Gang Kampung (Three.js) dengan mercon, ledakan berantai, dan kardus.
- Power-up Bubuk Mesiu, Mercon Renteng, Sepatu Lebaran.
- Mode Bertahan Hidup untuk 1-2 pemain di satu keyboard, sisanya bot dengan tiga tingkat
  kesulitan.
- Logic game TypeScript murni dan deterministik (seed), suara sintesis Web Audio.
