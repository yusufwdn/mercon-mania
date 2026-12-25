# v0.1 langkah 1-2: setup monorepo dan generator peta

Hasil akhir langkah ini: `pnpm dev` membuka peta Gang Kampung 21 x 15 berisi dinding,
tiang, kardus acak, dan 8 titik muncul. Tombol R membuat peta baru, dan seed tersimpan
di URL sehingga peta yang sama bisa dibuka ulang.

Catatan: tampilan Phaser 2D di langkah ini kemudian diganti tampilan 3D Three.js.
Bagian logic (langkah 1-6 dan seluruh `packages/game`) tetap berlaku. Untuk tampilan,
lanjutkan ke `02-switch-to-3d.md`.

## Langkah membangun dari nol

### 1. Siapkan pnpm

```
corepack enable pnpm
pnpm -v
```

Corepack adalah pengelola package manager yang ikut terpasang bersama Node. Versi pnpm
yang dipakai project dikunci di field `packageManager` di `package.json` root.

### 2. Kerangka monorepo

File di root:

- `pnpm-workspace.yaml`: daftar folder yang dianggap package (`packages/*`, `apps/*`).
- `package.json`: script pintasan (`dev`, `test`, `typecheck`, `build`) yang meneruskan
  perintah ke package yang tepat lewat `pnpm --filter`.
- `tsconfig.base.json`: aturan TypeScript bersama. Setiap package meng-extend file ini.
- `.gitattributes`: memaksa akhir baris LF supaya git di Windows tidak mengubahnya ke
  CRLF.

### 3. Package logic: `packages/game`

```
pnpm add -D vitest typescript --filter @mercon-mania/game
```

Package ini tidak punya dependency runtime sama sekali. `tsconfig.json`-nya hanya
mengenal `lib: ["ES2022"]`, jadi `window` dan `document` tidak tersedia. Ini disengaja:
logic tidak boleh menyentuh browser (ADR-0001, ADR-0003).

### 4. Package tampilan: `apps/web`

```
pnpm add phaser@^3.90.0 "@mercon-mania/game@workspace:*" --filter @mercon-mania/web
pnpm add -D vite typescript --filter @mercon-mania/web
```

`workspace:*` artinya "pakai package @mercon-mania/game dari folder repo ini", bukan dari
registry npm. pnpm membuat symlink ke `packages/game`, sehingga perubahan logic langsung
terlihat di web tanpa build.

### 5. RNG ber-seed (`packages/game/src/rng.ts`)

Logic tidak boleh memakai `Math.random()` karena hasilnya tidak bisa diulang. Kelas
`Rng` memakai algoritma mulberry32: state berupa satu bilangan 32-bit yang diacak
setiap kali `nextFloat()` dipanggil. Seed sama -> urutan angka sama.

### 6. Generator peta (`packages/game/src/map.ts`)

`generateMap(config, seed)` bekerja dalam empat tahap:

```
createBaseLayout        pinggir + tiang (x, y genap) = wall, sisanya floor
       |
computeSpawnPoints      8 titik: 4 pojok, 4 tengah sisi, urut supaya tersebar
       |
collectSpawnSafeIndices BFS 2 langkah dari tiap titik muncul -> petak yang wajib kosong
       |
placeCrates             tiap floor yang tidak aman: rng.chance(0.65) -> crate
```

Petak disimpan di satu array datar (`tiles`), petak (x, y) ada di indeks
`y * width + x`. Contoh lebar 21: petak (3, 2) -> indeks 45.

### 7. Tampilan (`apps/web/src`)

- `main.ts` membuat `Phaser.Game` dengan ukuran dunia 1008 x 776 px (21 x 48 lebar,
  15 x 48 + 56 HUD tinggi) dan `Scale.FIT` supaya menyesuaikan jendela.
- `scenes/MatchScene.ts` membaca seed dari URL (atau membuat seed acak), memanggil
  `generateMap`, lalu `drawMap`.
- `render/drawMap.ts` menggambar tiap petak dengan bentuk sederhana dari
  `render/palette.ts`. Semua gambar dimasukkan ke satu Container supaya bisa dihapus
  sekaligus saat peta diganti.

## Masalah yang ditemui

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Build memperingatkan chunk di atas 500 KB | Phaser sendiri sekitar 1,2 MB (320 KB gzip) | `chunkSizeWarningLimit: 1500` di `vite.config.ts` |
| Muncul scrollbar di samping canvas | Canvas sedikit melebihi tinggi halaman | `overflow: hidden` di `body` |
| Versi `latest` Phaser di npm adalah 4.x | Phaser 4 sudah rilis stabil | Kunci ke `^3.90.0` sesuai keputusan (ADR-0003) |
| Area aman 1 langkah tidak cukup | Dengan jangkauan awal 2, mercon di pojok menyapu seluruh petak di dekatnya | Area aman diperluas menjadi semua petak dalam 2 langkah (BFS) |

## Urutan membaca kode

1. `packages/game/src/rng.ts`: dasar determinisme.
2. `packages/game/src/map.ts`: mulai dari `generateMap`, lalu fungsi-fungsi yang
   dipanggilnya sesuai urutan.
3. `packages/game/src/map.test.ts`: aturan peta dalam bentuk yang bisa dijalankan.
4. `apps/web/src/main.ts` -> `scenes/MatchScene.ts` -> `render/drawMap.ts`.

## Cara mencoba

```
pnpm install
pnpm test          # 17 test harus lulus
pnpm typecheck
pnpm dev           # buka http://localhost:5173
```

Eksperimen yang disarankan:

- Buka `http://localhost:5173/?seed=2026` dua kali. Petanya harus identik.
- Tekan R beberapa kali dan perhatikan seed di URL berubah.
- Ubah `crateDensity` di `GANG_KAMPUNG_CONFIG` menjadi `0.9`, lalu `0.3`. Lihat
  perbedaannya di browser (Vite memuat ulang otomatis). Jalankan `pnpm test` dan
  perhatikan test rasio kardus yang gagal: test itu menjaga angka desain.
- Ubah `spawnSafeSteps` menjadi `0` dan lihat titik muncul yang langsung terkepung
  kardus.
- Coba tambahkan `import "phaser";` di `packages/game/src/map.ts`, lalu jalankan
  `pnpm --filter @mercon-mania/game typecheck`. Harus gagal: itulah batas logic dan
  tampilan yang dijaga pnpm. Hapus lagi setelahnya.
