# ADR-0003: pnpm monorepo and tooling

Status: Accepted (2026-12-25), keputusan 5 digantikan oleh ADR-0006

## Context

ADR-0001 menetapkan bahwa logic game harus TypeScript murni yang tidak tahu apa-apa
tentang Phaser, DOM, atau jaringan. Di v0.5 logic yang sama akan dipakai server online.
Perlu struktur repo yang membuat batas ini dijaga oleh tool, bukan hanya oleh disiplin.

## Decision

1. **Monorepo dengan pnpm workspaces**:

```
mercon-mania/
  packages/game/   logic murni (@mercon-mania/game), tanpa dependency runtime
  apps/web/        tampilan Phaser + Vite (@mercon-mania/web)
  apps/server/     (nanti, v0.5)
```

2. `packages/game` diekspor langsung dari source TypeScript (`exports: ./src/index.ts`),
   tanpa langkah build. Vite dan Vitest sama-sama bisa membaca TypeScript.
3. `packages/game/tsconfig.json` memakai `lib: ["ES2022"]` dan `types: []`, jadi `window`,
   `document`, dan API browser lain tidak dikenal di logic. Memakainya langsung error
   saat typecheck.
4. Tooling: Vite 8 untuk dev server dan build, Vitest 5 untuk unit test, TypeScript 7
   mode strict ditambah `noUncheckedIndexedAccess`.
5. Phaser dikunci di versi 3 (`^3.90.0`) walaupun Phaser 4 sudah rilis stabil.
6. Akhir baris dipaksa LF lewat `.gitattributes`.

## Alternatives considered

### Struktur repo

- Satu app Vite, logic di `src/game`
  - Pro: setup paling sederhana, satu `package.json`.
  - Kontra: tidak ada yang menghalangi logic mengimpor Phaser. Logic harus dipindah
    keluar saat server dibuat.
- Monorepo npm workspaces
  - Pro: tidak perlu memasang pnpm.
  - Kontra: npm mengangkat (hoist) semua dependency ke `node_modules` di root, jadi
    `packages/game` tetap bisa mengimpor Phaser walaupun tidak mendaftarkannya.
    Kelebihan utama monorepo hilang.
- Monorepo pnpm workspaces (dipilih)
  - Pro: pnpm hanya memberi akses ke dependency yang didaftarkan sendiri oleh package.
    `import "phaser"` di `packages/game` langsung gagal. Server tinggal ditambahkan.
  - Kontra: setup awal lebih banyak, perlu `corepack enable pnpm`.

### Test runner

- Vitest (dipilih)
  - Pro: satu ekosistem dengan Vite, cepat, mode watch nyaman, TypeScript tanpa setup.
  - Kontra: satu dependency tambahan.
- `node:test`
  - Pro: bawaan Node, tanpa dependency.
  - Kontra: dukungan TypeScript dan tampilan hasil kurang nyaman.

### Versi Phaser

- Phaser 3.90 (dipilih)
  - Pro: tutorial, contoh, dan jawaban di internet paling banyak. Fitur yang dipakai
    (scene, graphics, sprite, tween, input) stabil.
  - Kontra: bukan lini utama lagi, perbaikan baru masuk ke Phaser 4.
- Phaser 4
  - Pro: renderer baru, lini yang aktif dikembangkan.
  - Kontra: materi belajar masih sedikit.

## Consequences

- Batas logic dan tampilan dijaga tiga lapis: dependency pnpm, `lib` di tsconfig, dan
  review. Yang belum terjaga otomatis: pemakaian `Math.random()` dan `Date.now()` di
  logic (keduanya bagian dari ES2022). Untuk sementara dijaga lewat review; bisa ditambah
  aturan lint kalau mulai sering terjadi.
- Pindah ke Phaser 4 nanti hanya menyentuh `apps/web`, karena logic tidak bergantung pada
  Phaser.
