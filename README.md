# Mercon Mania

Game arena maze 3D di browser untuk 2 sampai 8 pemain. Jadi bocah kampung di malam
takbiran, jebak teman pakai mercon di gang, lapangan, dan pinggir kali. Kena ledakan
berarti gosong. Yang bertahan terakhir menang.

Status: v0.3 selesai (pocong dan cabe rawit, Sandal Jepit untuk menendang mercon,
Lemparan Penonton di menit terakhir, bentuk mercon sesuai jangkauan, layar Atur ronde
dan Cara main, skor antar ronde). Tekstur dan suara masih buatan kode; aset Google Flow
menyusul di tahap seni. Berikutnya v0.4: peta Lapangan dan Pinggir Kali, bahaya arena,
mode THR.

## Menjalankan

Butuh Node 24 dan pnpm (`corepack enable pnpm`).

```
pnpm install
pnpm dev          # http://localhost:5173
pnpm test         # unit test logic game dan suara
pnpm typecheck
pnpm build
```

Pengaturan ronde diatur di layar Atur ronde dan disimpan di browser. Untuk dev,
pengaturan bisa ditimpa lewat URL (tidak disimpan):

- `?seed=123`: membuka peta yang sama, termasuk kelakuan bot dan lemparan penonton yang
  sama. Langsung masuk arena tanpa lewat layar judul.
- `?players=1..8`: jumlah pemain total, sisanya setelah pemain keyboard diisi bot.
- `?humans=1|2`: jumlah pemain keyboard.
- `?bots=mudah|normal|susah`: tingkat kesulitan bot.
- `?time=10..600`: durasi ronde dalam detik. `?time=65` langsung mencoba menit terakhir.
- `?rounds=1..9`: jumlah ronde dalam satu rangkaian.

Kontrol: P1 W A S D + Spasi, P2 panah + Enter, R untuk ulang ronde dengan peta baru,
Esc kembali ke menu, M untuk mute. Di layar judul: Enter main, S atur ronde, H cara
main, C ganti baju.

Sound lab (alat dev untuk mendengar dan menyetel suara): http://localhost:5173/sound-lab.html

## Struktur

```
packages/game/   logic game TypeScript murni, tanpa Three.js dan tanpa DOM
apps/web/        tampilan 3D dan input (Three.js + Vite)
docs/            desain, keputusan arsitektur, catatan belajar
```

## Dokumen

- [Game design](docs/design/game-design.md): aturan, power-up, karakter, peta, mode,
  roadmap versi.
- [Aset](docs/design/assets.md): spesifikasi dan daftar aset visual dan audio.
- [Keputusan arsitektur](docs/decisions/): catatan keputusan teknis (ADR).
- [Langkah membangun](docs/learning/): catatan per langkah pengerjaan.
