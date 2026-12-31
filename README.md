# Mercon Mania

Game arena maze 3D di browser untuk 2 sampai 8 pemain. Jadi bocah kampung di malam
takbiran, jebak teman pakai mercon di gang, lapangan, dan pinggir kali. Kena ledakan
berarti gosong. Yang bertahan terakhir menang, atau di mode THR, yang mengumpulkan
amplop THR terbanyak.

**Main sekarang:** https://mercon-mania.onrender.com

Server memakai paket gratis yang tidur kalau tidak ada pemain, jadi pembukaan pertama
bisa makan waktu sekitar satu menit.

![Ronde di Gang Kampung](docs/images/gang-kampung.jpg)

## Daftar isi

- [Tampilan](#tampilan)
- [Fitur](#fitur)
- [Cara main](#cara-main)
- [Menjalankan di komputer sendiri](#menjalankan-di-komputer-sendiri)
- [Deploy](#deploy)
- [Arsitektur](#arsitektur)
- [Dokumen](#dokumen)
- [Status dan roadmap](#status-dan-roadmap)
- [Lisensi](#lisensi)

## Tampilan

| | |
|---|---|
| ![Layar judul](docs/images/title.jpg) | ![Mati lampu di Lapangan](docs/images/lapangan-mati-lampu.jpg) |
| Layar judul. Di belakang menu, bot tetap bermain sebagai tontonan. | Lapangan saat mati lampu: hanya sekitar pemain, obor, dan api yang terlihat. |
| ![Mode THR di Pinggir Kali](docs/images/pinggir-kali-thr.jpg) | ![Lobby online](docs/images/lobby-online.jpg) |
| Mode THR di Pinggir Kali saat air pasang. Papan kanan atas menghitung amplop. | Lobby online: bagikan kode atau link room, slot kosong diisi bot. |
| ![Atur ronde](docs/images/atur-ronde.jpg) | ![Ganti baju](docs/images/ganti-baju.jpg) |
| Atur ronde: peta, mode, jumlah pemain, bot, durasi, dan twist. | Ganti baju: kulit, rambut, penutup kepala, atasan, bawahan, dan aksesoris. |

## Fitur

- **Dua mode.** Bertahan Hidup: yang terakhir hidup menang. THR: kumpulkan amplop dari
  kardus, yang gosong menumpahkan separuh amplopnya lalu muncul lagi, pemegang amplop
  terbanyak saat waktu habis menang.
- **Tiga peta, masing-masing dengan bahaya sendiri.**
  - Gang Kampung: rombongan takbir bermotor melintasi satu lorong.
  - Lapangan: mati lampu 6 detik.
  - Pinggir Kali: air pasang dari bawah. Di air, pemain melambat dan mercon melempem.
- **Power-up dari kardus.** Bubuk Mesiu (jangkauan ledakan), Mercon Renteng (jumlah
  mercon), Sepatu Lebaran (kecepatan), dan Sandal Jepit (menendang mercon). Bentuk dan
  warna mercon menunjukkan jangkauannya: biasa, kuat, dahsyat.
- **Jenis mercon.** Tiga power-up langka mengubah bentuk ledakan: Kembang Api Roket (lurus
  jauh searah hadap), Kembang Api Kincir (diagonal, melompati tiang), dan Mercon Tembus
  (menembus kardus).
- **Twist.** Pemain yang gosong bangkit jadi pocong yang masih bisa menaruh mercon kecil.
  Di menit terakhir penonton di luar arena ikut melempar mercon. Semua twist bisa
  dimatikan di Atur ronde.
- **Bot** dengan tiga tingkat kesulitan mengisi slot yang kosong.
- **Main lokal** 1 sampai 2 pemain di satu keyboard, atau **main online** sampai 8 orang
  di perangkat masing-masing. Pemain yang koneksinya putus bisa masuk lagi ke ronde yang
  sama.
- **Bisa dari HP** dengan joystick layar sentuh, HP posisi landscape.
- **Rangkaian ronde** dengan skor, sampai ada juara.
- **Kustomisasi karakter** yang ikut terbawa ke room online.
- **Efek suara dan musik latar** dari file mp3, dengan sintesis Web Audio sebagai cadangan.
  Efek suara dan musik bisa dimatikan terpisah.
- **Tekstur dibuat lewat kode** (canvas), jadi game jalan tanpa file gambar. File gambar
  bisa menggantikannya kapan saja.

## Cara main

Taruh mercon untuk menghancurkan kardus dan menjebak lawan, lalu kabur sebelum meledak.
Ledakan menjalar lurus ke empat arah (kecuali jenis mercon dari power-up) dan memicu
mercon lain yang terkena.

| Aksi | Pemain 1 | Pemain 2 (lokal) |
|---|---|---|
| Gerak | W A S D | Panah |
| Taruh mercon | Spasi | Enter |

Saat main online, kedua set tombol itu bisa dipakai.

Di HP: geser jempol di separuh kiri layar untuk jalan, ketuk DOR di kanan bawah untuk
menaruh mercon. Tombol Menu, Kamera, Peta baru, efek suara, dan musik ada di kiri atas.

| Tombol | Fungsi |
|---|---|
| Enter | Main (dari layar judul) |
| O | Main online |
| S | Atur ronde |
| H | Cara main |
| C | Ganti baju |
| P | Pengaturan (efek suara, musik, pilihan lagu) |
| V | Ganti kamera: miring atau dari atas |
| R | Ulang ronde dengan peta baru (lokal) |
| M | Efek suara nyala/mati |
| N | Musik nyala/mati |
| Esc | Kembali ke menu |

**Main online:** buka Main online, pilih Bikin room, lalu bagikan kode 6 karakter atau
link room ke teman. Teman mengetik kode itu di bagian Gabung room. Host mengatur ronde
dan menekan Mulai.

## Menjalankan di komputer sendiri

Butuh Node 24 dan pnpm (`corepack enable pnpm`).

```
pnpm install
pnpm dev            # game di http://localhost:5173
pnpm dev:server     # server room untuk main online, port 8787
pnpm test           # unit test semua package
pnpm typecheck
pnpm build
```

Main lokal cukup `pnpm dev`. Untuk main online, jalankan `pnpm dev:server` di terminal
lain; halaman dev otomatis tersambung ke port 8787.

Pengaturan ronde disimpan di browser. Untuk dev, pengaturan bisa ditimpa lewat URL
(tidak disimpan):

- `?seed=123`: membuka peta yang sama, termasuk kelakuan bot dan lemparan penonton yang
  sama. Langsung masuk arena tanpa lewat layar judul.
- `?players=1..8`: jumlah pemain total, sisanya setelah pemain keyboard diisi bot.
- `?humans=1|2`: jumlah pemain keyboard.
- `?bots=mudah|normal|susah`: tingkat kesulitan bot.
- `?time=10..600`: durasi ronde dalam detik. `?time=65` langsung mencoba menit terakhir.
- `?rounds=1..9`: jumlah ronde dalam satu rangkaian.
- `?map=gang|lapangan|kali|acak`: peta.
- `?mode=bertahan|thr`: mode permainan.
- `?hazards=0|1`: bahaya arena mati atau menyala. Dengan `?seed=18` bahaya pertama datang
  di detik 15.

Untuk menguji online dengan jaringan buruk:

- `?lag=150`: menambah ping buatan 150 ms (setengah saat kirim, setengah saat terima).
- `?jitter=30`: ping naik-turun acak sampai 30 ms.
- `?netdebug=1`: panel jeda input dan koreksi posisi. Di mode ini, K memutus koneksi
  untuk mencoba sambung ulang.

Alat dev lain:

- Sound lab, untuk mendengar dan menyetel suara: http://localhost:5173/sound-lab.html
- Efek suara bisa diganti file: taruh `<nama suara>.mp3` (atau `.ogg`, `.wav`) di
  `apps/web/src/assets/sounds/`, misalnya `explosion.mp3`. Daftar nama ada di
  [docs/design/assets.md](docs/design/assets.md) Bagian 9.

## Deploy

Versi produksi adalah satu proses Node: server room sekaligus menyajikan hasil build
halaman web, jadi halaman dan WebSocket ada di alamat yang sama.

```
pnpm start          # build halaman, lalu jalankan server di port 8787 (atau PORT)
```

Server punya `/health` untuk health check. Repo ini dideploy ke Render lewat
`Dockerfile` dan `render.yaml` (Blueprint). Setiap push ke `main` menjalankan typecheck,
test, dan build di GitHub Actions (`.github/workflows/ci.yml`), lalu memicu deploy lewat
deploy hook Render kalau semuanya lolos.

## Arsitektur

```
packages/game       aturan game murni (TypeScript), tanpa Three.js dan tanpa DOM
packages/protocol   bentuk pesan klien <-> server dan format kawat
apps/web            tampilan 3D (Three.js), input, suara, layar menu, klien online
apps/server         server room (Node + ws): lobby, simulasi ronde, snapshot
docs/               desain, keputusan arsitektur, catatan belajar
```

```
main lokal:   keyboard/bot -> packages/game (60 tick/detik) -> apps/web menggambar

main online:  keyboard -> apps/web --input--> apps/server -> packages/game
                 ^                                 |
                 +-------- snapshot 20x/detik -----+
              apps/web menebak gerak pemain sendiri lalu menyesuaikan dengan snapshot
```

Logic game yang sama dipakai di browser dan di server, jadi aturan hanya ditulis sekali.
Alasan setiap keputusan teknis tercatat sebagai ADR di
[docs/decisions/](docs/decisions/).

## Dokumen

- [Game design](docs/design/game-design.md): aturan, power-up, karakter, peta, mode,
  roadmap versi.
- [Aset](docs/design/assets.md): spesifikasi dan daftar aset visual dan audio.
- [Keputusan arsitektur](docs/decisions/): catatan keputusan teknis (ADR).
- [Langkah membangun](docs/learning/): catatan per versi, dari nol sampai jadi.
- [Catatan teknis](docs/notes/): topik yang dibahas lebih dalam.

## Status dan roadmap

| Versi | Isi | Status |
|---|---|---|
| v0.1 | Gang Kampung, Bertahan Hidup, 3 power-up, bot, 1-2 pemain lokal | selesai |
| v0.2 | Layar judul, ganti baju, kampung dan penonton di luar arena | selesai |
| v0.3 | Pocong, Sandal Jepit, Lemparan Penonton, tingkat mercon, skor antar ronde | selesai |
| v0.4 | Lapangan dan Pinggir Kali, bahaya arena, mode THR | selesai |
| v0.5 | Online: room, kode join, sampai 8 pemain, sambung ulang, deploy | selesai |
| v0.6 | Kontrol layar sentuh untuk HP, musik latar, jenis mercon | selesai |

Setiap versi yang selesai ditandai tag git (`v0.1.0`, `v0.2.0`, dan seterusnya). Isi tiap
versi ada di [CHANGELOG.md](CHANGELOG.md).

## Lisensi

[MIT](LICENSE). Kode boleh dipakai, diubah, dan dibagikan ulang, asal pemberitahuan hak
cipta dan lisensinya tetap disertakan.
