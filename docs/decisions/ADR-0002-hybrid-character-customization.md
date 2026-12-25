# ADR-0002: Hybrid character customization

Status: Superseded by ADR-0006 (2026-12-25)

## Context

Pemain bisa mengustomisasi bocah kampungnya: warna kulit, rambut, penutup kepala (peci,
kerudung, topi), atasan, bawahan (sarung, celana, rok), dan aksesoris. Aset dibuat
dengan image generator (Google Flow) lalu dirapikan manual.

Kalau setiap bagian adalah lapisan terpisah yang punya animasi lengkap, jumlah gambar
meledak: 1 lapisan = 4 arah x 4 frame jalan = 16 gambar, dan 20 item berarti 320 gambar
yang posisinya harus pas persis satu sama lain. Image generator hampir tidak mungkin
menghasilkan gambar sepresisi itu, sehingga perapian manual menjadi bottleneck.

## Decision

Pakai pendekatan hybrid:

1. **Badan** digambar per warna kulit (5 varian), satu pose per arah.
2. **Arah**: 3 gambar (bawah, atas, samping kiri). Samping kanan adalah cermin samping
   kiri.
3. **Animasi jalan dibuat oleh kode**: karakter membal dan memipih-memanjang (squash and
   stretch) saat bergerak. Tidak ada frame langkah kaki.
4. **Rambut, penutup kepala, dan aksesoris** adalah gambar diam per arah yang ditempel
   di titik jangkar (anchor) kepala, sehingga ikut membal bersama badan.
5. **Atasan dan bawahan** digambar abu-abu, lalu diwarnai di dalam game sesuai pilihan
   pemain.
6. Titik jangkar per arah disimpan sebagai data (bukan angka yang tersebar di kode).

Total sekitar 69 gambar karakter untuk seluruh pilihan awal (rinciannya di
`docs/design/assets.md`), dengan ratusan kombinasi yang bisa dibentuk.

## Alternatives considered

- Lapisan penuh, semua bagian beranimasi
  - Pro: kombinasi paling banyak dan animasi paling halus.
  - Kontra: ratusan gambar yang harus presisi, tidak realistis dengan aset hasil
    generate.
- Karakter preset (misalnya 8 karakter utuh)
  - Pro: paling ramah image generator, cepat.
  - Kontra: kustomisasi hanya berupa memilih satu dari beberapa karakter.
- Hybrid (dipilih)
  - Pro: kombinasi tetap ratusan, jumlah gambar tetap puluhan, animasi tidak bergantung
    pada kemampuan generator membuat frame yang konsisten.
  - Kontra: perlu kerja menyetel titik jangkar; warna hasil pewarnaan di game kurang
    kaya dibanding gambar yang diwarnai manual.

## Consequences

- Kesan animasi bergantung pada kualitas tween membal di kode, bukan pada aset.
- Teknik pewarnaan (lapisan abu-abu + tint, atau palette swap) masih terbuka dan
  diputuskan di v0.2 setelah menguji aset hasil Flow. Kalau tint terlihat datar, palette
  swap menjadi kandidat pertama.
- Animasi kaki sungguhan bisa ditambahkan nanti tanpa mengubah sistem lapisan, cukup
  dengan menambah frame pada lapisan badan dan bawahan.
