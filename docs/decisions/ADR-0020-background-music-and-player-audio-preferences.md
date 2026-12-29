# ADR-0020: Background music on its own bus, with per-player audio preferences

Status: Accepted (2026-12-29)

## Context

Setelah semua efek suara punya file, ronde masih terasa sepi di antara ledakan: yang
berbunyi terus hanya suasana malam (jangkrik, dengung keramaian). Game butuh musik latar.
Pemain juga harus bisa mematikan musik tanpa mematikan efek suara, karena banyak orang
main sambil memutar lagunya sendiri, dan efek suara (peringatan bahaya arena) tetap
penting untuk bermain.

Sampai v0.6 hanya ada satu saklar: tombol M mematikan semua suara lewat `masterGain`,
disimpan di kunci `mercon-mania:muted`. Pengaturan lain yang ada (layar Atur ronde)
milik ronde: di lobby online isinya dikirim host ke semua pemain.

## Decision

1. Dua lagu instrumental, Pawai Takbiran (3 menit) dan Koplo Jenaka (60 detik), sebagai
   file di `apps/web/src/assets/music/`. Diputar hanya selama ronde, tidak di menu.
2. `AudioEngine` memisahkan efek dan musik menjadi dua bus:
   ```
   efek suara -> panner -> effectsGain -+
                                        +-> masterGain -> compressor -> speaker
   musik ----------------> musicGain ---+
   ```
   `musicGain` sekitar 0,35 dari efek, supaya ledakan dan peringatan tetap paling jelas.
3. `MusicPlayer` memutar lagu dengan `AudioBufferSourceNode.loop` (tanpa jeda saat
   mengulang), fade in 1,5 detik saat ronde mulai, fade out 0,8 detik saat ronde selesai
   supaya bedug akhir ronde terdengar, dan kecepatan 1,08x di 30 detik terakhir.
4. `AudioDirector` memutuskan kapan musik berbunyi dari keadaan yang sudah ada: main.ts
   memberi tahu apakah layar sedang menampilkan ronde (`setRoundActive`), dan
   `state.phase` dari event frame. `packages/game` tidak berubah.
5. Pengaturan suara milik pemain (`audioPreferences.ts`, kunci `mercon-mania:audio`):
   efek nyala/mati (M), musik nyala/mati (N), dan lagu (Bergantian, Pawai Takbiran,
   Koplo Jenaka). Diatur di layar baru Pengaturan, terpisah dari Atur ronde, dan lewat
   dua tombol ikon (speaker dan not balok, dicoret saat mati). Kunci lama
   `mercon-mania:muted` dibaca sekali supaya pemain yang dulu menekan M tetap mendapati
   efek suara mati.

## Alternatives considered

- Musik sintesis dari kode, seperti efek suara awal (ADR-0008)
  - Pro: tanpa file, tempo bisa diubah dinamis.
  - Kontra: kodenya panjang dan hasilnya terdengar seperti chiptune, susah mendapat
    nuansa kendang dan angklung.
- Elemen `<audio loop>`
  - Pro: paling ringkas.
  - Kontra: ada jeda kecil saat mengulang, dan tidak bisa lewat compressor yang sama
    dengan efek suara.
- Pilihan lagu di layar Atur ronde
  - Pro: tidak ada layar baru.
  - Kontra: di lobby online isinya milik host dan dikirim ke semua pemain, padahal
    musik adalah selera masing-masing.
- Satu saklar M untuk semua suara
  - Pro: tidak ada UI baru.
  - Kontra: tidak bisa mematikan musik saja.

## Consequences

- Build bertambah sekitar 5,8 MB (mp3 3 menit dan 60 detik). Lagu didownload setelah
  klik atau tombol pertama, bersama efek suara, dan ronde yang mulai lebih dulu
  mendapat musiknya begitu file siap.
- Ronde paling pendek 3 menit. Lagu 60 detik terdengar monoton karena diulang 3 sampai 5
  kali per ronde, jadi Pawai Takbiran dibuat 3 menit dengan beberapa bagian (groove,
  variasi melodi, breakdown, bagian ramai) dan hanya mengulang di ronde 4 dan 5 menit.
  Koplo Jenaka masih 60 detik. Pilihan "Bergantian" mengganti lagu setiap ronde. Lagu baru cukup ditambahkan ke
  `MUSIC_TRACKS` di `musicTracks.ts` dan filenya ke folder musik.
- `AudioEngine` tidak lagi menyimpan pilihan sendiri; sound lab memakainya tanpa
  menyimpan apa-apa.
- Aturan murni (pilihan lagu per ronde, 30 detik terakhir, membaca localStorage) dites
  dengan Vitest. Pemutaran dicek di browser.
