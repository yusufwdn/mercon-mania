# v0.2 langkah 4b: kampung dan penonton di luar arena

Hasil akhir: di luar tembok pinggir ada gang, deretan rumah beratap genteng dengan jendela
menyala, tali lampu hias yang berkedip, dan penonton yang tersebar acak. Penonton punya
aktivitas sendiri (menonton, menabuh bedug, kembang api lidi, obor, mondar-mandir) dan
bereaksi ke kejadian di arena. Semuanya murni tampilan: `packages/game` tidak tahu
penonton ada, jadi penonton tidak menghalangi, tidak bisa kena ledakan, dan tidak
memengaruhi bot.

## Kenapa bukan panorama

Rencana awal di `docs/design/assets.md` adalah lukisan panorama tegak di sekeliling
arena. Kamera melihat ke bawah 65 derajat (ADR-0006), dan sinar paling atas layar masih
turun 47,5 derajat, jadi kamera tidak pernah melihat cakrawala. Panorama hanya akan
tampil sebagai pita tipis. Dari sudut setinggi itu yang terlihat di sekitar gang memang
atap rumah, jadi kampungnya dibangun 3D (keputusan 5A). Lukisan panorama dipindah ke
latar layar judul.

## Alur

```
GameView.showMatch(state, appearances, roundSeed)
   |
   v
planSurroundings(width, height, seed)     surroundingsPlan.ts, murni angka, dites
   -> houses[], spectators[], strands[]
   |
   +--> buildSurroundings(plan)           rumah, lantai gang, lampu hias (Three.js)
   +--> new SpectatorCrowd(spectators)    karakter + barang per aktivitas
   |
   v  keduanya masuk Group peta (koordinat petak), dilepas bersama ronde

setiap frame:  applyEvents -> crowd.react(events)      ledakan, gosong, ronde selesai
               draw        -> surroundings.animate()   lampu berkedip
                              crowd.animate()          napas, jalan, bedug, percikan
```

Tata letak dari atas (satuan = petak, tembok pinggir di petak 0 dan width - 1):

```
            rumah (2 baris)
   +-----------------------------+
   |  gang penonton (1,4 petak)  |
   |   +---------------------+   |
   | r |        arena        | r |
   | u |                     | u |
   | m +---------------------+ m |
   | a  gang penonton          a |
   +-----------------------------+
            rumah (1 baris)
```

## Langkah membangun dari nol

### 1. Rencana sebagai data (`surroundingsPlan.ts`)

Semua keputusan acak dibuat di satu fungsi murni yang mengembalikan angka: posisi rumah,
posisi penonton, aktivitas, jarak mondar-mandir. Three.js tidak dipakai di sini, jadi
aturannya bisa dites tanpa browser:

- rumah tidak menimpa gang dan tidak saling tumpuk (dicek untuk 50 seed);
- penonton selalu di gang, tidak pernah di dalam arena;
- jarak penonton ke tetangga terdekat minimal 0,9, dan penonton yang mondar-mandir punya
  ruang jalan `paceRange * 2 + 0,8` tanpa menabrak;
- paling banyak satu penabuh bedug, dan tidak di gang selatan (tertutup tembok dari sudut
  kamera).

Acaknya memakai `Rng` dari `packages/game` dengan seed ronde, jadi `?seed=` yang sama
memberi kampung dan penonton yang sama. Ini memudahkan membandingkan tampilan sebelum
dan sesudah perubahan.

Contoh jumlah per sisi (`SPECTATORS_PER_SIDE`): utara 8, barat 5, timur 5, selatan 2.
Gang selatan hampir tidak terlihat, jadi diisi sedikit.

### 2. Rumah dan lampu (`buildSurroundings.ts`)

- Rumah: kotak badan, atap pelana dari segitiga yang diperpanjang (`ExtrudeGeometry`),
  dua jendela `MeshBasicMaterial` (tidak terpengaruh cahaya, jadi terlihat menyala), dan
  pintu. Dibangun menghadap +z lalu diputar dengan `SIDE_ROTATION` supaya depannya
  menghadap gang.
- Material dibuat satu per warna dan dipakai bersama semua rumah (6 warna tembok, 4 warna
  atap), bukan satu per rumah.
- Lampu hias: kabel `Line` berbentuk parabola dan bohlam warna-warni. Kedipnya cukup
  dengan mengubah 5 material (satu per warna) setiap frame, bukan ratusan bohlam.
- Rumah dan lampu tidak menjatuhkan bayangan, supaya pass bayangan tetap ringan.

### 3. Penonton (`SpectatorCrowd.ts`)

Setiap penonton terdiri dari dua lapis Group:

- `anchor`: titik berdiri dan arah hadap. Penonton yang mondar-mandir menggeser ini.
- `body`: karakter dari `buildCharacter(randomLook(...))`. Animasi napas, membal, dan
  lompat mengubah posisi y-nya.

Barang dipasang sesuai aktivitas, dan masing-masing mengembalikan fungsi animasinya:

| Aktivitas | Barang | Animasi |
|---|---|---|
| `bedug` | Bedug di samping kanan, pemukul di tangan | Pukul mengikuti pola `BEDUG_PATTERN`, badan ikut condong |
| `sparkler` | Kembang api lidi | Percikan diacak ulang tiap frame di sekitar ujung lidi |
| `torch` | Obor bambu | Api membesar-mengecil dan bergoyang |
| `pace` | Tidak ada | Gelombang segitiga bolak-balik sepanjang gang |
| `watch` | Tidak ada | Napas pelan |

Reaksi ke event (`react()`): ledakan dalam 3,5 petak -> lompat sekali; pemain gosong ->
semua lompat dua kali; ronde selesai -> tiga kali. Reaksi kecil tidak memotong reaksi
yang lebih besar yang sedang berjalan.

Event dari logic tidak membawa waktu, jadi GameView menyimpan waktu frame terakhir
(`lastFrameMs`) dan memakainya sebagai waktu mulai reaksi.

## Masalah yang ditemui

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Test ruang mondar-mandir gagal: butuh 1,8, ruang 1,43 | Titik calon penonton gang utara dan gang barat sama-sama masuk kotak pojok, dan ruang gerak hanya dihitung terhadap penonton satu sisi | Titik calon hanya sepanjang sisi arena (tidak masuk pojok), ruang gerak dihitung terhadap semua penonton |
| Bedug di gang utara hampir tidak terlihat | Tembok pinggir menutupi badan penonton gang utara dari sudut kamera | Penabuh dipilih acak dari semua sisi kecuali selatan |

## Cara mencoba

1. Buka `http://localhost:5173/?seed=2026`. Gang dan rumah terlihat di sekeliling arena.
2. Ganti seed (`?seed=77`): susunan rumah, penonton, dan posisi penabuh bedug berubah.
   Seed yang sama selalu memberi susunan yang sama.
3. Taruh mercon di dekat tembok pinggir. Penonton di dekatnya melompat saat mercon
   meledak. Saat ada pemain gosong, semua penonton melompat.
4. Eksperimen: ubah `SPECTATORS_PER_SIDE.north` jadi 30 lalu jalankan `pnpm test`.
   Test jarak antar penonton tetap lolos (titik calon berjarak 0,9), tapi gang utara
   jadi penuh dan penonton yang mondar-mandir hampir semua berubah jadi `watch` karena
   tidak ada ruang.

Urutan membaca kode: `surroundingsPlan.ts`, `surroundingsPlan.test.ts`,
`buildSurroundings.ts`, `SpectatorCrowd.ts`, lalu `GameView.addSurroundings()`.
