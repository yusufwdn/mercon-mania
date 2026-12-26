# v0.3 langkah 3: Lemparan Penonton dan tingkat mercon

Hasil akhir:

- Di 60 detik terakhir, penonton terdekat melompat dan melempar mercon ke petak acak.
  Petak tujuan ditandai cincin merah berkedip selama mercon terbang 1 detik. Setelah
  mendarat, mercon meledak 1,5 detik kemudian. Lemparan makin rapat, dari tiap 3 detik
  ke tiap 0,5 detik.
- Mercon berubah bentuk sesuai jangkauannya: biasa (merah, 2 pita), kuat (oranye,
  3 pita), dahsyat (ungu, 4 pita menyala).

Lemparan Penonton menggantikan rencana Barisan Bedug (dinding muncul dari pinggir).
Alasannya di GDD Bagian 7.

## Alur lemparan

```
tick() langkah 3, setelah mercon pemain ditaruh:

updateThrows(state, bombs, tick)                       throws.ts
  1. lemparan yang landTick-nya tiba -> mercon (ownerId -1, sumbu 90, jangkauan 2)
     petaknya sudah berisi mercon -> lemparan batal
  2. tick >= jadwal berikutnya?
       pickTarget: petak lantai tanpa mercon dan bukan tujuan lemparan lain,
                   Rng(throwSeed ^ nomor lemparan)
       -> incomingThrows += { id, tileX, tileY, landTick = tick + 60 }
       -> event throwIncoming
       -> jadwal berikutnya = tick + throwInterval(sisa tick)

tampilan setiap frame (GameView.syncThrows):
  lemparan baru  -> crowd.throwFrom(petak): penonton terdekat melompat, titik awal = tangannya
  setiap lemparan -> p = (sekarang - waktu lempar) / 60
                     posisi = garis lurus tangan -> petak, tinggi + sin(pi x p) x 2,5
                     cincin merah di petak tujuan
```

Contoh jeda (`throwInterval`): sisa 60 detik -> 180 tick (3 detik); sisa 30 detik ->
(180 + 30) / 2 = 105 tick; sisa 0 -> 30 tick (0,5 detik). Totalnya 43 lemparan dalam
satu menit.

## Langkah membangun dari nol

### 1. State (`state.ts`)

- `RoundRules.spectatorThrows`.
- `GameState.incomingThrows`, `nextThrowTick` (null = belum mulai), `throwCount`,
  `throwSeed`.
- Event `throwIncoming`. Mendarat memakai event `bombPlaced` yang sudah ada, jadi suara
  dan model mercon tidak perlu kasus baru.

### 2. Undian petak yang deterministik

Setiap lemparan membuat `Rng` sendiri dari `throwSeed` dan nomor lemparan. Jadi state
tidak perlu menyimpan isi `Rng`, dan urutan petak tidak bergeser kalau kejadian lain di
ronde berubah. Seed yang sama selalu memberi lemparan yang sama, syarat penting untuk
online nanti.

### 3. Bot (`Bot.dangerOf`)

Lemparan yang masih terbang diperlakukan sebagai mercon khayalan di petak tujuannya,
dengan sumbu = sisa waktu terbang + 90 tick. Bot langsung menyingkir begitu petak
ditandai.

### 4. Tingkat mercon (`render/bombTiers.ts`)

`bombTier(range)`: 2 atau kurang biasa, 3-4 kuat, 5 ke atas dahsyat. Satu Bubuk Mesiu
sudah menaikkan mercon ke "kuat", jadi beda pertama langsung terlihat. Gaya tiap tingkat
(warna, jumlah pita, skala, pita menyala) ada di `BOMB_TIER_STYLES`, dipakai
`buildBomb(range)` dan juga layar Cara main. Material dibuat sekali per tingkat.

Tingkat dihitung di tampilan, bukan di game, karena hanya urusan bentuk. Jangkauan
sebenarnya tetap `bomb.range`.

## Masalah yang ditemui

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Test "hanya mengincar petak lantai" hanya melihat 2 lemparan | Lemparan membunuh pemain, ronde selesai lebih awal | Test dijalankan tanpa pemain, jadi seluruh menit terakhir teramati |
| Test lama dengan batas waktu pendek bisa kejatuhan mercon | Batas waktu di bawah 60 detik berarti lemparan mulai di tick 0 | `makeState` mematikan lemparan secara bawaan; test lemparan menyalakannya sendiri |

## Cara mencoba

1. Buka `http://localhost:5173/?time=65&seed=77`. Setelah 5 detik lemparan mulai.
2. Perhatikan cincin merah, mercon terbang dari penonton terdekat, dan suara siulan.
3. Bot dengan Bubuk Mesiu menaruh mercon oranye. Bandingkan dengan mercon merah P1.
4. Eksperimen: ubah `THROW_INTERVAL_END_TICKS` jadi `0.2 * TICKS_PER_SECOND`, lalu buka
   `?time=20`. Arena jadi hujan mercon. Kembalikan setelah mencoba.

Urutan membaca kode: `throws.ts`, `throws.test.ts`, `match.ts` (langkah 3),
`bot/Bot.ts` (`dangerOf`), `render/bombTiers.ts`, `effects.ts` (`buildBomb`,
`buildThrowMarker`), `GameView.ts` (`syncThrows`), `SpectatorCrowd.ts` (`throwFrom`).
