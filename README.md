# Mercon Mania

Game arena maze 3D di browser untuk 2 sampai 8 pemain. Jadi bocah kampung di malam
takbiran, jebak teman pakai mercon di gang, lapangan, dan pinggir kali. Kena ledakan
berarti gosong. Yang bertahan terakhir menang.

Status: v0.1 selesai (arena 3D, mercon, power-up, bot, suara). v0.2 sedang berjalan:
layar judul dan kustomisasi karakter sudah jalan, berikutnya tekstur dan latar dari
Google Flow.

## Menjalankan

Butuh Node 24 dan pnpm (`corepack enable pnpm`).

```
pnpm install
pnpm dev          # http://localhost:5173
pnpm test         # unit test logic game dan suara
pnpm typecheck
pnpm build
```

Opsi di URL (mode lokal):

- `?seed=123`: membuka peta yang sama, termasuk kelakuan bot yang sama.
- `?players=1..8`: jumlah pemain total (bawaan 8).
- `?humans=1|2`: jumlah pemain keyboard (bawaan 1), sisanya bot.
- `?bots=mudah|normal|susah`: tingkat kesulitan bot (bawaan normal).

Kontrol: P1 W A S D + Spasi, P2 panah + Enter, R untuk peta baru, Esc kembali ke menu,
M untuk mute. Di layar judul: Enter untuk main, C untuk ganti baju. Membuka URL dengan
`?seed=` langsung masuk arena tanpa lewat layar judul.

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
