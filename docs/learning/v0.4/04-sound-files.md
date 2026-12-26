# v0.4 langkah 4: file efek suara

Hasil akhir: setiap suara sintesis bisa diganti file tanpa mengubah kode. Taruh file
bernama sesuai nama suara di `apps/web/src/assets/sounds/`, misalnya `explosion.mp3`,
lalu muat ulang halaman. Daftar nama, saran durasi, dan prompt untuk generator efek
suara ada di `docs/design/assets.md` Bagian 9.

## Alur

```
saat build / dev server
  import.meta.glob("../assets/sounds/*.{mp3,ogg,wav}")   soundLibrary.ts
     -> { "../assets/sounds/explosion.mp3": "/assets/explosion-a1b2c3.mp3", ... }

klik atau tombol pertama (AudioDirector.unlock, sekali saja)
  loadSoundFiles(bank)
    matchSoundFiles(path)         soundFiles.ts, murni, dites
      nama file tanpa ekstensi == nama suara?  ya -> found   tidak -> unknown (console.warn)
    fetch(url) -> arrayBuffer -> bank.useFile(nama, data)   decodeAudioData
    gagal -> console.warn, suara itu tetap sintesis

bank.play("explosion")            SoundBank: file kalau ada, selain itu resep sintesis
```

## Langkah membangun dari nol

1. `soundFiles.ts`: `SOUND_NAMES` diambil dari kunci `SYNTH_RECIPES`, jadi setiap suara
   baru otomatis bisa diganti file. `matchSoundFiles` meniru `render/textureFiles.ts`.
2. `soundLibrary.ts`: daftar file dari `import.meta.glob`. Vite memberi URL berhash,
   jadi browser tidak memakai file lama dari cache setelah file diganti. Folder kosong
   tidak membuat build gagal.
3. File baru dimuat setelah audio dibuka, karena `decodeAudioData` butuh `AudioContext`,
   dan browser baru mengizinkan `AudioContext` berjalan setelah interaksi pengguna.
   Hasilnya tidak ditunggu: suara yang filenya belum selesai dimuat berbunyi dengan
   sintesis dulu.
4. Sound lab memuat file yang sama dan menampilkan jumlah suara yang memakai file.

Beda perilaku file dan sintesis: file diputar utuh. Kejadian sejenis yang digabung
(`intensity` lebih dari 1) tetap satu kali putar, dan kecepatan putarnya diacak plus
minus 5 persen.

## Cara mencoba

1. Buat atau unduh satu file pendek, simpan sebagai
   `apps/web/src/assets/sounds/envelopeCollected.mp3`.
2. Buka `http://localhost:5173/sound-lab.html`, klik tombol apa saja. Pesan di bagian
   file menyebut "1 suara memakai file". Klik "Ambil amplop THR".
3. Ganti nama filenya jadi `envelopeColected.mp3` (salah ketik). Console menampilkan
   peringatan bahwa file itu tidak dipakai.

Urutan membaca kode: `audio/soundFiles.ts`, `soundFiles.test.ts`, `audio/soundLibrary.ts`,
`audio/AudioDirector.ts` (`unlock`), `audio/SoundBank.ts` (`useFile`, `play`).
