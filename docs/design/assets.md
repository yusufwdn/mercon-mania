# Mercon Mania: Daftar dan Spesifikasi Aset

Status: Draft v1 (2026-12-25)

Dokumen ini adalah daftar kerja produksi aset visual. Aturan game ada di
`docs/design/game-design.md`, alasan teknis kustomisasi karakter ada di
`docs/decisions/ADR-0002-hybrid-character-customization.md`.

## 1. Spesifikasi umum

| Hal | Ketentuan |
|---|---|
| Gaya | Kartun/ilustrasi chibi, top-down 3/4, garis tepi tegas, warna hangat malam hari |
| Ukuran petak di game | 48 x 48 px |
| Ukuran file petak | 96 x 96 px (2x, supaya tetap tajam di layar HiDPI) |
| Ukuran file karakter | 96 x 128 px (2x dari 48 x 64), kaki berada di 16 px terbawah |
| Format | PNG dengan background transparan |
| Background saat generate | Magenta polos `#FF00FF`, dihapus setelahnya. Magenta dipilih karena hampir tidak pernah dipakai di objek |
| Bayangan | Tidak ikut digambar. Bayangan di bawah karakter dan objek digambar oleh kode supaya konsisten |
| Arah karakter | 3 gambar: bawah, atas, samping kiri. Samping kanan = cermin dari samping kiri |

## 2. Alur produksi

```
1. Referensi gaya  -> generate 1 karakter + 1 petak lantai + 1 kardus sampai gayanya pas.
                      Simpan sebagai acuan untuk semua aset berikutnya.
2. Generate aset   -> satu aset per gambar, posisi di tengah, background magenta polos,
                      sertakan gambar referensi gaya.
3. Hapus background-> Photopea (magic wand / select color) atau tool remove-background.
4. Rapikan         -> crop, resize ke ukuran spesifikasi, cek posisi kaki dan kepala
                      sejajar dengan gambar lain di slot yang sama.
5. Simpan          -> sesuai konvensi nama di Bagian 6.
6. Uji di game     -> lihat langsung di peta. Perbaiki yang kelihatan janggal.
```

File mentah hasil generate (resolusi besar, belum dirapikan) disimpan di folder
terpisah dan tidak ikut dimuat game. Lokasi folder ditentukan saat setup project.

Catatan Google Flow: animasi frame demi frame dari image generator biasanya tidak rapi.
Untuk v0.2 animasi jalan dibuat oleh kode (membal, squash and stretch) dari satu pose per
arah, jadi tidak perlu frame jalan. Opsi memotong frame dari klip video pendek dengan
`ffmpeg` bisa dicoba nanti kalau ingin animasi kaki sungguhan.

## 3. Karakter (v0.2)

Sistem lapisan dari bawah ke atas: badan -> bawahan -> atasan -> rambut -> penutup
kepala -> aksesoris.

| Lapisan | Item | Per item | Total gambar | Catatan |
|---|---|---|---|---|
| Badan | 5 warna kulit | 3 arah | 15 | Kepala botak, tanpa baju (hanya bentuk badan) |
| Bawahan | sarung, celana panjang, rok | 3 arah | 9 | Abu-abu, diwarnai di game |
| Atasan | baju koko, kaos, kemeja batik | 3 arah | 9 | Abu-abu, diwarnai di game. Motif batik tetap terlihat sebagai gelap-terang |
| Rambut | cepak, pendek, keriting, belah tengah, panjang diikat | 3 arah | 15 | Warna asli, bukan abu-abu |
| Penutup kepala | peci hitam, peci putih, kerudung, topi | 3 arah | 12 | Menempel di titik kepala |
| Aksesoris | kacamata, sarung diselempangkan | 3 arah | 6 | |
| Efek gosong | rambut kribo, muka hitam, asap | 3 arah | 3 | Ditimpa di atas semua lapisan |
| **Total** | | | **69** | |

Semua gambar di satu slot harus punya posisi kepala dan kaki yang sama persis.

## 4. Peta Gang Kampung

| Aset | Variasi | Frame | Catatan |
|---|---|---|---|
| Lantai | 2 | 1 | Harus bisa diulang (tileable) tanpa sambungan kelihatan |
| Dinding pinggir | 1 | 1 | Tembok rumah |
| Tiang dalam | 1 | 1 | Tiang, gerobak, atau pos ronda |
| Kardus | 2 | 1 | |
| Kardus hancur | 1 | 3 | Animasi pecah |
| Latar belakang | 1 | 1 | Area di luar peta, atap rumah dan lampu hias |

Peta Lapangan, Pinggir Kali, dan Pasar mengikuti tabel yang sama dan dirinci saat
versinya dimulai.

## 5. Objek dan efek

| Aset | Frame | Versi | Catatan |
|---|---|---|---|
| Mercon | 3 | v0.1 | Animasi denyut, sumbu menyala |
| Ledakan tengah | 3 | v0.1 | Frame membesar lalu memudar |
| Ledakan lengan | 3 | v0.1 | Satu gambar horizontal, diputar kode untuk arah vertikal |
| Ledakan ujung | 3 | v0.1 | Diputar kode untuk 4 arah |
| Bubuk Mesiu | 1 | v0.1 | Ikon power-up |
| Mercon Renteng | 1 | v0.1 | Ikon power-up |
| Sepatu Lebaran | 1 | v0.1 | Ikon power-up |
| Sandal Jepit | 1 | v0.3 | Ikon power-up |
| Pocong | 3 arah | v0.3 | Lapisan wajah ikut warna kulit pemain |
| Mercon cabe rawit | 2 | v0.3 | |
| Bedug (Barisan Bedug) | 1 | v0.3 | Dinding keras yang muncul saat arena menyempit |
| Amplop THR | 1 | v0.4 | |
| Logo Mercon Mania | 1 | v0.2 | Untuk layar judul |

Di v0.1 semua aset di atas boleh berupa placeholder yang digambar kode.

## 6. Konvensi nama file

Huruf kecil, dipisah garis bawah, pola `<kategori>_<item>_<varian>_<arah>.png`.

```
char_body_skin3_down.png
char_top_koko_side.png
char_head_peci-hitam_up.png
tile_gang_floor_1.png
fx_explosion_arm_2.png
item_bubuk-mesiu.png
```

## 7. Audio

Sumber audio ditentukan di v0.2 (pustaka CC0 atau generate). Daftar awal:

| Suara | Versi |
|---|---|
| Taruh mercon, sumbu mendesis, ledakan | v0.1 |
| Ambil power-up, kardus hancur, gosong | v0.1 |
| Musik latar ronde, musik menu | v0.2 |
| Suasana kampung malam, pukulan bedug | v0.2 |

Tidak memakai rekaman takbir sebagai efek suara.
