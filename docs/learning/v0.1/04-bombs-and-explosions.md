# v0.1 langkah 4: mercon dan ledakan

Hasil akhir langkah ini: pemain 1 menaruh mercon dengan Spasi, pemain 2 dengan Enter.
Mercon berdenyut makin cepat, meledak setelah 2,5 detik dalam bentuk plus, menghancurkan
kardus, memicu mercon lain, dan membuat pemain yang terkena jadi gosong. Dua pemain di
satu keyboard sudah bisa saling mengebom.

## Alur satu tick

```
tick(state, inputs)                                   packages/game/src/match.ts
  |
  |-- 1. gerak      movePlayer(..., bombTiles)        pemain hidup saja, mercon menghalangi
  |
  |-- 2. mercon     updateBombs(map, bombs, flames)   packages/game/src/bombs.ts
  |                   api: ticksLeft - 1, buang yang habis
  |                   mercon: fuseTicks - 1
  |                   antrean = sumbu habis ATAU berdiri di api
  |                   selama antrean ada isinya:
  |                     ledakkan -> computeBlastArea (plus, berhenti di dinding/kardus)
  |                     mercon lain yang kena api -> masuk antrean (berantai)
  |                   kardus yang kena -> lantai
  |
  |-- 3. taruh      tryPlaceBomb() untuk yang menekan tombol
  |
  |-- 4. gosong     pemain hidup di petak berapi -> alive = false
  v
{ state, events }   events: bombPlaced, bombExploded, crateDestroyed, playerBurned
```

Di sisi web, satu frame sekarang menjadi:

```
runner.advance(waktu, collectInputs)   collectInputs dipanggil SEBELUM SETIAP tick
view.applyEvents(runner.drainEvents()) kardus yang hancur dihapus dari scene
view.draw(previous, current, alpha)    pemain, mercon, api disamakan dengan state
```

## Langkah membangun dari nol

### 1. Data mercon, api, dan event (`packages/game/src/state.ts`)

`PlayerState` mendapat `alive`, `bombCapacity` (awal 1), dan `bombRange` (awal 2).
`GameState` mendapat `bombs`, `flames`, dan `nextBombId`. Setiap mercon punya id unik
supaya tampilan bisa mencocokkan objek 3D yang sama dari frame ke frame.

`PlayerInput` mendapat `placeBomb`. Artinya "baru ditekan di tick ini", bukan "sedang
ditahan". Kalau artinya "ditahan", menahan Spasi akan menaruh mercon setiap kali jatah
kosong, dan itu bukan yang diinginkan pemain.

`tick()` sekarang mengembalikan `{ state, events }`. State menjawab "sekarang seperti
apa", event menjawab "barusan terjadi apa". Kardus yang hilang sebenarnya bisa
disimpulkan dengan membandingkan peta lama dan baru, tetapi suara ledakan atau serpihan
kardus nanti butuh kejadian yang tepat satu kali, dan event memberikannya langsung.

### 2. Aturan mercon (`packages/game/src/bombs.ts`)

Konstanta waktu dalam tick: `FUSE_TICKS = 150` (2,5 detik), `FLAME_TICKS = 30`
(0,5 detik).

`tryPlaceBomb` menolak kalau pemain gosong, jatah mercon habis, atau petak sudah berisi
mercon. Petak mercon = petak tempat titik tengah pemain berada (`unitsToTile`). Jangkauan
disalin ke mercon saat ditaruh, jadi power-up yang diambil belakangan tidak mengubah
mercon yang sudah menyala.

`computeBlastArea` berjalan ke empat arah, petak demi petak. Contoh jangkauan 2 dari
(4, 4) di peta terbuka:

```
kanan: (5,4) lantai -> api, (6,4) lantai -> api, sudah 2 petak -> berhenti
kiri : (3,4) kardus -> catat kardus, berhenti (petak kardus tidak menyala)
atas : (4,3) dinding -> berhenti, tidak kena
bawah: (4,5), (4,6) -> api
total api: (4,4) + 2 + 0 + 2 = 5 petak, kardus hancur: 1
```

`updateBombs` memakai antrean untuk ledakan berantai. Tanpa antrean, mercon B yang
terkena ledakan A baru meledak di tick berikutnya, dan rantai lima mercon akan terlihat
seperti efek domino yang lambat. Dengan antrean, semuanya meledak di tick yang sama,
sesuai GDD Bagian 4.3 ("ikut meledak saat itu juga").

Mercon juga meledak kalau berdiri di api yang masih menyala. Contoh: api dari ledakan A
masih menyala 20 tick lagi di petak X, lalu pemain menaruh mercon di X. Di tick
berikutnya mercon itu langsung meledak.

Semua ledakan dalam satu tick memakai peta di awal tick. Akibatnya dua mercon yang
meledak bersamaan tidak bisa menembus dua kardus berjajar. Kalau peta diperbarui di
tengah antrean, hasilnya bergantung pada urutan mercon di array, dan logic yang
bergantung pada urutan array mudah menghasilkan bug yang sulit dilacak.

### 3. Mercon sebagai halangan (`packages/game/src/movement.ts`)

`movePlayer` menerima `bombTiles`, himpunan indeks petak yang berisi mercon. `isWalkable`
sekarang berarti "lantai dan bukan mercon".

Pemain yang menaruh mercon di bawah kakinya tetap bisa keluar tanpa kode khusus, karena
gerak hanya memeriksa petak berikutnya, tidak pernah petak tempat pemain berdiri
(ADR-0005). Begitu keluar, petak itu menjadi petak berikutnya kalau ia berbalik, dan
mercon menghalangi. Satu aturan kecil yang konsisten menggantikan daftar "boleh
menembus" yang biasanya dipakai di game sejenis.

### 4. Urutan dalam tick (`packages/game/src/match.ts`)

Urutannya gerak -> mercon dan api -> taruh -> gosong. Dua alasan:

- Taruh sesudah `updateBombs`, supaya mercon baru tidak langsung dikurangi satu tick dan
  sumbunya tepat 150 tick.
- Gosong paling akhir, supaya pemain yang berjalan masuk ke api di tick ini ikut terkena,
  dan pemain yang berdiri di api baru juga terkena.

### 5. Tombol mercon (`apps/web/src/input/KeyboardInput.ts`)

Spasi dan Enter tidak disimpan sebagai "ditahan", melainkan sebagai tanda tertunda
(`pendingBomb`) yang dipakai oleh `getInputs()` berikutnya lalu dikosongkan.

### 6. Input per tick (`apps/web/src/match/MatchRunner.ts`)

`advance` sekarang menerima fungsi `readInputs`, bukan array input. Fungsi itu dipanggil
tepat sebelum setiap tick. Kenapa tidak sekali per frame seperti sebelumnya:

```
monitor 144 Hz: frame 6,9 ms, tick 16,7 ms
  frame 1: akumulator 6,9  -> 0 tick   (input dibaca per frame -> tekanan Spasi hilang)
  frame 2: akumulator 13,8 -> 0 tick
  frame 3: akumulator 20,7 -> 1 tick

monitor 30 Hz: frame 33,3 ms
  frame 1: 2 tick                       (input dibaca per frame -> mercon ditaruh 2 kali)
```

Dengan dibaca per tick, tekanan menunggu sampai ada tick, dan hanya tick pertama yang
memakainya. MatchRunner juga mengumpulkan event dari semua tick dalam satu frame, lalu
tampilan mengambilnya lewat `drainEvents()`.

### 7. Tampilan (`apps/web/src/render/`)

- `effects.ts`: model mercon (tabung merah, pita kuning, sumbu, percikan) dan api (kotak
  oranye emissive). Geometri dan materialnya dibuat sekali dan dipakai bersama, karena
  mercon dan api muncul dan hilang puluhan kali per ronde.
- `GameView.syncBombs` dan `syncFlames`: setiap frame, buat objek untuk mercon atau api
  yang belum punya, hapus yang sudah tidak ada di state. Mercon dicocokkan lewat id, api
  lewat indeks petak.
- Kardus: `buildMap3d` mengembalikan `Map<indeks petak, Mesh>`, dan `applyEvents`
  menghapus mesh saat `crateDestroyed` datang.
- Gosong: `applyGosong` menghitamkan material karakter dan menambah rambut kribo. Setelah
  1,5 detik karakter disembunyikan.

Mercon dan api ditaruh di `effectsRoot`, terpisah dari `matchRoot`. `matchRoot` di-dispose
saat ganti ronde, sedangkan geometri bersama di `effects.ts` tidak boleh di-dispose
(mercon ronde berikutnya masih memakainya).

## Masalah yang ditemui dan dihindari

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Tekanan Spasi bisa hilang atau terpakai dua kali | Input dibaca sekali per frame, padahal satu frame bisa berisi 0 atau 2 tick | Input dibaca per tick lewat fungsi `readInputs` |
| Pemain langsung terjebak setelah menaruh mercon | Di banyak implementasi, petak mercon langsung dianggap tembok | Gerak hanya memeriksa petak berikutnya, jadi keluar dari petak sendiri selalu bisa |
| Hasil dua ledakan bersamaan bisa berbeda tergantung urutan array | Peta diperbarui di tengah antrean ledakan | Area ledakan selalu dihitung dari peta awal tick, kardus diubah di akhir |

## Urutan membaca kode

1. `packages/game/src/state.ts`
2. `packages/game/src/bombs.ts`, lalu `bombs.test.ts`
3. `packages/game/src/movement.ts` (`isWalkable` dan `bombTiles`)
4. `packages/game/src/match.ts` (`tick`)
5. `apps/web/src/input/KeyboardInput.ts` (`pendingBomb`)
6. `apps/web/src/match/MatchRunner.ts` (`advance`, `drainEvents`)
7. `apps/web/src/render/effects.ts`, lalu `GameView.ts` (`applyEvents`, `syncBombs`,
   `syncFlames`, `showBurned`)

## Cara mencoba

```
pnpm test    # 62 test
pnpm dev     # http://localhost:5173/?seed=2026
```

Eksperimen yang disarankan:

- Taruh mercon lalu diam di tempat: gosong. Taruh, jalan dua petak, lalu belok di
  tikungan: selamat, karena api tidak menjalar diagonal.
- Taruh mercon, jalan keluar, lalu coba masuk lagi: tertahan di depan mercon.
- Di `match.ts`, ubah `BASE_BOMB_CAPACITY` ke `3` dan `BASE_BOMB_RANGE` ke `5`. Taruh tiga
  mercon berjajar dan lihat ketiganya meledak di frame yang sama.
- Di `bombs.ts`, pindahkan `flameTiles.push({ x, y })` ke atas pengecekan kardus, lalu
  jalankan `pnpm test`. Test kardus gagal karena petak kardus ikut menyala. Kembalikan.
- Di `match.ts`, pindahkan langkah 3 (taruh) ke sebelum langkah 2, lalu jalankan
  `pnpm test`. Test "explodes exactly when the fuse runs out" masih lolos karena memakai
  mercon buatan, tetapi mercon dari tombol sekarang meledak satu tick lebih cepat (149).
  Ini contoh kenapa urutan dalam tick ditulis eksplisit di komentar.
