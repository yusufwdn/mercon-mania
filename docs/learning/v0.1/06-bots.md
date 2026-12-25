# v0.1 langkah 6: bot

Hasil akhir langkah ini: satu pemain melawan 7 bot di Gang Kampung. Bot kabur dari
ledakan, menghancurkan kardus, mengambil power-up, dan menyerang. Ada tiga tingkat
kesulitan lewat `?bots=mudah|normal|susah`. Keputusan arsitekturnya dicatat di
ADR-0007.

## Alur

```
main.ts collectInputs()                       sebelum setiap tick
  P1 (dan P2)  <- KeyboardInput.getInputs()
  sisanya      <- bot.decide(state)

Bot.decide(state)                             packages/game/src/bot/Bot.ts
  danger = computeDangerMap(...)              danger.ts: petak mana terbakar kapan
  waktunya berpikir? (jadwal / sampai tujuan / tersangkut)
    think():
      petakku berbahaya?    -> findEscape            BFS dengan batas waktu per petak
      musuh di jalur ledak? -> wantsToAttack + escapeAfterPlacing
      power-up dekat?       -> findPowerUp
      petak bagus buat bom? -> findBombSpot          nilai kardus/musuh, cek jalan kabur
      selain itu            -> findWanderPath
  followPath()                                steering.ts: jalur petak -> arah tombol
  -> { move, placeBomb }
```

## Langkah membangun dari nol

### 1. Peta bahaya (`bot/danger.ts`)

Satu angka per petak: berapa tick lagi petak itu terbakar. `0` = sedang berapi,
`SAFE` (tak hingga) = tidak terkena mercon mana pun.

Ledakan berantai dihitung dengan menurunkan sumbu mercon yang terkena ledakan mercon
lain, diulang sampai stabil. Contoh dari test:

```
A sumbu 10 di (2, 2), B sumbu 100 di (4, 2), jangkauan 2

  .  .  A  .  B  .  X     A mengenai B -> B ikut meledak di tick 10
                          X (6, 2) hanya terkena B, tapi bernilai 10, bukan 100
```

Bot level mudah memakai `includeChains = false`, jadi ia mengira X baru berbahaya di
tick 100. Itu salah satu cara membuat bot mudah ceroboh tanpa logic terpisah.

Area ledakan memakai `computeBlastArea` dari `bombs.ts`, fungsi yang sama dengan yang
dipakai `tick()`. Kalau aturan ledakan berubah, perkiraan bot ikut berubah.

### 2. Cari jalan (`bot/pathfinding.ts`)

BFS dari petak bot. Karena setiap langkah sama mahalnya, BFS otomatis menemukan jalur
terpendek dan mendaftar petak urut dari yang terdekat (`order`). Larangan masuk
ditentukan pemanggil lewat `canEnter(index, steps)`.

Yang paling penting ada di `findEscape` (Bot.ts): petak berbahaya boleh dilewati asal
sempat ditinggalkan sebelum terbakar.

```
kecepatan 80 unit/tick -> 1200 / 80 = 15 tick per petak, cadangan 6 tick (normal)

petak langkah ke-1 boleh dimasuki kalau terbakar setelah (1 + 1) x 15 + 6 = 36 tick
petak langkah ke-2 boleh dimasuki kalau terbakar setelah (2 + 1) x 15 + 6 = 51 tick
```

### 3. Ikuti jalur (`bot/steering.ts`)

Mengubah jalur petak menjadi arah tombol. Dua aturan kecil yang membuatnya tidak
tersangkut:

- Titik jalan dianggap tercapai kalau jaraknya paling jauh satu langkah tick (`speed`).
  Pemain jarang berhenti tepat di titik tengah karena terus berjalan.
- Kalau harus belok tetapi posisi sudah lewat lebih dari 480 unit dari tengah petak
  (batas toleransi ADR-0005), tekan dulu arah sebaliknya sampai masuk toleransi. Tanpa
  ini, `movePlayer` menolak belokan dan bot diam selamanya.

Test `backs up first when too far past a corner to turn` membuktikan aturan kedua.

### 4. Otak bot (`bot/Bot.ts`)

`think()` berjalan setiap `thinkIntervalTicks`, ditambah saat sampai di tujuan yang
butuh tindakan, atau saat tersangkut 20 tick. Di antaranya bot hanya mengikuti jalur.

Inti keamanannya adalah "membayangkan" mercon: sebelum menaruh, bot menambah mercon
khayalan (`imaginedBomb`), menghitung ulang peta bahaya, lalu mencari jalan kabur. Kalau
tidak ada, mercon tidak ditaruh. Test `never places a bomb when there is no way out`
membuktikannya.

Memilih tempat mercon (`findBombSpot`): nilai = kardus yang akan hancur (yang belum
diincar mercon lain) + musuh di jalur ledakan. Biaya = jarak - 2 x nilai + sedikit acak.
Contoh: petak 3 langkah yang mengenai 2 kardus (biaya 3 - 4 = -1) mengalahkan petak
1 langkah yang mengenai 1 kardus (biaya 1 - 2 = -1, seri, lalu ditentukan acak kecil).

Lookahead level susah (`isTrapped`): sebelum menyerang, bot mengecek apakah musuh masih
punya jalan kabur dengan menganggap musuh bermain sempurna. Musuh yang terjebak selalu
diserang. Bot susah juga menghindari ujung lorong buntu saat ada musuh dalam 4 petak.

### 5. Tingkat kesulitan (`bot/difficulty.ts`)

Satu tabel angka, logic yang sama. Menyetel bot saat playtest cukup mengubah tabel itu.

### 6. Web (`apps/web/src/main.ts`, `urlOptions.ts`)

`readLocalOptions()` membaca `?players=`, `?humans=`, `?bots=`. `startMatch` membuat
satu `Bot` per slot setelah pemain keyboard, dengan seed ronde. `collectInputs`
menggabungkan input keyboard dan bot. Karena dipanggil MatchRunner tepat sebelum setiap
tick, `runner.current` di sana adalah state yang akan dimajukan, dan bot memutuskan dari
state itu.

HUD menampilkan jumlah dan level bot, dan layar hasil menandai pemenang bot, misalnya
"P3 (bot) menang!".

## Hasil uji ronde penuh

8 bot, 6 seed per level, 3 menit (diukur dengan skrip sementara, tidak masuk repo):

| Level | Kardus habis | Power-up diambil | Kematian per ronde | Ronde selesai sebelum waktu habis |
|---|---|---|---|---|
| Mudah | 6 dari 6 | 20 sampai 28 | 3 sampai 6 | 0 dari 6 |
| Normal | 6 dari 6 | 19 sampai 29 | 4 sampai 7 | 1 dari 6 |
| Susah | 6 dari 6 | 20 sampai 26 | 5 sampai 7 | 2 dari 6 |

Satu ronde penuh 8 bot butuh sekitar 0,2 sampai 0,5 detik waktu komputer untuk 10800
tick, jadi bot tidak terasa di frame rate.

Perbedaan antar level masih tipis, dan ronde dengan 8 bot sering berakhir karena waktu
habis. Ini titik awal untuk playtest, bukan angka final.

## Masalah yang ditemui dan dihindari

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Bot bisa diam selamanya di tikungan | `movePlayer` menolak belok kalau posisi lewat lebih dari 480 unit dari tengah petak | `steerAlongPath` mundur dulu sampai masuk toleransi |
| Bot mengebom kardus yang sudah diincar mercon lain | Nilai petak menghitung semua kardus di jalur ledakan | `cratesAlreadyTargeted` membuang kardus yang sudah akan hancur |
| Mercon bot jatuh di petak sebelah | Bot berjalan dan menaruh mercon di tick yang sama, posisinya bisa melewati batas petak | Bot diam di tick saat menaruh mercon |
| Pemain yang diam langsung jadi korban | Bot memang mendekati dan menyerang musuh | Bukan bug, memang begitu seharusnya |

## Urutan membaca kode

1. `docs/decisions/ADR-0007-bots-as-input-producers.md`
2. `packages/game/src/bot/danger.ts`, lalu `danger.test.ts`
3. `packages/game/src/bot/pathfinding.ts`, lalu `pathfinding.test.ts`
4. `packages/game/src/bot/steering.ts`, lalu `steering.test.ts`
5. `packages/game/src/bot/difficulty.ts`
6. `packages/game/src/bot/Bot.ts` (mulai dari komentar kelas, `decide`, `think`), lalu
   `Bot.test.ts`
7. `apps/web/src/urlOptions.ts`, `apps/web/src/main.ts` (`startMatch`, `collectInputs`)

## Cara mencoba

```
pnpm test    # 114 test
pnpm dev     # http://localhost:5173/?seed=2026
```

- `?bots=mudah`, `?bots=susah`: bandingkan seberapa cepat lu gosong.
- `?humans=2`: berdua di satu keyboard melawan 6 bot.
- `?players=2`: satu lawan satu dengan bot, paling enak untuk mengamati cara bot kabur.

Eksperimen yang disarankan:

- Di `difficulty.ts`, ubah `safetyMarginTicks` normal ke `-10`. Bot jadi nekat melewati
  petak yang hampir meledak dan lebih sering gosong sendiri.
- Di `Bot.ts` bagian `findBombSpot`, buat calon tempat mercon langsung dipilih walau
  `escape` bernilai null (pakai `escape ?? []`), lalu jalankan `pnpm test`. Test
  `never places a bomb when there is no way out` gagal: bot mengebom dirinya sendiri.
- Di `steering.ts`, hapus cabang `if (Math.abs(sideOffset) > CORNER_TOLERANCE_UNITS)`
  dan jalankan `pnpm test`. Empat test gagal: test tikungan di `steering.test.ts` dan tiga
  test ronde di `Bot.test.ts`, karena bot yang tersangkut di tikungan ikut gosong atau
  tidak sempat menghabiskan kardus.
