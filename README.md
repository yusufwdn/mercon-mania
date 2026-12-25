# Mercon Mania

Game arena maze 2D di browser untuk 2 sampai 8 pemain. Jadi bocah kampung di malam
takbiran, jebak teman pakai mercon di gang, lapangan, dan pinggir kali. Kena ledakan
berarti gosong. Yang bertahan terakhir menang.

Status: v0.1 dalam pengerjaan. Generator peta sudah jalan, gerak pemain menyusul.

## Menjalankan

Butuh Node 24 dan pnpm (`corepack enable pnpm`).

```
pnpm install
pnpm dev          # http://localhost:5173
pnpm test         # unit test logic game
pnpm typecheck
pnpm build
```

## Struktur

```
packages/game/   logic game TypeScript murni, tanpa Phaser dan tanpa DOM
apps/web/        tampilan dan input (Phaser 3 + Vite)
docs/            desain, keputusan arsitektur, catatan belajar
```

## Dokumen

- [Game design](docs/design/game-design.md): aturan, power-up, karakter, peta, mode,
  roadmap versi.
- [Aset](docs/design/assets.md): spesifikasi dan daftar aset visual dan audio.
- [Keputusan arsitektur](docs/decisions/): catatan keputusan teknis (ADR).
- [Langkah membangun](docs/learning/): catatan per langkah pengerjaan.
