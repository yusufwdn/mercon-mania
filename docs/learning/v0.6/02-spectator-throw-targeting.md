# v0.6 langkah 4: lemparan penonton mengincar pemain

Hasil akhir: di 60 detik terakhir, mercon lemparan penonton jatuh di sekitar pemain yang
masih hidup, paling jauh 5 petak (Manhattan), bukan di petak acak seluruh arena. Waktu,
jeda, sumbu, dan jangkauan lemparan tidak berubah (`game-design.md` Bagian 7).

Sebelum v0.6 petak tujuan diundi dari semua lantai kosong. Arena 21 x 15 jauh lebih luas
daripada sekitar satu pemain, jadi sebagian besar lemparan jatuh jauh dari siapa pun dan
twist ini jarang terasa mengancam.

## Alur

```
tick() di match.ts
  1. gerak pemain              -> placedPlayers (posisi setelah bergerak di tick ini)
  2. taruh mercon pemain       -> bombs
  3. updateThrows(state, bombs, placedPlayers, tick)
       saatnya melempar?  -> pickThrowTarget(map, players, bombs, incoming, seed, nomor)
         freeTiles  = lantai tanpa mercon dan tanpa lemparan lain yang sedang terbang
         rng        = Rng(seed lemparan ^ nomor lemparan)
         victim     = undi satu pemain berstatus hidup
         nearTiles  = freeTiles yang |dx| + |dy| <= 5 dari petak victim
         nearTiles ada?  ya -> undi dari nearTiles
                         tidak (atau tidak ada pemain hidup) -> undi dari freeTiles
```

## Langkah membangun dari nol

1. **Konstanta** `THROW_NEAR_PLAYER_RADIUS = 5` di `packages/game/src/throws.ts`. Jarak
   Manhattan dipakai karena pemain dan api bergerak per baris dan kolom, bukan diagonal.
2. **`collectFreeTiles`** dipisah dari undian. Urutannya tetap (baris lalu kolom) supaya
   hasil undian bisa diulang dari seed yang sama.
3. **`pickThrowTarget`** mengundi korban dulu, baru petak. Urutan ini membuat setiap pemain
   hidup punya peluang sama untuk diincar, berapa pun petak kosong di sekitarnya.
   - Pocong dan pemain gosong tidak diincar (`isAlive`).
   - Petak tempat korban berdiri boleh terpilih (jarak 0).
   - Contoh: korban di (3, 3). Petak (8, 3) berjarak 5 + 0 = 5, boleh. Petak (7, 5)
     berjarak 4 + 2 = 6, terlalu jauh.
   - Petak berjarak 4-5 jauh lebih banyak daripada berjarak 0-1, jadi lemparan biasanya
     jatuh beberapa petak dari pemain, jarang tepat di kakinya.
4. **Rng per lemparan**: `new Rng(throwSeed ^ Math.imul(throwNumber + 1, THROW_SEED_SALT))`.
   Lemparan ke-n selalu memakai angka acak yang sama untuk seed yang sama, apa pun yang
   terjadi sebelumnya di ronde, dan state tidak perlu menyimpan isi Rng.
5. **`updateThrows` menerima `players`**. `match.ts` mengoper `placedPlayers`, posisi
   setelah langkah gerak di tick yang sama.

Protokol tidak berubah: bentuk state lemparan sama, hanya cara memilih petaknya.

## Masalah yang ditemui

Tidak ada masalah besar. Dua hal yang perlu dijaga saat menulis kode:

- **Posisi pemain yang dipakai.** `state.players` di dalam `tick` masih berisi posisi awal
  tick. Sebelum v0.6 ini tidak penting karena lemparan tidak melihat pemain. Sekarang
  `match.ts` mengoper `placedPlayers`, dan test "uses the player's position after
  movement, not their spawn tile" menjaganya.
- **Semua petak dekat pemain terisi.** Misalnya pemain terkurung mercon dan lemparan lain.
  Tanpa jalan keluar, undian dari daftar kosong mengembalikan `undefined`. Fallback ke
  seluruh arena menangani kasus ini, sama seperti saat tidak ada pemain hidup.

## Cara mencoba

1. `pnpm dev`, Atur ronde -> durasi 3 menit, lalu tunggu 60 detik terakhir. Cincin merah
   tanda lemparan muncul di sekitar pemain, bukan tersebar di seluruh arena.
2. Main dengan beberapa bot: lemparan berpindah-pindah antara pemain yang masih hidup.
3. Eksperimen: ubah `THROW_NEAR_PLAYER_RADIUS` jadi 1. Hampir semua lemparan jatuh di
   petak pemain atau tepat di sebelahnya, dan 60 detik terakhir jadi sangat sulit.
4. Test: `pnpm --filter @mercon-mania/game test throws`.

Urutan membaca kode: `packages/game/src/throws.ts` (`pickThrowTarget`, `collectFreeTiles`,
`updateThrows`), `throws.test.ts` (blok `pickThrowTarget`), `match.ts` (langkah lemparan
di `tick`).
