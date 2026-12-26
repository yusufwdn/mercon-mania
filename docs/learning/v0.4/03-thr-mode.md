# v0.4 langkah 3: mode THR

Hasil akhir:

- Mode THR bisa dipilih di Atur ronde (atau `?mode=thr`). Kardus yang hancur
  mengeluarkan amplop THR. Pemain yang gosong menumpahkan separuh amplopnya, lalu muncul
  kembali di titik awalnya 3 detik kemudian, kebal api 2 detik sambil berkedip.
- Ronde THR selalu berjalan sampai waktu habis. Pemegang amplop terbanyak menang ronde;
  kalau terbanyaknya sama, seri. Skor antar ronde memakai aturan yang sama dengan
  Bertahan Hidup.
- HUD menampilkan pemegang amplop terbanyak, jumlah amplop pemain keyboard, dan hitung
  mundur muncul kembali. Layar hasil menampilkan perolehan semua pemain.
- Pocong tidak dipakai di THR. Lemparan penonton dan bahaya arena tetap jalan.

## Alur

```
createMatch({ mode: "thr" })
  rules.pocong dipaksa false
  hiddenEnvelopes = rollHiddenEnvelopes(peta, hiddenPowerUps, Rng(seed ^ SALT))
                    kardus tanpa power-up, peluang 50%, isi 1 amplop

tick()
  langkah 0  advanceRespawnTimer     gosong: riseTicks 180 -> 0 -> alive di spawn sendiri,
                                     invulnerableTicks = 120
                                     hidup: invulnerableTicks berkurang
  langkah 2  revealEnvelopes         kardus hancur (ledakan atau motor) -> amplop di lantai
  langkah 4  burnAndSpill            kena api dan tidak kebal -> gosong,
                                     ceil(amplop / 2) tumpah ke spillTiles
  langkah 5  collectEnvelopes        pemain hidup di petak tumpukan -> ambil semuanya
  langkah 6  checkRoundEnd           THR: hanya waktu habis -> envelopeResult
```

Contoh tumpah: pegang 5 amplop -> tumpah 3, sisa 2. `spillTiles` mencari petak lantai
dalam 2 langkah dari pemain (pencarian melebar, tidak menembus tembok atau kardus), urut
dari yang terdekat. Amplop ke-i jatuh di petak ke-(i mod jumlah petak). Di lorong buntu
dengan 3 petak lantai, 7 amplop jadi tumpukan 3, 2, 2.

## Langkah membangun dari nol

### 1. State (`state.ts`)

- `GameMode = "survival" | "thr"`, disimpan di `GameState.mode`. Mode bukan bagian dari
  `RoundRules`, karena mengubah syarat menang, bukan sekadar menyalakan twist.
- `PlayerState.envelopes` dan `invulnerableTicks`. Keduanya 0 di Bertahan Hidup.
- `EnvelopeState { tileX, tileY, amount }` untuk `envelopes` (di lantai) dan
  `hiddenEnvelopes` (di kardus). Sama seperti power-up, isi kardus tidak boleh digambar.
- Hasil baru `{ reason: "mostEnvelopes", leaderIds, envelopes }`.
- Event `playerRespawned`, `envelopeSpawned`, `envelopesSpilled`, `envelopeCollected`.

Gosong di THR memakai status `"burned"` dan `riseTicks` yang sudah ada (ADR-0011). Yang
berbeda hanya apa yang terjadi saat hitung mundurnya habis: bangkit jadi pocong atau
muncul kembali. Alasannya di ADR-0014.

### 2. Aturan (`thr.ts`)

Semua aturan THR ada di satu file, dipanggil `match.ts` sesuai mode. Fungsi-fungsinya
murni dan kecil, jadi bisa dites satu per satu.

Keputusan kecil yang diambil:

- Ledakan tidak menghancurkan amplop (beda dengan power-up), supaya total amplop di
  arena tidak berkurang dan rebutan tetap ramai sampai akhir.
- Power-up tetap dipegang setelah muncul kembali. Hukumannya amplop yang tumpah.
- Pemain yang sedang gosong saat waktu habis tetap dihitung amplopnya.

### 3. Akhir ronde dan skor (`match.ts`, `series.ts`)

`checkRoundEnd` menerima mode. Di THR "tinggal satu yang hidup" tidak berlaku, karena
semua pemain akan muncul kembali. `roundWinner` memberi poin hanya kalau pemimpinnya
satu orang.

### 4. Bot (`bot/Bot.ts`)

- `findPickup` menggabungkan power-up dan amplop. Amplop boleh dikejar 4 langkah lebih
  jauh, dan jaraknya dinilai 4 langkah lebih dekat. Contoh bot normal (8 langkah):
  power-up 5 langkah vs amplop 8 langkah (dinilai 4) -> amplop yang dikejar.
- Saat gosong, bot melupakan jalurnya, karena ia akan muncul di tempat lain.
- Pemain yang masih kebal bukan sasaran serangan.

### 5. Tampilan

- `render/envelopeModel.ts`: tumpukan amplop hijau berpita emas, sampai 4 lembar, di atas
  cincin emas. Tumpukan berisi lebih dari 4 diberi cincin yang lebih terang.
- `GameView.syncEnvelopes`: tumpukan yang isinya berubah dibuat ulang, tumpukan baru
  muncul dengan animasi membesar (`popScale`).
- Muncul kembali: karakter yang sudah dihitamkan saat gosong diganti karakter baru dari
  bajunya (`restoreCharacter`), tanpa interpolasi dari tempat gosong ke titik muncul.
  Selama kebal, karakter berkedip tiap 90 ms.
- Setelah ronde selesai, yang melompat merayakan hanya pemegang amplop terbanyak.
- `Hud`, `ResultOverlay`, `SettingsScreen` (baris Mode, baris Pocong jadi "Tidak dipakai"),
  `GuideScreen`, dan banner awal ronde.
- Suara: ambil amplop (kertas disambar lalu "cring"), amplop tumpah, dan muncul kembali.

## Masalah yang ditemui

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Test "amplop keluar dari kardus" ikut membuat pemainnya gosong | Pemain berdiri dalam jangkauan mercon yang dipakai untuk menghancurkan kardus | Pemain dipindah ke luar jangkauan; pengambilan dites dengan memindahkan pemain ke petak amplop |
| Test peta ASCII melempar Error di mode THR | `mapFromAscii` tidak punya titik muncul, dan titik muncul diperiksa setiap tick | Titik muncul baru diperiksa saat pemain benar-benar harus muncul kembali |
| Amplop di lantai sulit dibedakan dari power-up | Ukurannya kecil dan alasnya cakram, sama seperti power-up | Amplop diperbesar, alasnya diganti cincin emas, dan diberi sedikit cahaya supaya terlihat saat mati lampu |

## Cara mencoba

1. `http://localhost:5173/?mode=thr&map=lapangan&time=60`: ronde THR 1 menit.
2. Ambil beberapa amplop, lalu sengaja kena ledakan. Separuh amplop tumpah di sekitar
   tempat gosong, dan karakter muncul di titik awal sambil berkedip.
3. Lihat HUD tengah ("Terbanyak P3: 7") dan layar hasil saat waktu habis.
4. Eksperimen: ubah `ENVELOPE_CHANCE` di `thr.ts` jadi `1`. Semua kardus tanpa power-up
   berisi amplop, dan skor akhir jadi jauh lebih besar. Kembalikan setelah mencoba.

Urutan membaca kode: `thr.ts`, `thr.test.ts`, `match.ts` (`advanceTimers`, langkah 4
dan 5, `checkRoundEnd`), `series.ts` (`roundWinner`), `bot/Bot.ts` (`findPickup`),
`render/envelopeModel.ts`, `GameView.ts` (`syncEnvelopes`, `restoreCharacter`),
`ui/Hud.ts`, `ui/ResultOverlay.ts`.
