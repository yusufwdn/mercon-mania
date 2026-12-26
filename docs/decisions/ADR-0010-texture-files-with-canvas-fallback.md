# ADR-0010: Texture files discovered by glob, with canvas fallback

Status: Accepted (2026-12-26)

## Context

Tekstur arena dan motif kain di v0.1 digambar kode di canvas (`render/textures.ts`).
Rencananya diganti gambar dari Google Flow. Aset seperti ini datang bertahap, satu per
satu, dan sebagian baru dibuat jauh setelah kodenya selesai (tahap seni di roadmap).
Kode tidak boleh menunggu aset, dan aset tidak boleh butuh perubahan kode untuk masuk.

Rencana awal (keputusan 4B di v0.2) adalah satu `import` per file aset, supaya Vite
memberi hash di nama file dan build gagal kalau ada file yang hilang. Justru sifat
"gagal kalau hilang" itu yang tidak cocok dengan aset yang datang bertahap.

## Decision

1. Daftar nama tekstur yang dikenal game ada di satu tempat: `TEXTURE_NAMES` di
   `render/textureFiles.ts`.
2. File dicari dengan `import.meta.glob("../assets/textures/*.{png,webp,jpg}")`. Vite
   tetap memberi hash di nama file. Folder kosong atau tidak ada menghasilkan daftar
   kosong, dan build tetap jalan.
3. Nama file dicocokkan persis dengan `TEXTURE_NAMES` (fungsi murni, dites). File dengan
   nama lain tidak dipakai dan dicatat dengan `console.warn`, supaya salah ketik
   ketahuan.
4. Semua tekstur dimuat sekali dengan `await loadTextureLibrary()` di `main.ts`, sebelum
   ronde pertama. Pembangun scene (`buildMap3d`, `buildCharacter`, `buildSurroundings`)
   tetap sinkron dan memanggil `getLibraryTexture(name)`, yang mengembalikan `Texture`
   atau `null`. Kalau `null`, pemanggil memakai tekstur canvas yang lama.
5. Tekstur dari file dipakai bersama semua ronde dan ditandai `userData.shared = true`.
   `disposeObjectTree` melewati tekstur bersama saat ronde diganti.
6. File yang gagal dimuat (rusak, format salah) dicatat dengan `console.warn` dan
   diperlakukan seperti belum ada. Game tidak pernah gagal jalan karena aset.

## Alternatives considered

- Satu `import` per aset (rencana awal 4B)
  - Pro: nama file salah langsung jadi error build, bukan peringatan di console.
  - Kontra: semua aset harus ada sebelum build bisa jalan, atau setiap aset baru butuh
    perubahan kode. Tidak cocok dengan aset yang datang bertahap.
- File di folder `public/` dimuat lewat URL tetap
  - Pro: paling sederhana, tidak butuh fitur Vite.
  - Kontra: tanpa hash, browser bisa memakai versi lama dari cache setelah gambar
    diganti. Game juga harus mencoba memuat setiap nama dan menunggu 404 untuk tahu file
    mana yang belum ada.
- Pembangun scene memuat teksturnya sendiri secara async
  - Pro: tidak perlu menunggu di awal.
  - Kontra: permukaan berkedip dari tekstur canvas ke tekstur file beberapa saat setelah
    ronde muncul, dan semua pembangun scene jadi async.

## Consequences

- Aset bisa masuk kapan saja: taruh file dengan nama yang benar, refresh. Ini yang
  membuat aset Google Flow bisa dipindah ke tahap seni tersendiri tanpa menahan versi.
- Menambah tekstur baru tetap butuh dua perubahan kode: nama di `TEXTURE_NAMES` dan
  pemakaian `getLibraryTexture` beserta cadangannya.
- Salah ketik nama file tidak menggagalkan build, hanya muncul sebagai peringatan di
  console. Ringkasan jumlah tekstur dari file dan dari canvas dicetak saat development.
- Halaman menunggu semua tekstur selesai dimuat sebelum ronde pertama tampil. Dengan
  sekitar 11 tekstur 512 px, tunggunya singkat; kalau aset bertambah banyak (partikel,
  ikon), pemuatan bisa dipecah per kebutuhan layar.
