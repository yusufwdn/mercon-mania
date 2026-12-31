# v0.6 tambahan: file suara dan musik latar

Dikerjakan di sela langkah 4, di luar rencana awal v0.6: setelah semua efek suara punya
file, ronde masih terasa sepi tanpa musik.

Hasil akhir:

- Ke-25 suara di `SoundBank` memutar file mp3, bukan sintesis. Sintesis tetap ada sebagai
  cadangan kalau file dihapus atau gagal dimuat.
- Musik latar selama ronde: Pawai Takbiran (3 menit) dan Koplo Jenaka (60 detik),
  bawaannya bergantian tiap ronde. Musik naik pelan saat ronde mulai, turun saat ronde
  selesai, dan diputar 1,08 kali lebih cepat di 30 detik terakhir.
- Efek suara dan musik dinyalakan atau dimatikan terpisah: tombol M dan N, atau ikon
  speaker dan not musik di pojok layar. Pilihan lagu ada di layar Pengaturan (P).
- Rombongan motor: klakson dua kali selama peringatan 2 detik, lalu suara motor bergeser
  dari sisi datang ke sisi seberang selama 1,9 detik motor melintas.

Dokumen lain yang terkait:

- Cara file suara dimuat (`soundLibrary.ts`, `soundFiles.ts`) sudah ada sejak
  `docs/learning/v0.4/04-sound-files.md`. Langkah ini hanya mengisi foldernya.
- Prompt, durasi, dan catatan membuat setiap file: `docs/design/assets.md` Bagian 9.
- Alasan musik di bus sendiri dan pengaturan audio per pemain: ADR-0020.

## Bentuk besar

```
AudioDirector (dibuat main.ts)
  preferences: { effectsOn, musicOn, music }  <-> localStorage "mercon-mania:audio"
  setiap frame:
    event ronde -> soundCues.ts -> SoundBank.play(nama, { pan, sweep })
    keadaan ronde -> MusicPlayer.play(trackForRound(...)) / stop() / setFast(isFinalStretch)

AudioEngine
  efek suara -> panner -> effectsGain -+
                                       +-> masterGain -> compressor -> speaker
  musik ---------------->  musicGain --+   (musik 0,35 dari volume efek)
```

## Langkah membangun dari nol

### 1. File efek suara (`apps/web/src/assets/sounds/`)

Tidak ada kode baru. Setiap file dibuat dengan generator efek suara dari prompt di
`assets.md`, didengarkan di `sound-lab.html` bagian "Ganti dengan file" bersama
sintesisnya, lalu disalin ke folder dengan nama persis seperti nama suara
(`explosion.mp3`, `motorHorn.mp3`, ...). Dikerjakan dua kali: sepuluh suara inti dulu,
lalu 15 suara bahaya arena, THR, dan suasana.

### 2. Dua bus di `AudioEngine` (`apps/web/src/audio/AudioEngine.ts`)

- `effectsGain` dan `musicGain` masuk ke `masterGain` dan compressor yang sama. Mematikan
  efek atau musik cukup menurunkan gain-nya (`rampGain`), node lain tidak dibongkar.
- `MUSIC_VOLUME = 0.35`: musik hanya latar, ledakan dan peringatan bahaya harus paling
  jelas.
- `PanSweep { to, seconds }`: suara bisa bergeser kiri-kanan selama berbunyi, dipakai
  rombongan motor.

### 3. Pemutar musik (`audio/MusicPlayer.ts`, `audio/musicTracks.ts`)

- File lagu dicari lewat `import.meta.glob("../assets/music/*.mp3")`, sama seperti efek
  suara. Lagu yang filenya tidak ada cukup tidak diputar.
- Loop memakai `AudioBufferSourceNode.loop`, bukan `<audio loop>`, karena elemen audio
  menyisakan jeda kecil saat mengulang.
- Fade in 1,5 detik saat ronde mulai, fade out 0,8 detik saat ronde selesai supaya bedug
  akhir ronde terdengar.
- `isFinalStretch(state)`: sisa waktu 30 detik atau kurang -> `playbackRate` 1,08. Nadanya
  ikut naik sedikit, dan justru itu yang membuat akhir ronde terasa tegang.
- `trackForRound(choice, roundIndex)`: pilihan "bergantian" memutar Pawai, Koplo, Pawai,
  dan seterusnya. Fungsi ini murni dan dites di `musicTracks.test.ts`.

### 4. Pengaturan audio pemain (`audio/audioPreferences.ts`)

- Bentuknya `{ effectsOn, musicOn, music }`, disimpan di key `mercon-mania:audio`.
- Pengaturan ini milik perangkat, bukan bagian dari pengaturan ronde. Di lobby online
  pengaturan ronde mengikuti host, tetapi musik tetap pilihan masing-masing pemain.
- `parseAudioPreferences(raw, legacyMuted)` membaca key lama `mercon-mania:muted` sekali,
  jadi pemain yang dulu mematikan suara dengan M tetap tanpa efek suara.

### 5. Tombol dan layar (`ui/AudioToggles.ts`, `ui/audioIcons.ts`, `ui/PreferencesScreen.ts`)

- Ikon speaker dan not musik, dicoret saat mati. Di desktop letaknya di kanan bawah; di
  mode sentuh ikut baris tombol ronde di kiri atas (`RoundButtons`), karena kanan bawah
  milik tombol DOR.
- Layar Pengaturan (P dari layar judul) memilih lagu. Pilihan berlaku mulai ronde berikutnya.

### 6. Rombongan motor (`audio/soundCues.ts`)

- Peringatan: `motorHorn` diputar di detik 0 dan diulang setelah `HORN_REPEAT_SECONDS = 1`,
  jadi klakson mengisi seluruh masa peringatan 2 detik.
- Lewat: `motorcadePass(state)` mulai dari pan sisi datang (`-0,6` atau `0,6`) dan
  bergeser ke sisi seberang selama `motorcadeCrossingSeconds(lebar peta)`. Untuk peta
  selebar 21: 19 petak x 6 tick = 114 tick = 1,9 detik.

## Masalah yang ditemui

- **Hasil generator terdengar mirip satu sama lain.** Generator cenderung memberi hentakan
  bass dan gema ke semua suara pendek. Lampu padam versi pertama terdengar seperti ledakan.
  Prompt suara bahaya arena sekarang menyebut nada tinggi dan "no boom, no bass", dan
  setelan kepatuhan prompt dinaikkan. Catatan lengkapnya di `assets.md`.
- **Suara motor tidak cocok dengan gerakan di layar.** Klakson hanya berbunyi sekali di
  awal peringatan, dan suara motor lewat terasa baru muncul di akhir lintasan. Klakson
  sekarang diulang setelah 1 detik. File motor lewat diganti take 2 detik yang keras sejak
  awal, sesuai lintasan 1,9 detik, dan arah kiri-kanannya digeser kode (`PanSweep`),
  bukan direkam di file.
- **Lagu 60 detik terasa monoton.** Ronde terpendek 3 menit, jadi lagu yang sama diulang
  tiga kali. Pawai Takbiran dibuat ulang sepanjang 3 menit dengan beberapa bagian yang
  energinya berbeda. Koplo Jenaka masih 60 detik.

## Cara mencoba

1. `pnpm dev`, klik sekali, Enter: musik naik bersama ronde.
2. Tekan N dan M, atau klik ikon di pojok: musik dan efek mati terpisah.
3. Layar judul -> Pengaturan (P): pilih satu lagu, berlaku di ronde berikutnya.
4. Gang Kampung dengan bahaya arena menyala: dua klakson, lalu motor terdengar lewat dari
   satu sisi ke sisi lain. Paling jelas dengan headphone.
5. Hapus satu file dari `assets/sounds/` lalu muat ulang: suara itu kembali ke sintesis.
6. Eksperimen: ubah `FINAL_STRETCH_RATE` jadi 1,25 di `MusicPlayer.ts`. Akhir ronde
   terdengar seperti diputar cepat, dan nadanya terlalu tinggi.

Urutan membaca kode: `audio/AudioEngine.ts` (rantai node, `rampGain`),
`audio/musicTracks.ts`, `audio/MusicPlayer.ts`, `audio/audioPreferences.ts`,
`audio/AudioDirector.ts`, `audio/soundCues.ts` (`motorcadePass`), `ui/AudioToggles.ts`,
`ui/PreferencesScreen.ts`.
