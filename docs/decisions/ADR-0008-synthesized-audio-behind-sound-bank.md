# ADR-0008: Synthesized audio behind a swappable sound bank

Status: Accepted (2026-12-26)

## Context

v0.1 sudah bisa dimainkan tetapi masih senyap. Butuh suara untuk kejadian di arena
(mercon ditaruh, ledakan, kardus pecah, gosong, power-up, akhir ronde) dan suasana malam
takbiran. Belum ada aset audio, dan sumber aset final (pustaka CC0 atau generator efek
suara) belum dipilih. Suara tidak boleh membuat logic game bergantung pada browser, dan
pilihan sumber suara hari ini tidak boleh mengunci pilihan nanti.

## Decision

1. Semua kode suara ada di `apps/web/src/audio/`. `packages/game` tidak berubah: suara
   hanya mendengarkan `GameEvent` yang juga dipakai `GameView`.
2. Suara v0.1 disintesis dengan Web Audio API langsung, tanpa library: oscillator dan
   noise yang disaring, diberi envelope (`synth.ts`, resep di `sounds.ts`).
3. Pemanggil hanya mengenal nama suara (`"explosion"`). `SoundBank` yang menentukan
   asalnya: resep sintesis atau file yang sudah di-decode. Mengganti satu suara dengan
   file tidak mengubah kode lain.
4. Event satu frame diubah jadi daftar suara oleh fungsi murni `eventsToCues`. Event
   sejenis digabung jadi satu suara dengan `intensity` = jumlah event dan arah rata-rata.
5. Arah suara memakai `StereoPannerNode` (kiri-kanan) dari kolom petak, selebar
   `PAN_WIDTH` = 0,6.
6. Variasi suara (nada acak, posisi noise, jeda suasana) memakai `Math.random`. Ini
   boleh karena suara tidak memengaruhi `GameState`, jadi determinisme ronde tetap utuh.

```
tick() -> GameEvent[] -> runner.drainEvents()
                              |
              +---------------+---------------+
              v                               v
          GameView                      AudioDirector
                                              |
                                  eventsToCues() (murni, dites)
                                              |
                                          SoundBank
                                     sintesis | file
                                              |
                                         AudioEngine
                        panner -> masterGain -> compressor -> speaker
```

## Alternatives considered

- File audio CC0 sejak awal
  - Pro: terdengar asli.
  - Kontra: harus kurasi dan cek lisensi satu per satu sebelum ada yang bisa didengar,
    dan menambah ukuran download.
- File dari generator efek suara
  - Pro: bisa dibuat persis sesuai tema.
  - Kontra: berbayar, dan lisensi pemakaian berbeda per layanan dan per paket.
- Howler.js
  - Pro: memutar file jadi ringkas.
  - Kontra: tidak bisa sintesis, jadi Web Audio tetap dibutuhkan. Di baliknya juga
    Web Audio, jadi tidak ada beda yang terdengar.
- Audio posisional Three.js (PannerNode HRTF)
  - Pro: arah 3D.
  - Kontra: kamera dari atas membuat efek 3D hampir tidak terasa, dan HRTF baru jelas
    dengan headphone. Dibandingkan langsung di sound lab.

## Consequences

- Game punya suara tanpa satu pun file aset, dan ukuran build tidak bertambah berarti.
- Suara sintesis terdengar agak retro. Suara yang kompleks (bedug asli, musik latar)
  lebih cocok diganti file saat aset v0.2 datang.
- Mengganti suara dengan file: decode file, lalu `SoundBank.useFile(name, data)`. Pemuat
  file dari `apps/web/public/sounds/` ditambahkan saat file pertama masuk.
- `eventsToCues` dites dengan Vitest di `apps/web`, jadi aturan gabung dan arah tidak
  butuh telinga untuk dibuktikan.
- `sound-lab.html` menjadi tempat menyetel dan membandingkan suara di luar game. Halaman
  ini tidak ikut `pnpm build`.
