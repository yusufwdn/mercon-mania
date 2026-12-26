# v0.2 langkah 4: jalur aset tekstur

Hasil akhir langkah ini: gambar dari Google Flow yang ditaruh di
`apps/web/src/assets/textures/` langsung dipakai di arena dan baju, tanpa mengubah kode.
Tekstur yang filenya belum ada tetap memakai tekstur canvas v0.1, jadi aset bisa masuk
satu per satu. Alasan desainnya dicatat di
`docs/decisions/ADR-0010-texture-files-with-canvas-fallback.md`.

## Alur

```
apps/web/src/assets/textures/tex_crate_side_1.webp
        |
        v  import.meta.glob (Vite)      daftar file + URL ber-hash, saat build
render/textureLibrary.ts
   matchTextureFiles(paths)              textureFiles.ts: nama file -> TEXTURE_NAMES
        nama tidak dikenal -> console.warn
   TextureLoader.loadAsync(url)          sekali, sebelum ronde pertama (main.ts)
        gagal -> console.warn, pakai canvas
        |
        v
getLibraryTexture("tex_crate_side_1")    Texture atau null
        |
        +--> buildMap3d.ts      lantai, tembok, tiang, kardus
        +--> clothing.ts        sarung, batik
             null -> tekstur canvas (textures.ts)
```

## Langkah membangun dari nol

### 1. Daftar nama dan pencocokan (`render/textureFiles.ts`)

`TEXTURE_NAMES` adalah satu-satunya daftar tekstur yang dikenal game.
`matchTextureFiles()` mengambil nama file tanpa folder dan ekstensi, lalu mencocokkannya
persis dengan daftar itu. File yang tidak cocok masuk `unknown`.

Fungsi ini murni dan dites (`textureFiles.test.ts`), termasuk kasus yang mudah lolos
kalau pencocokannya longgar: `tex_crate_sides_1` (salah ketik), `Tex_Crate_Side_1`
(huruf besar), `.gif`, dan `tex_crate_side_10` (awalannya sama).

### 2. Memuat (`render/textureLibrary.ts`)

```ts
const FILE_URLS = import.meta.glob<string>("../assets/textures/*.{png,webp,jpg}", {
  eager: true, query: "?url", import: "default",
});
```

Saat build, Vite mengganti baris ini dengan objek `{ path: url }` untuk file yang ada.
File di atas 4 KB disalin ke `dist/assets/` dengan hash di namanya, jadi browser tidak
memakai versi lama dari cache. File yang lebih kecil disisipkan langsung sebagai data
URL. Folder kosong atau tidak ada menghasilkan objek kosong, dan build tetap jalan.

Ini sedikit berbeda dari rencana awal keputusan 4B (satu `import` per aset, supaya file
yang hilang menggagalkan build). Aset masuk bertahap, jadi file yang belum ada tidak
boleh menggagalkan build. Gantinya, nama yang salah dicatat di console.

`main.ts` memanggil `await loadTextureLibrary()` sebelum ronde pertama dibangun.
`buildMap3d` dan `buildCharacter` tetap fungsi biasa (tidak async), karena saat
dipanggil semua tekstur sudah selesai dimuat.

### 3. Tekstur milik bersama

Tekstur dari file dipakai semua ronde. `disposeObjectTree` melepas tekstur setiap kali
ronde diganti, jadi tekstur bersama ditandai `userData.shared = true` dan dilewati
(`isSharedTexture`). Tekstur canvas cadangan tetap dibuat per ronde dan ikut dilepas.

### 4. Permukaan kotak

`BoxGeometry` menerima satu material per sisi, urutannya +x, -x, +y, -y, +z, -z.
`boxFaces(side, top)` memberi atas kotak material sendiri, misalnya lakban di atas
kardus. Kalau tekstur atas belum ada, sisi atas memakai material sisi.

## Masalah yang ditemui

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Rencana panorama tidak cocok dengan kamera | Kamera melihat ke bawah 65 derajat. Sinar paling atas layar turun 47,5 derajat, jadi yang terlihat di tepi atas hanya tanah | Latar diganti kampung 3D di luar arena, lihat `03-surroundings.md` |
| File uji tidak muncul di `dist/assets/` | File 64 px di bawah batas 4 KB, Vite menyisipkannya sebagai data URL | Bukan masalah. Gambar 512 px akan jadi file terpisah |

## Cara mencoba

1. Taruh gambar apa saja di `apps/web/src/assets/textures/tex_crate_side_1.png`.
2. Buka `http://localhost:5173/?seed=2026`. Sisi dan atas kardus memakai gambar itu.
   Console menulis `Textures from files: 1, canvas fallback: 9 (...)`.
3. Ganti namanya jadi `tex_crate_sides_1.png`. Console menulis peringatan bahwa file itu
   tidak dipakai, dan kardus kembali ke tekstur canvas.

Urutan membaca kode: `textureFiles.ts`, `textureFiles.test.ts`, `textureLibrary.ts`,
`buildMap3d.ts` (bagian material dan fungsi di bawahnya), `dispose.ts`.
