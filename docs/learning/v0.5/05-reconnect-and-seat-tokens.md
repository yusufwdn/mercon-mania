# v0.5 langkah 4: sambung ulang dan token kursi

Hasil akhir:

- Koneksi putus di tengah ronde (WiFi, tab dimuat ulang) tidak membuat pemain keluar.
  Bot langsung memainkan kursinya, daftar pemain menulis "terputus", dan begitu koneksi
  kembali kursinya dikembalikan di tengah ronde yang sama.
- F5 di tengah ronde langsung masuk lagi ke ronde, tanpa melewati lobby.
- Di lobby, kursi anggota yang terputus dipegang 30 detik. Host yang terputus tetap host
  sampai kursinya dilepas.
- Koneksi yang mati diam-diam ketahuan dalam sekitar 6 detik di kedua sisi.

## Keluar dan terputus dibedakan

```
keluar (tombol Keluar, Esc dua kali)    terputus (koneksi putus tanpa pamit)
  leaveRoom                               socket close, atau pong tidak datang 6 detik
  kursi langsung dilepas                  kursi dipegang untuk pemiliknya
  di ronde: bot sampai ronde selesai      di ronde: bot sementara ("away")
                                          di lobby: 30 detik, lalu dilepas
```

Masuk lagi memakai token kursi:

```
klien (koneksi baru)                  server
rejoinRoom { code, token } -------->  token cocok: kursi kembali ke koneksi ini
                           <--------  joined { code, slot, token }
                           <--------  lobby { ... }
                           <--------  roundStarted (state SEKARANG), kalau sedang main
                           <--------  roundOver, kalau sedang jeda antar ronde
token tidak dikenal        <--------  error seatExpired
```

## Langkah membangun dari nol

### 1. Protokol (versi 6)

- `joined` membawa `token`: 16 byte acak dari `crypto.randomBytes`, ditulis 32 karakter
  hex. Bukan `Math.random`, karena hasilnya bisa ditebak dan siapa pun yang tahu token
  bisa mengambil kursi orang lain.
- Pesan baru `rejoinRoom { version, code, token }`, error `seatExpired`.
- `LobbyMember.connected`, dan `SeatControl = "human" | "away" | "bot"` di setiap
  `RoundPlayer`. Perubahan di tengah ronde diumumkan dengan `seatControl`.

### 2. Server (`Room.ts`, `RoomMatch.ts`, `RoomServer.ts`)

- `Member.client` boleh `null` (terputus). `awayUntilMs` menyimpan kapan kursi lobby
  dilepas; `releaseExpiredSeats()` memeriksanya setiap `advance()`.
- `disconnectMember`: lepas status siap, lalu di lobby pasang batas 30 detik, atau di
  ronde panggil `match.handToBot(playerId, "away")`.
- `rejoinMember`: cari kursi dengan token itu. Kalau kursi masih tercatat punya koneksi
  (koneksi lama belum ketahuan putus, atau tab yang sama dibuka dua kali), koneksi lama
  dilepas dan diberi `left`.
- `RoomMatch.restoreHuman`: bot dilepas dan antrean input dibuat baru, karena klien yang
  dimuat ulang memulai nomor input dari 1, yang akan dianggap input lama oleh antrean
  sebelumnya.
- `sendRoundState`: kirim `roundStarted` berisi state sekarang. Klien membangun ronde dari
  snapshot itu seperti ronde baru.
- Semua aturan ini dites dengan jam buatan di `RoomServer.test.ts`, sebelum ada UI.

### 3. Mendeteksi koneksi mati

WiFi yang putus sering tidak membuat socket tertutup sampai puluhan detik.

- Server: `socket.ping()` bawaan WebSocket setiap 3 detik; koneksi yang tidak menjawab
  ping sebelumnya ditutup (`terminate`). Paling lama 2 jeda = 6 detik.
- Klien: memakai ping aplikasi dari 04-player-list-ping-camera.md. Kalau 6 detik
  (`PONG_TIMEOUT_MS`, tiga jeda ping) tidak ada pong sama sekali, koneksi dianggap putus.

### 4. Klien (`onlineStorage.ts`, `OnlineScreen.ts`, `OnlineRoundController.ts`)

- Kursi disimpan di `sessionStorage`: bertahan saat F5, tetapi terpisah per tab. Dua tab
  di browser yang sama (cara mencoba dua pemain) masing-masing memegang kursinya sendiri.
  Tab ditutup -> kursinya ikut terlupa.
- Fase baru `reconnecting`: coba lagi setelah 0,5 s, 1 s, 2 s, lalu setiap 4 s. Menyerah
  setelah 60 detik. Selama itu arena tetap digambar dari snapshot terakhir, input tidak
  dikirim, dan pemberitahuan "Koneksi putus. Menyambung ulang..." tampil.
- Fase baru `rejoining` untuk halaman yang baru dimuat ulang: hanya teks status, tanpa
  kolom isian.
- Esc di lobby harus ditekan dua kali dalam 2 detik, supaya tidak keluar room karena
  salah pencet.
- `?netdebug=1` + tombol K memutus koneksi paksa untuk mencoba semua ini tanpa mencabut
  WiFi.

## Masalah yang ditemui

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Pemain yang kembali menerima `seatControl` untuk dirinya sendiri sebelum `joined` (ketahuan dari test) | `restoreHuman` memasang koneksi baru dulu, baru mengumumkan perubahan kursi | Pengumuman dikirim sebelum koneksi baru dipasang; pemain itu mendapat keadaan lengkap dari `roundStarted` |
| Kembali saat jeda antar ronde, layar hasil tidak pernah muncul | Event `roundEnded` sudah lewat sebelum ia tersambung | `sendRoundState` juga mengirim `roundOver`, dan klien langsung menampilkan layar hasil |
| F5 di tengah ronde menampilkan lobby sepersekian detik | `joined`, `lobby`, dan `roundStarted` tiba hampir bersamaan. Layar online langsung menggambar lobby, sedangkan `roundStarted` baru diproses di frame berikutnya | Lobby tidak digambar kalau `lobby.playing` true (layar disembunyikan, `roundStarted` pasti menyusul). Fase `rejoining` hanya menampilkan teks. Teks status tidak dihapus saat `joined` datang, supaya tidak ada kotak kosong sekitar 160 ms |
| Main sendirian dengan bot, lalu F5, rangkaian ronde berhenti | Aturan "semua anggota terputus = rangkaian dihentikan" langsung berlaku, dan satu-satunya manusia = semua anggota | `abandonedUntilMs`: rangkaian baru dihentikan kalau 30 detik tidak ada yang kembali |
| Membuka link `?room=` menampilkan HUD ronde tontonan di belakang layar online | Bug lama dari langkah 1: `showOnline()` tidak menyembunyikan HUD | `hud.setVisible(false)` di `showOnline()` |

Kedipan lobby terlalu cepat untuk ditangkap screenshot. Cara membuktikannya: halaman
dibuka dengan `&lag=600` supaya ada waktu memasang pemantau, lalu pemantau di console
mencatat setiap 2 ms layar mana yang terlihat dengan `element.checkVisibility()`. Jangan
memakai `offsetParent` untuk ini: elemen `position: fixed` selalu punya `offsetParent`
null walau terlihat.

Server yang dimuat ulang kehilangan semua room karena room hanya ada di memori. Ini
disengaja di v0.5: klien kembali ke layar awal dengan pesan "Kursimu di room itu sudah
dilepas" dan kode room tetap terisi.

## Cara mencoba

1. Dua tab di room yang sama, tab 2 dengan `&netdebug=1`. Mulai ronde.
2. Di tab 2 tekan K. Di tab 1, daftar pemain menulis "terputus" dan karakternya dimainkan
   bot. Beberapa saat kemudian tab 2 tersambung lagi dan karakternya kembali.
3. F5 di tab 2 di tengah ronde: langsung masuk lagi ke ronde yang sama.
4. Tutup tab 2 di lobby, buka lagi linknya dalam 30 detik: masuk sebagai pemain baru,
   karena kursi tersimpan per tab. Kursi lama dilepas setelah 30 detik.
5. Eksperimen: ubah `LOBBY_SEAT_HOLD_MS` jadi 5000, lalu matikan tab di lobby dan lihat
   kursinya dilepas lebih cepat.

Urutan membaca kode: `packages/protocol/src/messages.ts` (bagian sambung ulang),
`apps/server/src/Room.ts` (`disconnectMember`, `rejoinMember`, `releaseExpiredSeats`),
`RoomMatch.ts` (`handToBot`, `restoreHuman`), `RoomServer.ts` (`rejoinRoom`),
`RoomServer.test.ts`, `apps/web/src/online/onlineStorage.ts`, `ui/OnlineScreen.ts`
(fase `rejoining` dan `reconnecting`), `net/RoomConnection.ts` (`PONG_TIMEOUT_MS`).
