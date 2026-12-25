# ADR-0004: Integer position units and fixed timestep

Status: Accepted (2026-12-25)

## Context

Logic game harus deterministik: input yang sama dan seed yang sama selalu menghasilkan
state yang sama. Ini dibutuhkan supaya test bisa diulang, bug bisa direproduksi dari
seed, dan nanti server bisa menjalankan logic yang sama dengan klien.

Dua hal yang biasanya merusak determinisme:

1. Langkah waktu yang berubah-ubah. Kalau logic maju sebesar waktu antar frame, monitor
   144 Hz dan 60 Hz menghasilkan posisi dan waktu ledakan yang sedikit berbeda.
2. Angka desimal. `0.1 + 0.2` menghasilkan `0.30000000000000004`, sehingga cek "pemain
   tepat di tengah petak" butuh toleransi di mana-mana dan kesalahan kecil menumpuk.

## Decision

1. **Fixed timestep 60 tick per detik.** `tick()` selalu memajukan game tepat 1/60 detik.
   Lapisan tampilan mengumpulkan waktu nyata dan memanggil `tick()` sebanyak yang
   dibutuhkan (bisa 0, 1, atau beberapa kali per frame).
2. **Posisi dan jarak memakai bilangan bulat, 1 petak = 1200 unit.**
3. **Waktu di logic dihitung dalam tick**, bukan detik atau milidetik. Contoh: sumbu 2,5
   detik = 150 tick.

Angka 1200 dipilih supaya semua kecepatan di dokumen desain menjadi bilangan bulat per
tick:

| Kecepatan | Rumus | Unit per tick |
|---|---|---|
| 4 petak/detik | 4 x 1200 / 60 | 80 |
| 5 petak/detik | 5 x 1200 / 60 | 100 |
| 6 petak/detik | 6 x 1200 / 60 | 120 |
| 7 petak/detik | 7 x 1200 / 60 | 140 |

Titik tengah petak ke-n berada di `n * 1200 + 600`.

## Alternatives considered

### Langkah waktu

- Fixed timestep (dipilih)
  - Pro: hasil sama di semua perangkat, mudah dites (panggil `tick()` N kali), siap
    dipindah ke server.
  - Kontra: perlu akumulator waktu di lapisan tampilan, dan gerakan perlu interpolasi
    supaya halus di monitor di atas 60 Hz.
- Variable timestep (logic maju sebesar waktu antar frame)
  - Pro: paling sederhana ditulis.
  - Kontra: hasil berbeda antar perangkat, frame yang tersendat bisa membuat pemain
    menembus dinding.

### Satuan posisi

- Desimal dalam satuan petak
  - Pro: paling mudah dibaca (`x = 3.25`).
  - Kontra: kesalahan pembulatan, perbandingan butuh toleransi.
- Bilangan bulat, 1 petak = 1200 unit (dipilih)
  - Pro: perbandingan cukup `===`, tidak ada kesalahan pembulatan, kecepatan bulat.
  - Kontra: angka mentah kurang langsung terbaca, perlu helper konversi ke petak dan ke
    pixel.

## Consequences

- Konversi unit ke pixel hanya terjadi di lapisan tampilan: `pixel = unit / 1200 * 48`.
- Semua durasi di dokumen desain dikonversi ke tick saat ditulis di kode, dengan nama
  konstanta yang menyebut satuannya (misalnya `FUSE_TICKS`).
- Diterapkan mulai langkah gerak pemain (v0.1 langkah 3).
