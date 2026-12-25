# Mercon Mania

Game arena maze 3D di browser untuk 2 sampai 8 pemain. Jadi bocah kampung di malam
takbiran, jebak teman pakai mercon di gang, lapangan, dan pinggir kali. Kena ledakan
berarti gosong. Yang bertahan terakhir menang.

Status: v0.1 dalam pengerjaan. Generator peta, arena 3D, gerak pemain, mercon, ledakan,
power-up, dan akhir ronde sudah jalan. Bot menyusul.

## Menjalankan

Butuh Node 24 dan pnpm (`corepack enable pnpm`).

```
pnpm install
pnpm dev          # http://localhost:5173
pnpm test         # unit test logic game
pnpm typecheck
pnpm build
```

Opsi di URL: `?seed=123` untuk membuka peta yang sama, `?players=1..8` untuk jumlah pemain
(bawaan 2). Kontrol: P1 W A S D + Spasi, P2 panah + Enter, R untuk peta baru.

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
