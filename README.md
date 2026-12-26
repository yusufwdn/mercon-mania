# Mercon Mania

Game arena maze 3D di browser untuk 2 sampai 8 pemain. Jadi bocah kampung di malam
takbiran, jebak teman pakai mercon di gang, lapangan, dan pinggir kali. Kena ledakan
berarti gosong. Yang bertahan terakhir menang, atau di mode THR, yang mengumpulkan
amplop THR terbanyak.

Status: v0.4 selesai (peta Lapangan dan Pinggir Kali dengan lingkungan sendiri, bahaya
arena per peta: rombongan motor, mati lampu, air pasang, mode THR dengan amplop dan
muncul kembali, file efek suara yang bisa menggantikan suara sintesis). Tekstur dan suara
masih buatan kode; aset Google Flow menyusul di tahap seni. Berikutnya v0.5: online.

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
- `?map=gang|lapangan|kali|acak`: peta.
- `?mode=bertahan|thr`: mode permainan.
- `?hazards=0|1`: bahaya arena mati atau menyala. Dengan `?seed=18` bahaya pertama datang
  di detik 15.

Kontrol: P1 W A S D + Spasi, P2 panah + Enter, R untuk ulang ronde dengan peta baru,
Esc kembali ke menu, M untuk mute. Di layar judul: Enter main, S atur ronde, H cara
main, C ganti baju.

Sound lab (alat dev untuk mendengar dan menyetel suara): http://localhost:5173/sound-lab.html

Efek suara bisa diganti file: taruh `<nama suara>.mp3` (atau `.ogg`, `.wav`) di
`apps/web/src/assets/sounds/`, misalnya `explosion.mp3`. Daftar nama dan prompt ada di
[docs/design/assets.md](docs/design/assets.md) Bagian 9.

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
