# Mercon Mania

Game arena maze 2D di browser untuk 2 sampai 8 pemain. Jadi bocah kampung di malam
takbiran, jebak teman pakai mercon di gang, lapangan, dan pinggir kali. Kena ledakan
berarti gosong. Yang bertahan terakhir menang.

Status: tahap desain. Belum ada kode yang bisa dijalankan.

## Dokumen

- [Game design](docs/design/game-design.md): aturan, power-up, karakter, peta, mode,
  roadmap versi.
- [Aset](docs/design/assets.md): spesifikasi dan daftar aset visual dan audio.
- [Keputusan arsitektur](docs/decisions/): catatan keputusan teknis (ADR).

## Rencana teknis singkat

- TypeScript, logic game murni yang terpisah dari tampilan.
- Phaser 3 untuk tampilan dan input.
- Mode lokal dulu (keyboard, gamepad, bot), online menyusul di v0.5.
