# ADR-0018: Seat tokens, bot stand-ins, and automatic reconnect

Status: Accepted (2026-12-27)

## Context

Koneksi putus di tengah ronde itu biasa: WiFi tersendat, HP pindah jaringan, pemain
menekan F5. Sampai langkah 3, koneksi yang tertutup langsung mengeluarkan pemain dari
room dan rangkaian ronde. Selain itu, WiFi yang putus sering tidak menutup WebSocket
sampai puluhan detik, jadi server tidak tahu pemain sudah hilang.

Dibutuhkan cara mengenali pemain yang kembali, aturan kursi selama ia pergi, dan cara
mendeteksi koneksi mati dengan cepat.

## Decision

1. Server membuat token kursi acak (16 byte dari `crypto.randomBytes`) saat pemain masuk
   dan mengirimnya di `joined`. Klien menyimpannya di `sessionStorage` dan mengirim
   `rejoinRoom { code, token }` saat menyambung lagi (keputusan langkah 4 1A).
2. Keluar dan terputus dibedakan. Keluar (`leaveRoom`) melepas kursi langsung. Terputus
   menandai anggota `connected: false` dan memegang kursinya.
3. Selama ronde, kursi yang terputus langsung dimainkan bot (`control: "away"`), dan
   dikembalikan ke pemiliknya di tengah ronde begitu ia kembali (keputusan langkah 4 2A).
   Perubahan diumumkan dengan `seatControl`.
4. Batas waktu tergantung keadaan room (keputusan langkah 4 3A): selama rangkaian ronde,
   kursi dipegang sampai rangkaian selesai; di lobby, 30 detik. Kalau semua anggota
   terputus, rangkaian baru dihentikan setelah 30 detik tanpa ada yang kembali.
5. Host yang terputus tetap host sampai kursinya dilepas (keputusan langkah 4 4A).
6. Koneksi mati dideteksi kedua sisi (keputusan langkah 4 5A): server memakai ping bawaan
   WebSocket setiap 3 detik dan menutup koneksi yang tidak menjawab; klien menganggap
   koneksi putus kalau 6 detik tidak ada pong dari ping aplikasi.
7. Pemain yang kembali menerima `joined`, `lobby`, lalu `roundStarted` berisi state
   sekarang (dan `roundOver` kalau sedang jeda). Klien membangun ronde dari situ seperti
   ronde baru. Antrean input server untuk kursi itu dibuat baru, karena klien yang dimuat
   ulang memulai nomor input dari 1.

## Alternatives considered

- Token di `localStorage`
  - Pro: tetap ada walau tab ditutup.
  - Kontra: semua tab di browser yang sama memakai token yang sama, jadi mencoba dua
    pemain dengan dua tab membuat keduanya berebut kursi.
- Karakter diam sampai batas waktu, baru diganti bot
  - Pro: bot tidak bermain atas nama pemain.
  - Kontra: karakter yang diam menjadi sasaran empuk, dan mode THR jadi tidak adil.
- Satu batas waktu 60 detik di mana saja
  - Pro: satu aturan.
  - Kontra: pemain yang kembali di menit kedua ronde tetap kehilangan kursi, padahal
    selama ronde tidak ada orang lain yang bisa mengisinya.
- Host langsung pindah begitu terputus
  - Pro: lobby tidak pernah menunggu.
  - Kontra: host yang hanya menekan F5 kehilangan perannya.
- Mengandalkan event `close` saja
  - Pro: tanpa timer tambahan.
  - Kontra: pemain yang WiFi-nya putus "hilang" sampai puluhan detik tanpa ada yang tahu.

## Consequences

- F5 dan putus sebentar tidak lagi merusak rangkaian ronde. Saat kembali, karakternya
  bisa saja sudah gosong karena bot.
- Menutup tab melupakan kursi; membuka link lagi berarti masuk sebagai pemain baru.
- Di lobby, host yang terputus membuat Mulai tertahan sampai 30 detik.
- Logika room menjadi bagian server yang paling rumit, sehingga dikunci dengan test jam
  buatan di `RoomServer.test.ts`.
- Token adalah satu-satunya bukti kepemilikan kursi, jadi tidak boleh ditampilkan atau
  dimasukkan ke URL.
