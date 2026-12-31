# v0.6 langkah 5: bentuk ledakan sebagai data

Hasil akhir: selain plus, logic game mengenal tiga bentuk ledakan baru. Di langkah ini
bentuknya baru bisa didapat lewat flag dev `?give=`; power-up, model mercon, dan HUD
menyusul di langkah 6.

| Bentuk | Arah | Aturan khusus |
|---|---|---|
| plus | 4 arah lurus | bawaan, tidak berubah |
| roket | 2 arah di sumbu hadap saat menaruh | jangkauan +2, paling jauh 9 |
| kincir | 4 arah diagonal | melompati dinding di dalam arena, berhenti di pagar |
| tembus | 4 arah lurus | kardus hancur dan api jalan terus di belakangnya |

Gambar tiap bentuk ada di `game-design.md` Bagian 4.3. Alasan bentuk disimpan sebagai
tabel data dan disalin ke mercon saat ditaruh ada di ADR-0021.

## Bentuk besar

```
PlayerState.blastType ("plus" di awal ronde)  + facing
        |
        v  tryPlaceBomb -> blastShapeFor(player)        (pocong -> PLUS_BLAST)
BombState { range, blastType, axis }    <- disalin saat ditaruh, seperti range
        |
        v  saat meledak
computeBlastArea(map, bomb)
  rule = BLAST_RULES[bomb.blastType]
  untuk setiap arah rule, langkah 1..min(range + rangeBonus, maxRange):
    dinding  -> jumpsInnerWalls dan bukan pagar? lewati : berhenti
    kardus   -> catat kardus; passesCrates? lanjut : berhenti
    lainnya  -> jadi api, lanjut
        |
        +--> updateBombs (ledakan sungguhan)
        +--> bot/danger.ts (bot memperkirakan bahaya dengan fungsi yang sama)
```

## Langkah membangun dari nol

### 1. State (`packages/game/src/state.ts`)

- `BlastType = "plus" | "roket" | "kincir" | "tembus"` dan
  `BlastAxis = "horizontal" | "vertical"`.
- `PlayerState.blastType`, diisi `"plus"` oleh `createMatch`.
- `BombState.blastType` dan `BombState.axis`. Keduanya disalin saat mercon ditaruh, sama
  seperti `range`, jadi mercon yang sudah ditaruh atau sedang meluncur karena ditendang
  tidak berubah bentuk walaupun pemiliknya mengambil power-up lain.

### 2. Tabel aturan (`packages/game/src/bombs.ts`)

- Arah disimpan sebagai daftar vektor: `STRAIGHT_DIRECTIONS`, `AXIS_DIRECTIONS`
  (horizontal dan vertical), `DIAGONAL_DIRECTIONS`.
- `BlastRule { directions, rangeBonus, maxRange, passesCrates, jumpsInnerWalls }`, satu
  baris per bentuk di `BLAST_RULES`. Menambah bentuk baru berarti menambah satu baris,
  bukan menulis loop baru.
- `ROKET_RANGE_BONUS = 2` dan `MAX_ROKET_RANGE = 9` diekspor supaya test dan UI memakai
  angka yang sama.

### 3. Satu loop untuk semua bentuk (`computeBlastArea`)

Loop lama untuk plus dipertahankan, hanya arah dan dua cabangnya yang dibaca dari tabel.
Contoh jangkauan 2 di tempat terbuka:

- plus: 1 + 4 x 2 = 9 petak api
- roket: jangkauan 4 ke dua arah, 1 + 2 x 4 = 9 petak dalam satu garis
- kincir: 1 + 4 x 2 = 9 petak di dua garis diagonal yang bersilangan

`isMapBorder(map, x, y)` di `map.ts` membedakan pagar arena dari tiang. Kincir melewati
tiang tetapi tidak pernah keluar arena.

### 4. Bentuk mercon baru (`blastShapeFor`, `axisOf`)

- `blastShapeFor(player)` mengembalikan `{ blastType, axis }` untuk mercon baru. Pocong
  selalu `PLUS_BLAST`, karena cabe rawit tetap plus.
- `axisOf(facing)`: kiri dan kanan -> horizontal, atas dan bawah -> vertical. Pemain yang
  diam memakai arah hadap terakhirnya.
- Dipakai `tryPlaceBomb` dan `Bot` (untuk mercon khayalan saat menimbang tempat aman),
  supaya bot tidak salah menebak bentuk mercon sendiri.
- Mercon lemparan penonton (`throws.ts`) memakai `...PLUS_BLAST`.

### 5. Protokol dan alat dev

- `PROTOCOL_VERSION` naik dari 7 ke 8 karena bentuk state di snapshot berubah. Tab lama
  yang masih terbuka mendapat pesan "muat ulang", bukan rusak diam-diam.
- `?give=roket|kincir|tembus` (`apps/web/src/settings/urlOverrides.ts`,
  `readGivenBlastType` dan `giveBlastType`) memberi bentuk itu ke pemain keyboard sejak
  awal ronde lokal.

## Masalah yang ditemui

- **Kincir di persimpangan peta bertiang.** Tiang ada di semua petak yang x dan y-nya
  genap. Pemain di persimpangan (x dan y ganjil) punya empat tetangga diagonal yang
  semuanya tiang:

  ```
  # . # . #
  . . P . .     P di persimpangan: keempat diagonalnya tiang
  # . # . #
  ```

  Kalau diagonal dihalangi tiang seperti api biasa, kincir hanya membakar petaknya sendiri
  di sebagian besar Gang Kampung dan Pinggir Kali. Karena itu ada `jumpsInnerWalls`.
- **Power-up di balik kardus ikut terbakar.** Tembus menghancurkan beberapa kardus sekaligus,
  dan isi kardus muncul di tick yang sama. Kalau petak kardus ikut jadi api, power-up yang
  baru muncul langsung hangus. Petak kardus tetap dicatat di `crateTiles` saja, tidak
  pernah di `flameTiles`.
- **Literal state di test.** Menambah field wajib ke `PlayerState` dan `BombState` membuat
  setiap test yang menulis objek itu langsung gagal typecheck. `makeBomb` dan `TestPlayer`
  di `testing/makeState.ts` diberi nilai bawaan, lalu literal yang tersisa di
  `steering.test.ts`, `movement.test.ts`, `playerStep.test.ts`, dan `throws.test.ts`
  diperbaiki.

## Cara mencoba

1. `pnpm dev`, buka `http://localhost:5173/?give=kincir&players=3&hazards=0`.
2. Enter, lalu V untuk kamera dari atas. Taruh mercon di sebelah tiang: api melompati
   tiang dan muncul di petak diagonal berikutnya, lalu berhenti di pagar.
3. `?give=roket`: hadap kiri atau kanan, atau atas atau bawah, sebelum menaruh mercon.
4. `?give=tembus` di deretan kardus: semua kardus dalam jangkauan hancur.
5. Eksperimen: ubah `jumpsInnerWalls` kincir jadi `false` di `BLAST_RULES`, lalu jalankan
   `pnpm --filter @mercon-mania/game test blastShapes`. Test "jumps over pillars on all
   four diagonals" gagal, dan di game kincir di persimpangan hanya membakar petaknya sendiri.

Urutan membaca kode: `packages/game/src/state.ts` (`BlastType`, `BombState`),
`bombs.ts` (`BLAST_RULES`, `computeBlastArea`, `blastShapeFor`), `blastShapes.test.ts`,
`map.ts` (`isMapBorder`), `bot/danger.ts`, `apps/web/src/settings/urlOverrides.ts`.
