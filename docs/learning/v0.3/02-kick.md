# v0.3 langkah 2: Sandal Jepit dan mercon yang ditendang

Hasil akhir: power-up langka Sandal Jepit. Pemain yang memilikinya bisa menendang
mercon dengan berjalan menabraknya. Mercon meluncur 10 petak per detik sampai mentok,
dan tetap bisa meledak di tengah jalan.

## Alur

```
tick():
  1. gerak         pemain tertahan mercon, berdiri di tengah petak
     applyKicks    syarat tendangan terpenuhi -> mercon pindah 1 petak,
                   slide = arah, slideTicks = 6, event bombKicked
  2. advanceWorld
     slideBombs    slideTicks habis -> maju 1 petak, atau berhenti kalau terhalang
     updateBombs   sumbu, ledakan (mercon yang masuk api ikut meledak)

tampilan: mercon digambar mundur sejauh slideTicks / 6 petak -> terlihat meluncur halus
```

Contoh angka: mercon ditendang di tick 0 dari petak 3 ke petak 4. Tick 6 -> petak 5,
tick 12 -> petak 6, tick 18 -> petak 7 terhalang tembok, berhenti di 6.

## Langkah membangun dari nol

### 1. Data (`state.ts`)

- `PlayerState.canKick: boolean`.
- `BombState.slide: Direction | null` dan `slideTicks: number`.
- `PowerUpKind` ditambah `"kick"`. Alasan mercon tetap disimpan per petak ada di
  `docs/decisions/ADR-0012-tile-stepped-bomb-slides.md`.

### 2. Tendangan (`kick.ts`, `applyKicks`)

Empat syarat, diperiksa per pemain:

1. Hidup dan `canKick`.
2. Menekan arah dan berdiri tepat di tengah petak. Pemain yang tertahan mercon pasti
   berhenti di tengah petak, jadi ini tanda "sedang menabrak".
3. Petak berikutnya berisi mercon yang diam.
4. Petak sesudah mercon kosong (`isSlideBlocked` false).

Mercon langsung pindah satu petak, supaya di tick berikutnya pemain tidak lagi
dianggap menabraknya.

### 3. Luncuran (`slideBombs`)

Mercon diproses urut daftar. Setiap mercon melihat posisi mercon yang sudah dipindah
lebih dulu di tick yang sama, jadi dua mercon tidak pernah berakhir di petak yang sama.
Halangan: bukan lantai, mercon lain, pemain hidup atau pocong, power-up. Pemain gosong
tidak menghalangi.

### 4. Bot (`predictBlastTile`)

Bot belum menendang (keputusan 7A), tapi harus tahu ke mana mercon meluncur.
`predictBlastTile` menjalankan langkah luncuran ke depan selama sumbunya masih ada.
Test `kick.test.ts` memastikan perkiraan sama dengan petak ledakan sebenarnya.

### 5. Power-up berbobot (`powerups.ts`)

Sandal Jepit dibuat langka dengan bobot: tiga power-up lama masing-masing 3, Sandal
Jepit 1. `pickWeightedKind` mengambil angka 0-9: 0-2 Bubuk Mesiu, 3-5 Mercon Renteng,
6-8 Sepatu Lebaran, 9 Sandal Jepit.

### 6. Tampilan dan suara

Model Sandal Jepit: sol miring dengan tali V di atas alas hijau. HUD menambah
"Tendang" di statistik pemain. Suara baru `bombKicked`.

## Masalah yang ditemui

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Test daya tahan bot susah gagal lagi di seed 3 | Bukan tendangan (hanya 1 tendangan di 6 seed). Undian power-up berubah karena bobot baru, jadi isi kardus seed 3 kebetulan buruk. Yang hidup per seed 1-6: 7, 6, 3, 6, 5, 4 | Test memakai rata-rata 4 seed, bukan satu seed |

## Cara mencoba

1. Main sampai dapat Sandal Jepit (alas hijau). HUD menampilkan "Tendang".
2. Taruh mercon, mundur satu petak, lalu jalan ke arah mercon. Mercon meluncur sampai
   mentok.
3. Tendang mercon ke arah lawan yang berdiri di lorong. Mercon berhenti tepat di depan
   lawan, lalu meledak.
4. Eksperimen: ubah `SLIDE_TICKS_PER_TILE` jadi 2 lalu jalankan
   `pnpm --filter @mercon-mania/game test kick`. Dua test gagal karena mercon sudah
   meluncur lebih jauh sebelum sumbunya habis (keduanya memeriksa petak tertentu). Test
   mercon yang berhenti di tembok atau di depan pemain tetap lolos, karena tempat
   mentoknya tidak bergantung pada kecepatan. Kembalikan ke 6 setelah mencoba.

Urutan membaca kode: `kick.ts`, `kick.test.ts`, `match.ts` (urutan tick),
`powerups.ts` (`pickWeightedKind`), `GameView.ts` (`placeBomb`).
