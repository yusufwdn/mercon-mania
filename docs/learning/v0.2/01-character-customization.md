# v0.2 langkah 1-3: kustomisasi karakter dan layar judul

Hasil akhir langkah ini:
- Game dibuka di layar judul. Di belakangnya, arena berjalan dengan 8 bot.
- Pemain bisa mengganti baju: warna kulit, rambut, penutup kepala, atasan, bawahan,
  aksesoris, dan warnanya. Pilihan disimpan di browser.
- Di arena, setiap pemain punya cincin berwarna slot di bawah kaki dan label di atas
  kepala.
- Bot memakai baju acak dari seed ronde.

Keputusan fase ini: alur layar judul -> kustomisasi -> main, baju bebas dengan penanda
slot (ADR-0009), palet warna tetap, dan aset Flow di-import lewat Vite (dipakai di
langkah 4).

## Alur

```
character/look.ts        CharacterLook: data polos, warna sebagai indeks palet
   |                       randomLook(seed, id)   -> baju bot
   |                       parseLook(unknown)     -> validasi data tersimpan
   v
character/lookStorage.ts loadLook / saveLook      -> localStorage "mercon-mania:look:p1"
   |
   +--> ui/CustomizeScreen.ts --> render/CharacterPreview.ts (renderer kecil sendiri)
   |
   +--> main.ts buildAppearances() --> GameView.showMatch(state, appearances)
                                          |
                     render/character/buildCharacter.ts   karakter
                     render/playerMarker.ts               cincin + label

main.ts: mode "title" | "customize" | "playing"
  permintaan layar dicatat listener, dikerjakan handleScreenRequests() di awal frame
```

## Langkah membangun dari nol

### 1. Data baju (`character/look.ts`)

`CharacterLook` menyimpan warna sebagai indeks ke `SKIN_TONES` dan `CLOTH_COLORS`, bukan
angka hex. Akibatnya:
- Hanya warna dari palet yang bisa dipakai.
- Data tersimpan mudah diperiksa: indeks harus bilangan bulat di dalam rentang.

Daftar pilihan ditulis sebagai `as const`, dan tipenya diturunkan dari daftar itu:

```ts
export const HAIR_STYLES = ["cepak", "pendek", ...] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];   // "cepak" | "pendek" | ...
```

Satu daftar dipakai untuk tiga hal: tipe, pilihan acak bot, dan validasi `parseLook`.
Menambah gaya rambut cukup di satu tempat, lalu TypeScript menunjuk setiap `switch` yang
belum menangani gaya baru.

`randomLook(seed, id)` memakai `Rng` dari `@mercon-mania/game`. Seed dicampur dengan
konstanta yang berbeda dari otak bot, supaya baju tidak berkorelasi dengan kelakuan.

### 2. Bentuk karakter (`render/character/`)

`buildCharacter.ts` dipecah karena isinya bertambah tiga kali lipat:
- `proportions.ts`: tinggi kepala, badan, mata. Dipakai bersama, jadi rambut dan topi
  selalu pas di kepala.
- `headParts.ts`: mata, 5 gaya rambut, penutup kepala, kacamata.
- `clothing.ts`: atasan, bawahan, sarung diselempangkan.

Semua rambut dibangun dari "tudung": `SphereGeometry` yang hanya digambar dari puncak
sampai sudut tertentu, lalu dimiringkan ke belakang supaya dahi terbuka.

```
pendek: tudung turun 1,2 radian, miring ke belakang 0,4
  di depan  : 1,2 - 0,4 = 0,8 radian dari puncak  -> di atas mata
  di belakang: 1,2 + 0,4 = 1,6 radian dari puncak -> menutup tengkuk
```

Motif sarung dan batik adalah tekstur canvas abu-abu terang yang dikalikan warna
material. Satu tekstur melayani 12 warna. Di langkah 5 tekstur canvas ini diganti gambar
dari Google Flow.

### 3. Penanda pemain (`render/playerMarker.ts`)

Cincin (`RingGeometry` direbahkan ke lantai) dan label (`Sprite` dari canvas). Penanda
bukan anak Group karakter, jadi tidak ikut membal dan tidak ikut dihitamkan
`applyGosong`. `GameView.draw` menyalin posisi x dan z karakter ke penanda setiap frame.
Alasan desainnya di ADR-0009.

### 4. Preview (`render/CharacterPreview.ts`)

Renderer Three.js kedua yang kecil, hanya hidup selama layar kustomisasi terbuka.
Karakter ditaruh di "meja putar" (Group) yang diputar otomatis, atau digeser mouse.
`dispose()` wajib dipanggil saat layar ditutup. Browser membatasi jumlah konteks WebGL
yang hidup bersamaan (sekitar 16), dan memori GPU tidak dilepas sendiri.

`disposeObjectTree` dipindah ke `render/dispose.ts` supaya dipakai GameView dan preview.

### 5. Layar judul dan kustomisasi (`ui/TitleScreen.ts`, `ui/CustomizeScreen.ts`)

Keduanya HTML biasa di atas canvas, sesuai ADR-0006. Pola yang sama dengan
`ResultOverlay`: listener hanya mencatat permintaan, `main.ts` yang mengganti layar.

`CustomizeScreen` menggambar ulang semua baris setiap kali ada perubahan. Cara ini lebih
sederhana daripada memperbarui elemen satu per satu, dan untuk 9 baris tidak terasa.
Setiap perubahan langsung disimpan, jadi tidak ada tombol simpan yang bisa terlupa.

### 6. Mode layar di `main.ts`

```
title --Main--> playing --Esc--> title
  |  ^
customize
```

- `matchHumans`: 0 untuk ronde tontonan di belakang menu, `options.humanCount` saat main.
  `startMatch(seed, humans)` dipakai untuk keduanya.
- Ronde tontonan yang selesai diganti ronde baru setelah 3 detik.
- Seed ditulis ke URL hanya saat main, dan dihapus saat kembali ke judul. Akibatnya,
  refresh di arena memberi peta yang sama, sedangkan refresh di menu membuka layar
  judul.

## Masalah yang ditemui dan dihindari

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Ujung bawah badan terlihat di sela kaki celana | Pinggul celana berakhir di y 0,23, ujung kapsul badan di 0,13 | Pinggul diturunkan sampai 0,13 |
| Ikal rambut keriting menembus topi dan peci | Ikal di puncak kepala lebih tinggi dari penutup kepala | Ikal di atas 0,8 radian tidak digambar kalau ada penutup kepala |
| Kerudung memperlihatkan puncak kepala dan kerah baju | Celah wajah memanjang dari puncak sampai bawah | Kerudung disusun tiga potongan: atas utuh, tengah bercelah, bawah utuh |
| Konteks WebGL menumpuk setiap buka layar kustomisasi | Renderer preview tidak dilepas | `CharacterPreview.dispose()` di `close()`. Diukur: 2 canvas saat terbuka, 1 setelah ditutup |
| Spasi atau Enter di menu terbaca sebagai mercon | Layar diganti di dalam listener, sebelum KeyboardInput menerima tombol yang sama | Permintaan dikerjakan di awal frame, lalu `clearPresses()` |
| Refresh di menu langsung masuk arena | Seed ronde tontonan ikut ditulis ke URL | Seed hanya ditulis saat main, dihapus saat kembali ke judul |

## Urutan membaca kode

1. `docs/decisions/ADR-0009-player-slot-markers.md`
2. `apps/web/src/character/look.ts`, lalu `look.test.ts`
3. `apps/web/src/character/lookStorage.ts`
4. `apps/web/src/render/character/proportions.ts`, `headParts.ts`, `clothing.ts`,
   `buildCharacter.ts`
5. `apps/web/src/render/playerMarker.ts`, lalu `GameView.ts` (`showMatch`, `draw`)
6. `apps/web/src/render/CharacterPreview.ts`
7. `apps/web/src/ui/TitleScreen.ts`, `ui/CustomizeScreen.ts`
8. `apps/web/src/main.ts` (komentar alur layar, `handleScreenRequests`, `startMatch`)

## Cara mencoba

```
pnpm test    # 114 test game + 16 test web
pnpm dev     # http://localhost:5173
```

- C di layar judul untuk ganti baju, geser preview dengan mouse, tekan Acak beberapa kali.
- Pilih kerudung: baris Rambut berubah jadi "Tertutup kerudung", muncul baris Warna
  kerudung.
- Esc, lalu Enter: P1 di arena memakai baju yang baru dipilih.
- `?humans=2`: layar kustomisasi punya tab P1 dan P2.
- Refresh di arena memberi peta yang sama. Esc lalu refresh membuka layar judul.

Eksperimen yang disarankan:

- Di `look.ts` fungsi `readIndex`, hapus `Number.isInteger(value) &&`, lalu jalankan
  `pnpm test`. Test `rejects an option or color that is not in the catalog` gagal, karena
  warna kulit 1,5 ikut diterima.
- Di `headParts.ts`, ubah `FACE_BOTTOM_RAD` ke `Math.PI`, lalu pilih kerudung. Kerah baju
  terlihat lagi di bawah dagu.
- Di console browser, isi baju tersimpan dengan data rusak, lalu refresh:
  `localStorage.setItem("mercon-mania:look:p1", "{rusak")`. Game tetap jalan dengan baju
  bawaan, dan console menulis peringatan.
