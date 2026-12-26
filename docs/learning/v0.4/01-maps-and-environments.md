# v0.4 langkah 1: peta Lapangan dan Pinggir Kali

Hasil akhir:

- Tiga peta 21 x 15: Gang Kampung (pola tiang klasik), Lapangan (terbuka, bedug besar di
  tengah), dan Pinggir Kali (pagar bambu, tepian kali tanpa tiang di tiga baris bawah).
- Layar Atur ronde punya baris Peta: satu peta tertentu, atau "Acak tiap ronde".
- Setiap peta punya lingkungan sendiri di luar tembok: kampung dan rumah untuk Gang
  Kampung, rumput, masjid, tenda, dan gerobak untuk Lapangan, kali lebar dengan perahu
  untuk Pinggir Kali. Susunan properti pinggir diundi dari seed ronde.
- Suasana malam ditambah dengung keramaian dan obrolan samar yang pelan.

## Alur

```
MapConfig (map.ts)
  layout: cetakan ASCII atau null
     |
generateMap(config, seed)
  1. tembok: layout (atau pola tiang kalau null)
  2. titik muncul + petak aman di sekitarnya
  3. kardus acak di petak "." (bukan "_", bukan petak aman)
     |
GameMap { id, tiles, spawns }
     |
     +--> buildMap3d(map)            tembok, kardus, lantai
     |      placeInteriorProps       deretan 3 dinding di Lapangan -> bedug,
     |                               deretan 2 di Pinggir Kali -> pagar bambu
     |
     +--> GameView.addSurroundings
            gangKampung -> buildSurroundings (rumah)
            lainnya     -> buildThemedSurroundings
                             planEdgeProps(tema, gang, seed)   murni, dites
                             buildEdgeProps(rencana)           Three.js
                             masjid (Lapangan) / kali + perahu (Pinggir Kali)
```

## Langkah membangun dari nol

### 1. Cetakan peta (`map.ts`)

`MapConfig.layout` berisi satu string per baris. `#` dinding keras, `.` lantai yang
boleh diisi kardus, `_` lantai yang tidak pernah diisi kardus (sekeliling bedug, supaya
bedug selalu terlihat). `null` berarti pola tiang lama, jadi Gang Kampung tidak berubah.

`validateLayout` menolak cetakan yang salah ukuran, memakai karakter asing, tepinya
bukan tembok, atau menutup titik muncul. Kesalahan cetakan langsung jadi Error saat
peta dibuat, bukan peta aneh yang baru ketahuan saat main.

Kardus tetap diundi dari seed. Jadi setiap ronde di peta yang sama punya tembok yang
sama tapi isi kardus berbeda.

### 2. Properti di dalam arena (`render/buildMap3d.ts`, `render/mapProps.ts`)

Bedug dan pagar bambu hanya tampilan. Di logic game mereka tetap dinding keras biasa.
`placeInteriorProps` mencari deretan dinding dengan panjang tertentu per baris, lalu
menggambar properti di atasnya dan menandai petaknya supaya tidak digambar tiang lagi.

### 3. Pilihan peta (`settings/roundSettings.ts`)

`mapForRound("acak", seed)` memilih `MAP_CONFIGS[seed % 3]`. Peta ikut seed, jadi
membuka `?seed=` yang sama memberi peta yang sama.

### 4. Lingkungan per peta (`render/surroundings/`)

`edgePlan.ts` murni angka: slot berbaris sejajar sisi barat, timur, dan utara gang,
tiga lapis menjauhi gang (jarak 0,9, 2,4, dan 3,9). Tiap slot diundi jenisnya dengan
bobot per tema, tidak boleh sama dengan slot sebelumnya, dan jenis kecil (bangku, motor,
batu) hanya di lapis terdepan. Test memastikan properti tidak masuk gang penonton,
tidak saling tumpuk, dan bervariasi.

`edgeProps.ts` menggambar setiap jenis dari bentuk dasar, termasuk animasi kecil
(umbul-umbul berkibar, daun pisang bergoyang). `buildThemedSurroundings.ts` merangkai
tanah, jalan tanah, tali lampu, properti pinggir, dan properti besar khas tema.

### 5. Dengung keramaian (`audio/sounds.ts`, `audio/AmbientScheduler.ts`)

`crowdMurmur`: noise berpita sekitar 480 Hz selama 6 detik, naik pelan 3 detik. Dua
lapis dibunyikan bergantian tiap 2,5 sampai 3,5 detik, jadi menyambung tanpa terdengar
berulang. `crowdChatter`: 6 sampai 10 potongan noise berpita sempit, mirip suku kata
obrolan dari jauh. Volumenya sengaja kecil supaya jadi latar.

## Masalah yang ditemui

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Test "properti tidak saling tumpuk" gagal di pojok (jarak 0,58, batas 0,6) | Slot sisi utara bertemu slot sisi barat dan timur di pojok | Slot utara mulai `CORNER_GAP` (0,8) dari pojok |
| Lingkungan pertama terlalu seragam (satu jenis pohon berderet) | Undian tanpa aturan jenis berurutan | Jenis tidak boleh sama dengan slot sebelumnya, bobot per tema |
| Penonton sisi selatan berdiri di atas kali | Rencana penonton dibuat sebelum tema dipilih | Di Pinggir Kali penonton sisi selatan dibuang |

## Cara mencoba

1. Buka `http://localhost:5173/?map=lapangan`, lalu `?map=kali` dan `?map=gang`.
2. Ganti seed (`&seed=1`, `&seed=2`): tembok sama, kardus dan properti pinggir berubah.
3. Dengarkan suasana dengan headphone. Dengung keramaian ada di bawah jangkrik.
4. Eksperimen: ubah satu baris cetakan `LAPANGAN_CONFIG` menjadi panjang 20. Game gagal
   dibuka dengan Error dari `validateLayout`. Kembalikan setelah mencoba.

Urutan membaca kode: `map.ts` (`MapConfig`, `generateMap`, `validateLayout`),
`map.test.ts`, `render/buildMap3d.ts` (`placeInteriorProps`), `render/mapProps.ts`,
`render/surroundings/edgePlan.ts`, `edgePlan.test.ts`, `edgeProps.ts`,
`buildThemedSurroundings.ts`, `GameView.ts` (`addSurroundings`).
