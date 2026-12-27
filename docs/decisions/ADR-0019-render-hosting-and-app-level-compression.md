# ADR-0019: Host on Render Free and compress server messages in the application

Status: Accepted (2026-12-27)

## Context

v0.5 ditutup dengan deploy supaya teman bisa main dari mana saja. Syaratnya: gratis,
tidak wajib kartu kredit, menjalankan proses Node yang sama dengan dev (ADR-0015), dan
mendukung WebSocket yang terbuka lama.

Lalu lintasnya didominasi snapshot dari server: sekitar 3,5 KB JSON, 20 kali per detik,
ke setiap pemain. Tanpa kompresi, satu ronde ber-8 mengirim sekitar 560 KB per detik
(sekitar 2 GB per jam). Dari klien, 60 pesan input kecil per detik per pemain.

Angka harga di bawah adalah ketentuan saat keputusan dibuat (Desember 2026).

## Decision

1. Hosting di Render paket Free, satu web service dari `Dockerfile` lewat Blueprint
   `render.yaml`, region Singapura, health check `/health`, deploy otomatis setiap push
   ke `main`.
2. Server room sekaligus mengirim halaman hasil build (`--serve-web`), jadi halaman dan
   WebSocket ada di satu alamat dan klien produksi cukup tersambung ke host halaman.
3. Kompresi bawaan WebSocket (`permessage-deflate`) dimatikan. Pesan server ditulis
   sebagai baris JSON ke satu aliran deflate-raw per koneksi (`MessageEncoder`, flush per
   pesan) dan dikirim sebagai frame biner; klien membukanya dengan
   `DecompressionStream("deflate-raw")` (`MessageDecoder`). Pesan klien tetap teks.
   Rincian di `docs/notes/websocket-compression.md`.

## Alternatives considered

- Fly.io
  - Pro: mesin yang bisa menyala terus atau mati otomatis saat sepi, proses Node biasa.
  - Kontra: dokumentasinya menyebut kartu kredit dibutuhkan kebanyakan akun, dan kredit
    sambutan $1 kedaluwarsa setelah 7 hari. Tanpa kartu, tidak ada jaminan bisa terus
    jalan.
- Cloudflare Workers dengan Durable Objects
  - Pro: deploy mudah, lalu lintas keluar gratis.
  - Kontra: pesan WebSocket yang masuk dihitung (20 pesan = 1 request, 100.000 request
    per hari di paket gratis). Klien mengirim input 60 kali per detik, jadi 8 pemain
    menghabiskan jatah harian dalam sekitar 1 jam. Runtime-nya juga bukan Node: `main.ts`
    harus ditulis ulang dengan `WebSocketPair`, dan loop 60 tick per detik yang terus
    berjalan tidak cocok dengan model objek yang tidur di antara permintaan.
- Railway paket gratis
  - Pro: kredit bulanan tanpa kartu.
  - Kontra: tidur setelah beberapa menit tanpa lalu lintas keluar, dan agar menyala terus
    perlu paket berbayar.
- Mengandalkan `permessage-deflate` bawaan
  - Pro: tanpa kode tambahan, sudah ada di `ws` dan semua browser.
  - Kontra: disepakati lewat header `Sec-WebSocket-Extensions` saat jabat tangan, dan
    Cloudflare di depan Render tidak meneruskannya. Di laptop terbukti jalan, di produksi
    tidak pernah aktif.
- Format pesan biner buatan sendiri
  - Pro: kecil tanpa kompresi.
  - Kontra: kode encoder dan decoder untuk setiap jenis pesan, dan sulit dibaca saat
    debugging. Deflate dengan konteks yang diingat sudah memberi sekitar 140-170 byte per
    snapshot.

## Consequences

- Batas paket gratis Render: 0,1 CPU, 512 MB, 750 jam instance dan 5 GB bandwidth keluar
  per bulan. Tanpa kartu, melewati batas berarti layanan ditangguhkan sampai bulan
  berikutnya, bukan ditagih.
- Server tidur setelah 15 menit tanpa lalu lintas masuk dan butuh sekitar 1 menit untuk
  bangun. Selama ada yang main, klien terus mengirim input, jadi server tidak tidur di
  tengah ronde.
- Render bisa memulai ulang layanan kapan saja; room di memori ikut hilang (ADR-0015).
- Dengan kompresi, snapshot di kabel turun dari 3.518 byte menjadi sekitar 160 byte
  (diukur di Render: rata-rata 166 byte). 5 GB cukup untuk puluhan jam main ber-8 per
  bulan, bukan sekitar 2,5 jam.
- Setiap koneksi memegang satu aliran deflate (sekitar 256 KB memori). Sambung ulang
  selalu membuat encoder dan decoder baru, jadi konteks kedua sisi mulai dari nol
  bersama-sama.
- Pindah hosting tetap mudah: yang dibutuhkan hanya container Node dan variabel `PORT`.
