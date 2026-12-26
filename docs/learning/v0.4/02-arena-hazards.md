# v0.4 langkah 2: bahaya arena

Hasil akhir:

- Gang Kampung: rombongan takbir bermotor (3 motor, bendera dan obor) melintasi satu
  lorong ganjil 10 petak per detik dan meninggalkan jejak api. Api itu membuat pemain
  gosong, memicu mercon, dan menabrak kardus sampai hancur (isinya jatuh).
- Lapangan: mati lampu 6 detik. Yang terlihat hanya cahaya di sekitar pemain hidup,
  4 obor di pojok arena, percikan sumbu, dan api.
- Pinggir Kali: air pasang naik dari bawah sampai 3 baris, bertahan, lalu surut. Di air
  jalan setengah kecepatan dan mercon melempem (hilang tanpa meledak, jatah kembali).
- Setiap kemunculan didahului peringatan 2 detik: garis merah di lorong motor, lampu
  byar-pet, atau riak air, ditambah banner merah dan suara.
- Banner awal ronde menampilkan nama peta dan bahayanya. Pengaturan "Bahaya arena" di
  Atur ronde, bawaan menyala.

## Jadwal

```
createHazard(mapId, seed)                 hazards.ts
  kemunculan pertama = 900 + Rng(seed ^ SALT).nextInt(901)   -> detik 15..30

updateHazard(hazard, map, tick)           tick() langkah 0
  tick == nextTick -> current = { startTick, row, direction }   event hazardWarning
                      nextTick += 1200 (20 detik, dihitung dari awal ke awal)
  elapsed == 120   -> event hazardStarted
  elapsed == 120 + activeTicks -> current = null, event hazardEnded

  startTick              +120 tick            + activeTicks
  |---- peringatan ----|------- aktif -------|
```

`activeTicks`: motor `(lebar - 2) x 6 + 18` = 132 tick di peta selebar 21, mati lampu
360 tick, air pasang `3 x 90 x 2 + 180` = 720 tick.

Baris dan arah motor diundi dengan `Rng(seed ^ (nomor kemunculan + 1) x SALT)`, pola yang
sama dengan lemparan penonton: state tidak perlu menyimpan isi Rng, dan undian satu
kemunculan tidak bergeser kalau kejadian lain berubah.

Semua posisi (kepala rombongan, tinggi air) dihitung dari tick, bukan disimpan. Logic,
bot, dan tampilan memanggil fungsi yang sama (`motorcadeHead`, `tideLevel`), jadi
ketiganya pasti sepakat.

## Langkah membangun dari nol

### 1. State (`state.ts`)

- `RoundRules.arenaHazards` dan `GameState.hazard: HazardState | null` (null = mati).
- Event `hazardWarning { kind, row }`, `hazardStarted`, `hazardEnded`, dan
  `bombFizzled` untuk mercon yang melempem.

### 2. Efek di `tick()` (`match.ts`)

```
langkah 0   updateHazard                     jadwal maju, event peringatan/mulai/selesai
langkah 1   moveWithTide                     di baris tergenang: speed / 2 untuk tick ini
langkah 2   fizzleFloodedBombs               mercon di baris tergenang dibuang
            applyMotorcade                   petak yang baru dimasuki motor -> api 18 tick,
                                             kardus -> lantai + crateDestroyed
            advanceWorld(..., destroyedCrates)   isi kardus yang ditabrak ikut jatuh
```

Api motor memakai `FlameState` biasa. Jadi aturan gosong, ledakan berantai, dan
hancurnya power-up tidak perlu kode baru. Api yang sudah ada di petak itu diambil yang
lebih lama (`max`), supaya motor tidak memadamkan api ledakan.

Air pasang tidak mengubah `speed` pemain secara permanen. `moveWithTide` memanggil
`movePlayer` dengan kecepatan separuh, lalu mengembalikan kecepatan aslinya. Contoh:
lari 4 petak per detik = 80 unit per tick -> 40 di air -> 15 tick menempuh 600 unit,
bukan 1200.

Saat ronde selesai, kemunculan yang sedang berjalan dihentikan (`current = null`), supaya
layar hasil tidak tertutup gelap atau air.

### 3. Bot (`bot/Bot.ts`)

- Motor: `motorcadeDanger` memberi setiap petak lorong itu `ticksUntilFire` = kapan
  motor tiba. Digabung ke peta bahaya biasa dengan `min`. Begitu peringatan muncul, bot
  menganggap lorong itu jalur ledakan dan menyingkir.
- Air: selama peringatan dan aktif, bot tidak menaruh mercon di 3 baris bawah
  (`inTideZone`), dan menghitung jalan kabur dengan kecepatan separuh di sana.
- Mati lampu: tidak ada perubahan (keputusan 3A). Bot tidak melihat layar.

### 4. Tampilan (`render/hazards/`)

- `hazardTimeline.ts` murni dan dites: tingkat gelap per tick (kedip saat peringatan,
  memudar 15 tick saat masuk dan keluar), kolom setiap motor (mulai 3 petak di luar
  arena, jarak 0,9 petak antar motor), dan lompatan motor saat melewati tembok tepi.
- `hazardModels.ts`: motor dengan pengendara berpeci, obor dengan `PointLight`, cahaya
  pemain, permukaan air dengan buih, garis peringatan, kepulan asap.
- `HazardView.ts` memilih isi sesuai jenis bahaya. Mati lampu meredupkan cahaya scene
  lewat `SceneLighting.setDarkness(amount)` milik `GameView`: cahaya langit dikali
  `1 - 0,94 x amount`, lampu utama `1 - 0,97 x amount`.
- `ui/Banner.ts`: banner tengah layar dengan fade 400 ms. Teks per bahaya ada di
  `ui/labels.ts` (`HAZARD_TEXT`).

### 5. Suara (`audio/sounds.ts`, `audio/soundCues.ts`)

Klakson dan deru motor (dari sisi datangnya), listrik byar-pet, jeglek padam dan nyala,
air naik, dan mercon melempem. Semua lewat event, tanpa perubahan di `AudioDirector`.

## Masalah yang ditemui

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Test motor: pemain berstatus "pocong", bukan "burned" | Test menjalankan tick terlalu lama, pemain gosong sempat bangkit | Status diperiksa tepat satu tick setelah kepala rombongan masuk petaknya |
| TypeScript menolak `soundCues.ts` dan `roundSettings.ts` setelah event dan aturan baru ditambah | `switch` atas `GameEvent` tanpa `default`, dan `RoundRules` wajib lengkap | Kasus suara dan isian `arenaHazards` ditambahkan. Ini memang tujuannya: tidak ada event baru yang diam-diam tidak bersuara |

## Cara mencoba

1. `http://localhost:5173/?seed=18&map=gang`: bahaya pertama datang di detik 15. Berdiri
   di lorong yang bergaris merah, atau taruh mercon di sana.
2. `?seed=18&map=lapangan`: ingat posisi mercon sebelum gelap.
3. `?seed=18&map=kali`: taruh mercon di baris bawah saat air naik, lalu lihat melempem.
4. `?hazards=0` mematikan bahaya untuk perbandingan.
5. Eksperimen: ubah `HAZARD_PERIOD_TICKS` jadi `8 * TICKS_PER_SECOND`. Bahaya datang
   bertubi-tubi; lihat apakah bot masih bertahan. Kembalikan setelah mencoba.

Urutan membaca kode: `hazards.ts`, `hazards.test.ts`, `match.ts` (langkah 0 sampai 2,
`moveWithTide`), `bot/Bot.ts` (`dangerOf`, `inTideZone`), `render/hazards/hazardTimeline.ts`,
`HazardView.ts`, `GameView.ts` (`setDarkness`), `ui/Banner.ts`, `main.ts`
(`showHazardWarnings`).
