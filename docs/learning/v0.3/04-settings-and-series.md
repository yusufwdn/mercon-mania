# v0.3 langkah 4: Atur ronde, Cara main, dan skor antar ronde

Hasil akhir: layar judul punya tombol Atur ronde (S) dan Cara main (H). Pengaturan
disimpan di browser. Satu "Main" sekarang adalah rangkaian 1, 3, atau 5 ronde dengan
papan skor, ronde penentuan kalau seri, dan layar juara.

## Alur

```
loadSettings()  (localStorage, isian rusak -> bawaan)
   |
applyUrlOverrides(settings, location.search)   ?players= ?humans= ?bots= ?time= ?rounds=
   |
settings --matchConfigFor--> createMatch()     setiap ronde, termasuk ronde bot di menu

Main --> series = createSeries(totalRounds, playerCount)
           |
   ronde --event roundEnded--> series = recordRound(series, result)
           |
   layar hasil: seriesChampion(series)?
           null  -> "Spasi: ronde 2 dari 3" / "ronde penentuan"
           juara -> "P1 juara!", Spasi -> rangkaian baru
```

## Langkah membangun dari nol

### 1. Aturan skor di game (`packages/game/src/series.ts`)

Aturannya murni dan tidak tahu soal tampilan, supaya mode online nanti memakai aturan
yang sama:

- `roundWinner(result)`: pemenang ronde, atau null kalau seri. Waktu habis dengan satu
  yang hidup = menang.
- `winsNeeded(total)`: lebih dari setengah. 3 ronde -> 2.
- `seriesChampion(series)`: yang mencapai `winsNeeded`, atau satu-satunya pemimpin
  setelah semua ronde dimainkan. Kalau pemimpinnya lebih dari satu, null (ronde
  penentuan).

Contoh 3 ronde: P1 menang, P2 menang, seri -> 1-1 setelah 3 ronde -> ronde penentuan.
P1 menang, seri, seri -> P1 juara walau baru 1 poin.

### 2. Frekuensi power-up

`MatchConfig.powerUpDropChance` diteruskan ke `rollHiddenPowerUps`. Pengaturan web:
sedikit 0,15, normal 0,3, banyak 0,45.

### 3. Pengaturan di web (`apps/web/src/settings/`)

- `roundSettings.ts`: tipe `RoundSettings`, pilihan untuk layar, `parseSettings`, dan
  `matchConfigFor`. `parseSettings` memeriksa tiap isian sendiri, jadi data tersimpan
  yang sebagian rusak atau berasal dari versi lama tetap terbaca.
- `settingsStorage.ts`: baca dan simpan localStorage, polanya sama dengan
  `character/lookStorage.ts`.
- `urlOverrides.ts`: pengganti `urlOptions.ts` dari v0.1. Nilai dari URL tidak
  disimpan. `docs/learning/v0.1/06-bots.md` masih menyebut nama lama karena menulis
  keadaan v0.1.

### 4. Layar (`ui/SettingsScreen.ts`, `ui/GuideScreen.ts`)

Keduanya memakai pola yang sama dengan layar lain: kelas hanya mencatat permintaan
(`takeBackRequest`), `main.ts` yang mengganti layar di awal frame. Kalau layar diganti
langsung dari listener keyboard, tombol yang dipakai memilih menu bisa ikut terbaca
sebagai input di tick pertama ronde.

Layar Cara main mengambil isinya dari sumber yang sama dengan permainan: warna
power-up dari `effects.ts`, tingkat mercon dari `bombTiers.ts`, batas statistik dari
game. Nama power-up ada di `Record<PowerUpKind, ...>`, jadi menambah power-up baru
tanpa mengisi panduannya membuat typecheck gagal.

### 5. Alur seri (`main.ts`, `ResultOverlay.ts`, `Hud.ts`)

- `startNextRound()` membuat rangkaian baru kalau belum ada atau sudah punya juara,
  lalu memulai ronde. Dipakai tombol Main, Spasi di layar hasil, dan R.
- Skor dicatat di `trackRoundEnd` saat event `roundEnded`, yang hanya muncul sekali per
  ronde. R sebelum ronde selesai tidak mencatat apa-apa, jadi nama ronde tetap sama.
- HUD dibangun ulang tiap ronde (`startRound`), karena jumlah pemain keyboard bisa
  berubah lewat Atur ronde.

## Masalah yang ditemui

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Teks tingkat mercon di Cara main tidak rata | Ikon mercon dahsyat lebih lebar | Ikon dibungkus kotak selebar tetap (`.guide-icon`) |

## Cara mencoba

1. Buka `http://localhost:5173/`, tekan S. Ubah jumlah pemain dan jumlah ronde, lalu
   Esc. Ringkasan di layar judul ikut berubah. Refresh: pengaturan masih ada.
2. Tekan H untuk Cara main. Matikan Pocong di Atur ronde, buka lagi: tandanya jadi OFF.
3. Alur skor cepat: `?time=20&rounds=3&players=2`, lalu Enter. Biarkan waktu habis
   (seri), lanjut, lalu sengaja gosong supaya bot menang.
4. Eksperimen: di console browser jalankan
   `localStorage.setItem("mercon-mania:settings", '{"playerCount":99,"totalRounds":5}')`
   lalu refresh. Jumlah pemain kembali 8 (tidak valid), jumlah ronde tetap 5.

Urutan membaca kode: `series.ts`, `series.test.ts`, `settings/roundSettings.ts`,
`settings/roundSettings.test.ts`, `settings/urlOverrides.ts`, `ui/SettingsScreen.ts`,
`ui/GuideScreen.ts`, `main.ts` (`handleScreenRequests`, `startNextRound`,
`trackRoundEnd`), `ui/ResultOverlay.ts`.
