# Kompresi pesan WebSocket

Catatan tentang kenapa pesan server dikompres sendiri di level aplikasi, bukan memakai
kompresi bawaan WebSocket. Kode terkait: `packages/protocol/src/wire.ts`,
`apps/server/src/MessageEncoder.ts`, `apps/web/src/net/MessageDecoder.ts`.

## Masalahnya: snapshot besar dan sering

Server mengirim snapshot ke setiap pemain 20 kali per detik. Satu snapshot ronde ber-8
(JSON) rata-rata 3.518 byte, diukur dari ronde 60 detik yang dimainkan bot.

```
tanpa kompresi: 3,5 KB x 20 snapshot x 8 pemain = sekitar 560 KB/detik = sekitar 2 GB/jam
```

Paket gratis Render memberi 5 GB bandwidth keluar per bulan. Tanpa kompresi, jatah itu
habis setelah sekitar 2,5 jam main ber-8, lalu layanan ditangguhkan sampai bulan depan.

## Deflate: mengganti teks berulang dengan rujukan

Algoritma kompresi yang dipakai adalah deflate (sama dengan zip dan gzip). Intinya: teks
yang sudah pernah muncul diganti kode pendek yang berarti "salin N byte dari M byte
sebelumnya". Snapshot berisi banyak pengulangan, misalnya `"status":"alive","bombs":`
untuk delapan pemain, jadi deflate per pesan sudah memangkas 3.518 byte menjadi sekitar
793 byte.

## Context takeover: kompresor yang ingat pesan sebelumnya

Dua snapshot berurutan hampir sama: peta tidak berubah dan pemain hanya bergeser sedikit.
Kalau kompresor menyimpan data terakhir (jendela 32 KB) sepanjang koneksi, snapshot
berikutnya bisa ditulis sebagai "salin hampir semua dari snapshot sebelumnya, kecuali
bagian kecil ini". Pembuka kompresi di sisi penerima menyimpan jendela yang sama, jadi
rujukan itu bisa dibuka lagi.

| Cara | Byte per snapshot |
|---|---|
| Tanpa kompresi | 3.518 |
| Deflate per pesan, tanpa ingatan | 793 |
| Deflate dengan ingatan (context takeover) | 140 |

Harganya memori: satu aliran deflate zlib dengan pengaturan bawaan memakai sekitar
256 KB (jendela 128 KB dan tabel 128 KB). Untuk 8 pemain itu sekitar 2 MB, kecil.

## Kompresi bawaan WebSocket dan kenapa hilang di Render

WebSocket punya ekstensi kompresi sendiri, `permessage-deflate`, yang sudah ada di library
`ws` dan di semua browser. Ekstensi ini bagian dari "amplop" WebSocket dan disepakati saat
jabat tangan:

```
browser -> server : Sec-WebSocket-Extensions: permessage-deflate   (tawaran)
server  -> browser: Sec-WebSocket-Extensions: permessage-deflate   (setuju)
-> setiap frame dikompres otomatis oleh library di kedua sisi
tanpa jawaban itu -> kedua sisi mengirim teks mentah
```

Lalu lintas ke Render melewati beberapa lapisan:

```
browser -> Cloudflare (Jakarta) -> proxy Render (Singapura) -> server Node
```

Lapisan di tengah membuka dan menyusun ulang amplop WebSocket. Kalau lapisan itu tidak
meneruskan ekstensi kompresi, header penawarannya hilang, server tidak pernah ditawari,
dan semua pesan berjalan mentah. Itu yang terjadi. Buktinya dari jabat tangan yang sama
ke dua server:

```
curl -i -N --http1.1 --max-time 4 -H "Connection: Upgrade" -H "Upgrade: websocket" \
  -H "Sec-WebSocket-Version: 13" -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" \
  -H "Sec-WebSocket-Extensions: permessage-deflate" <alamat>
```

- `http://localhost:8787/`: jawaban 101 berisi `Sec-WebSocket-Extensions: permessage-deflate`.
- `https://mercon-mania.onrender.com/`: jawaban 101 tanpa header itu, dengan
  `Server: cloudflare`.

Pelajaran: fitur yang disepakati di jabat tangan bisa dibatalkan perantara mana pun di
jalur. Pengukuran di laptop (tanpa proxy) tidak cukup untuk membuktikan fitur seperti ini.

## Solusi: kompres isinya, bukan amplopnya

Proxy boleh mengutak-atik amplop, tapi isi frame biner diteruskan apa adanya. Jadi
kompresinya dipindah ke dalam isi:

```
server: JSON 3.518 B -> aliran deflate milik koneksi ini -> sekitar 140 B -> frame biner
     -> amplop polos -> proxy meneruskan -> browser
     -> DecompressionStream milik koneksi ini -> teks -> dipecah per baris -> JSON
```

Format kawatnya (`wire.ts`):

- Setiap pesan server ditulis sebagai satu baris JSON yang diakhiri `\n` ke satu aliran
  deflate-raw per koneksi. `JSON.stringify` tidak pernah menghasilkan `\n` mentah, jadi
  baris baru aman sebagai pemisah.
- Byte hasil kompresi dikirim sebagai frame biner. Batas frame tidak harus sama dengan
  batas pesan; klien memperlakukan semua frame sebagai satu aliran byte.
- Pesan klien -> server tetap frame teks biasa. Input sekitar 50 byte, tidak sebanding
  dengan kerja kompresinya.

### Server: MessageEncoder

`createDeflateRaw({ flush: Z_SYNC_FLUSH })` dari `node:zlib`. Opsi flush itu membuat setiap
`write()` langsung mengeluarkan byte pesan tersebut sampai lengkap, ditutup penanda
`00 00 FF FF`, tanpa menunggu pesan berikutnya. Konteks kompresinya tetap disimpan. Tanpa
flush, zlib menahan data sampai buffernya penuh dan pemain menerima snapshot terlambat.

Zlib berjalan di thread terpisah, jadi byte keluar lewat event `data` sedikit setelah
`write()`. Urutan event sama dengan urutan write, dan setiap potongan langsung dikirim
sebagai frame, jadi urutan pesan terjaga.

Kompresi bawaan `ws` dimatikan (`perMessageDeflate: false`). Kalau keduanya menyala, data
yang sudah terkompres dikompres ulang tanpa hasil.

### Klien: MessageDecoder

`DecompressionStream("deflate-raw")`, fitur bawaan browser modern, satu per koneksi.
Setiap frame biner ditulis ke aliran itu, teks yang keluar dikumpulkan, dan
`splitWireLines` memotongnya per baris. Potongan terakhir yang belum ada `\n`-nya disimpan
untuk digabung dengan potongan berikutnya.

Dua hal yang perlu diperhatikan:

1. **Urutan saat koneksi ditutup server.** Dekompresi berjalan asinkron, jadi pesan
   terakhir dari server bisa masih di dalam aliran saat event `close` datang.
   `RoomConnection` menunggu `decoder.finish()` dulu sebelum meneruskan kabar tutup,
   supaya pesan seperti `left` atau `error` tidak tersalip.
2. **Mengakhiri aliran yang tidak pernah diakhiri.** Server hanya mem-flush, tidak pernah
   menutup aliran deflate. Kalau klien langsung menutup aliran itu,
   `DecompressionStream` menganggapnya terpotong dan membuang teks yang belum dibaca.
   `finish()` lebih dulu menulis dua byte `03 00`: blok deflate kosong yang ditandai
   sebagai blok terakhir, sama dengan yang dikeluarkan zlib saat `Z_FINISH`. Setelah itu
   aliran selesai dengan benar dan semua sisanya keluar.

Koneksi baru (sambung ulang, F5) selalu membuat encoder dan decoder baru, jadi konteks
kompresi kedua sisi mulai dari nol bersama-sama.

## Hasil

| Pengukuran | Sebelum | Sesudah |
|---|---|---|
| Byte di kabel per snapshot, server lokal | 3.518 | 143 |
| Byte per frame di Chrome, ronde ber-8 dengan bot | - | 123 |
| Jarak antar-snapshot di server lokal, p90 | 62 ms | 62 ms |

```
dengan kompresi: 140 B x 20 x 8 pemain = sekitar 22 KB/detik = sekitar 80 MB/jam
jatah 5 GB Render -> sekitar 60 jam main ber-8 per bulan
```

## Cara memeriksa sendiri

- Header jabat tangan: perintah `curl` di atas, atau Chrome DevTools -> Network -> filter
  WS -> klik koneksi -> Response Headers.
- Frame biner: di DevTools, tab Messages pada koneksi WS. Pesan server tampil sebagai
  "Binary Message" dengan ukuran sekitar 100-150 byte selama ronde.
- Test: `MessageEncoder.test.ts` membuktikan setiap pesan langsung bisa dibuka tanpa
  menunggu pesan berikutnya, dan snapshot kedua yang hampir sama di bawah 100 byte.
  `MessageDecoder.test.ts` membuka frame asli hasil encoder, termasuk pesan yang terbelah
  di dua frame dan urutan saat `finish()`.
