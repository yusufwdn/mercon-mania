# v0.1 langkah 7: suara

Hasil akhir langkah ini: setiap kejadian di arena bersuara (mercon ditaruh, ledakan,
kardus pecah, gosong, power-up, akhir ronde), suasana malam terdengar di latar, dan
tombol M mematikan suara. Semua suara disintesis kode, belum ada file audio. Keputusan
arsitekturnya dicatat di ADR-0008.

## Alur

```
main.ts, setiap frame
  events = runner.drainEvents()
  view.applyEvents(events)
  audio.handleEvents(events, runner.current)       AudioDirector.ts
        |
        v
  eventsToCues(events, state)                      soundCues.ts (murni, dites)
    4 x bombExploded kolom 2..5 -> 1 x explosion, intensity 4, pan kolom 4
        |
        v
  bank.play("explosion", { pan, intensity })       SoundBank.ts
    sumber: resep sintesis (sounds.ts) atau file
        |
        v
  engine.openVoice(pan)                            AudioEngine.ts
    null kalau audio belum dibuka atau mute -> suara dilewati
    StereoPanner -> masterGain -> compressor -> speaker

terpisah: AmbientScheduler -> jangkrik, bedug jauh, mercon tetangga (timer acak)
```

## Langkah membangun dari nol

### 1. Mesin audio (`audio/AudioEngine.ts`)

Browser hanya mengizinkan suara setelah ada interaksi pengguna. Karena itu AudioContext
tidak dibuat di awal, tetapi di `unlock()`, yang dipanggil dari listener `keydown` dan
`pointerdown`. Listener itu dipasang di fase capture supaya jalan sebelum listener lain.

Sebelum `unlock()`, `openVoice()` mengembalikan `null` dan suara dilewati diam-diam.
Game tidak perlu tahu audio sudah siap atau belum.

Rantai node: setiap suara punya panner sendiri, lalu semua masuk `masterGain` (volume
dan mute), lalu `DynamicsCompressor` yang menahan puncak saat banyak suara keras
bertumpuk.

### 2. Dua bahan dasar (`audio/synth.ts`)

Semua suara disusun dari dua fungsi:

- `playTone`: oscillator (sine, triangle, square, sawtooth) yang frekuensinya bergeser.
- `playNoise`: noise putih yang disaring filter (lowpass, highpass, bandpass), frekuensi
  filternya juga bergeser.

Keduanya memakai envelope: naik dalam beberapa milidetik ke puncak, lalu meluruh
eksponensial ke hampir nol. `exponentialRampToValueAtTime` tidak boleh menuju 0, jadi
"senyap" adalah `0.0001`.

### 3. Resep suara (`audio/sounds.ts`)

Setiap resep hanya kombinasi dua bahan di atas. Contoh ledakan, tiga lapis bersamaan:

```
letusan  noise highpass 1800 Hz, 60 ms          -> kesan tajam
badan    noise lowpass 3500 -> 160 Hz, 550 ms   -> gelegar yang meredup
dentum   sine 130 -> 38 Hz, 385 ms              -> terasa di dada
```

`vary()` mengacak nada dan durasi beberapa persen, supaya suara yang sering muncul tidak
terdengar seperti rekaman yang diulang. `Math.random` boleh di sini karena suara tidak
memengaruhi `GameState`.

Volume diukur dengan merender tiap resep ke `OfflineAudioContext` (5 kali per suara),
lalu mencari sampel terbesar. Hasil setelah penyeimbangan:

| Suara | Puncak |
|---|---|
| Ledakan | 0,76 sampai 1,05 |
| Ledakan berantai x4 | 1,05 sampai 1,24 |
| Bedug akhir ronde | 0,70 sampai 0,79 |
| Mercon ditaruh | 0,39 sampai 0,42 |
| Ambil power-up | 0,29 |
| Pemain gosong | 0,29 sampai 0,31 |
| Kardus pecah | 0,20 sampai 0,24 |

Angka ini sebelum `masterGain` 0,8 dan compressor.

### 4. Daftar suara dan sound lab (`audio/SoundBank.ts`, `sound-lab.html`)

`SoundBank.play(name)` tidak peduli suara berasal dari resep atau file. `useFile()`
mengganti satu suara dengan file yang sudah di-decode, `useSynth()` mengembalikannya.

`sound-lab.html` memakai `AudioEngine` dan `SoundBank` yang sama dengan game. Isinya
semua efek suara, perbandingan ledakan berantai ditumpuk vs digabung, tiga mode arah
(mono, stereo, HRTF), suasana malam, dan pengganti file. Vite menyajikan halaman ini di
dev server, tetapi `vite build` hanya membangun `index.html`.

### 5. Event menjadi suara (`audio/soundCues.ts`)

`eventsToCues` adalah fungsi murni, jadi dites dengan Vitest tanpa browser
(`soundCues.test.ts`). Aturannya:

- Event sejenis dalam satu frame digabung: `intensity` = jumlah, `pan` = rata-rata.
- `powerUpSpawned` dan `powerUpDestroyed` tidak bersuara, karena selalu datang bersama
  kardus pecah atau ledakan.
- Arah dari kolom: `((kolom / lebarPeta) x 2 - 1) x 0,6`. Peta selebar 15: kolom 0,5
  -> -0,56, kolom 7,5 -> 0, kolom 14,5 -> 0,56.
- Pemain gosong diarahkan dari posisi pemain (`player.x / 1200`), karena event-nya hanya
  membawa id.

### 6. Disambung ke game (`audio/AudioDirector.ts`, `main.ts`, `ui/Hud.ts`)

`AudioDirector` merangkai engine, bank, dan suasana. main.ts cukup memanggil
`audio.handleEvents()` setelah `view.applyEvents()`. Tombol M membalik mute, menyimpannya
di `localStorage`, dan HUD menampilkan "M = suara" atau "M = suara (mati)".

Diukur di browser (seed 2026, 7 bot normal, 25 detik): paling ramai 11 suara per detik
termasuk jangkrik. Selama mute: 0 suara.

## Masalah yang ditemui dan dihindari

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Ledakan terlalu keras (puncak 2,0) | Tiga lapis ledakan masing-masing hampir volume penuh | Volume tiap lapis diturunkan, diukur ulang dengan `OfflineAudioContext` |
| Suara gosong dan kardus tenggelam | Keduanya hampir selalu muncul bersama ledakan | Volume dinaikkan |
| Klik pertama bisa tidak bersuara | AudioContext yang baru dibuat bisa masih "suspended" sesaat | `openVoice()` tetap menjadwalkan suara selama context belum "closed" |
| Ledakan berantai pecah dan tidak terdengar lebih ramai | Banyak ledakan identik di waktu yang sama hanya menjumlah volume | Digabung jadi satu ledakan lebih panjang (`intensity`), ditambah compressor |
| Peringatan autoplay di console | Membuat AudioContext sebelum ada interaksi | AudioContext baru dibuat di `unlock()` |

## Urutan membaca kode

1. `docs/decisions/ADR-0008-synthesized-audio-behind-sound-bank.md`
2. `apps/web/src/audio/synth.ts`
3. `apps/web/src/audio/sounds.ts` (mulai dari `explosion`)
4. `apps/web/src/audio/AudioEngine.ts`
5. `apps/web/src/audio/SoundBank.ts`
6. `apps/web/src/audio/soundCues.ts`, lalu `soundCues.test.ts`
7. `apps/web/src/audio/AmbientScheduler.ts`
8. `apps/web/src/audio/AudioDirector.ts`, lalu `main.ts` (cari `audio.`)

## Cara mencoba

```
pnpm test    # 114 test game + 6 test suara
pnpm dev     # http://localhost:5173/?seed=2026
             # http://localhost:5173/sound-lab.html
```

Tekan tombol apa saja atau klik dulu supaya audio terbuka. M untuk mute.

Membuktikan volume sendiri: buka sound lab, lalu jalankan di console browser:

```js
const { SYNTH_RECIPES } = await import("/src/audio/sounds.ts");
const ctx = new OfflineAudioContext(1, 44100 * 2, 44100);
const noise = ctx.createBuffer(1, 88200, 44100);
noise.getChannelData(0).forEach((_, i, a) => (a[i] = Math.random() * 2 - 1));
SYNTH_RECIPES.explosion({ context: ctx, output: ctx.destination, noise }, 1);
const samples = (await ctx.startRendering()).getChannelData(0);
samples.reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0);
```

Eksperimen yang disarankan:

- Di `sounds.ts` fungsi `explosion`, ubah `endHz: 38` menjadi `endHz: 90`. Dentumannya
  jadi jauh lebih ringan.
- Di `soundCues.ts`, ubah `PAN_WIDTH` ke `1`, lalu main sambil pakai headphone. Mercon
  di kolom pinggir hanya terdengar dari satu telinga.
- Di `soundCues.ts`, ganti `intensity: pans.length` dengan `intensity: 1`, lalu jalankan
  `pnpm test`. Dua test gagal: test ledakan berantai dan test kardus pecah ganda.
