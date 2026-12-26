# v0.3 langkah 1: pocong dan cabe rawit

Hasil akhir: pemain yang gosong bangkit 2 detik kemudian sebagai pocong tembus pandang
yang melompat-lompat. Pocong tidak bisa mati lagi dan tidak bisa mengambil power-up,
tapi bisa menaruh cabe rawit (ledakan 1 petak, jeda 8 detik). Bot yang jadi pocong
mengejar pemain hidup. Twist ini bisa dimatikan (`rules.pocong`).

## Alur

```
kena api                  2 detik (120 tick)              pocong
status "alive" --burnPlayer--> "burned" --advancePocongTimers--> "pocong"
                          riseTicks 120 -> 0              speed 3 petak/detik
                                                          cabeCooldownTicks 0

pocong tekan Spasi -> tryPlaceBomb -> kind "cabeRawit", range 1
                                   -> cabeCooldownTicks = 480 (8 detik)
```

Posisinya di dalam `tick()` (`packages/game/src/match.ts`):

```
0. advancePocongTimers  (gosong -> pocong, jeda cabe berkurang)  event pocongRose
1. gerak                (canAct: hidup dan pocong)
2. dunia                (mercon, ledakan, power-up)
3. taruh mercon         (pocong: cabe rawit)
4. gosong               (hanya isAlive yang bisa gosong)
5. ambil power-up       (hanya isAlive)
6. akhir ronde          (hanya isAlive yang dihitung)
```

## Langkah membangun dari nol

### 1. Status pemain (`state.ts`, `pocong.ts`)

`alive: boolean` diganti `status: "alive" | "burned" | "pocong"`. Alasannya di
`docs/decisions/ADR-0011-player-status-instead-of-alive-flag.md`. Semua pertanyaan
"boleh X?" dibungkus fungsi di `pocong.ts`:

- `isAlive`: masih bertanding (akhir ronde, kena api, target bot).
- `canAct`: boleh bergerak dan menaruh mercon.

`PlayerState` mendapat `riseTicks` dan `cabeCooldownTicks`. `GameState` mendapat
`rules: RoundRules`, diisi dari `MatchConfig.rules` atau `DEFAULT_RULES`.

### 2. Hitung mundur (`advancePocongTimers`)

Dipanggil paling awal di tick. Contoh angka: gosong di tick 100 -> `riseTicks` 120 ->
bangkit di tick 220 dengan kecepatan 3 x 1200 / 60 = 60 unit per tick. Statistik lain
(jangkauan, kapasitas) tidak dipakai pocong, tapi tidak dihapus.

### 3. Cabe rawit (`bombs.ts`)

`BombState` mendapat `kind: "mercon" | "cabeRawit"`. `tryPlaceBomb` memilih jenisnya
dari status: pocong menaruh cabe rawit kalau jedanya 0 (tidak memakai kapasitas mercon),
pemain hidup menaruh mercon biasa. Cabe rawit meledak dengan aturan yang sama persis,
jadi kardus hancur, pemain hidup gosong, dan ledakan berantai tetap berlaku tanpa kode
tambahan. Event `bombPlaced` membawa `kind` supaya suara dan model bisa beda.

### 4. Bot pocong (`bot/Bot.ts`)

`decide()` untuk pocong memanggil `decideAsPocong`:

1. Kalau cabe rawit bisa ditaruh dan ada pemain hidup di jangkauannya
   (`enemiesInBlast`), taruh (dengan peluang serangan sesuai level).
2. Selain itu cari jalan (maksimal 40 langkah, menghindari petak mercon) ke petak
   terdekat dengan pemain hidup, lalu ikuti.

Pocong tidak perlu kabur karena tidak bisa mati.

### 5. Tampilan (`render/character/buildPocong.ts`, `GameView.ts`)

- Kain kafan dari kapsul, wajah warna kulit pemain, ikatan di kepala dan kaki.
- Tembus pandang: `opacity` 0,5 untuk kain dan 0,75 untuk wajah, `depthWrite: false`
  supaya bagian belakang tetap terlihat, dan `renderOrder` supaya kain digambar sebelum
  wajah dan ikatan. Pocong tidak menjatuhkan bayangan.
- Melompat 0,28 saat bergerak, bergoyang saat diam, dan muncul dari tanah selama
  0,4 detik setelah event `pocongRose`.
- Cabe rawit: kapsul merah rebah dengan tangkai hijau (`buildCabeRawit` di
  `effects.ts`), sumbu dan percikannya dipakai ulang dari mercon.
- Suara baru: `cabePlaced`, `pocongRose`.

## Masalah yang ditemui

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Test bentuk event `bombPlaced` gagal | Event sekarang membawa `kind` | Test diperbarui |
| Test daya tahan bot susah gagal (3 yang hidup, minimal 4) | Pocong ikut membunuh, jadi jumlah yang selamat tidak lagi mengukur kemampuan bot menghindar | Test daya tahan dijalankan dengan twist mati |
| Pocong terlihat terlalu tebal | Material tidak transparan | Opacity diturunkan, `depthWrite: false`, urutan render diatur |

## Cara mencoba

1. Buka `http://localhost:5173/?seed=77`. Taruh mercon di bawah P1 dan diam.
2. P1 gosong, 2 detik kemudian bangkit sebagai pocong (HUD: "P1 pocong").
3. Tekan Spasi: cabe rawit muncul dan meledak 1 petak. Tekan lagi: tidak ada yang terjadi
   sampai 8 detik lewat.
4. Eksperimen: matikan Pocong di Atur ronde. P1 tetap gosong sampai ronde selesai.

Urutan membaca kode: `pocong.ts`, `pocong.test.ts`, `bombs.ts` (`tryPlaceBomb`),
`match.ts` (`tick`), `bot/Bot.ts` (`decideAsPocong`), `buildPocong.ts`,
`GameView.ts` (`placePocong`).
