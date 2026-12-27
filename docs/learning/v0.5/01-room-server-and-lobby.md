# v0.5 langkah 1: server room dan lobby

Hasil akhir:

- Paket baru `packages/protocol` berisi bentuk pesan klien <-> server, pemeriksa pesan,
  aturan nama dan kode room, dan pengaturan ronde yang dipakai bersama mode lokal.
- Aplikasi baru `apps/server`: server Node + `ws` yang menyimpan room di memori.
- Layar Main online (tombol O di layar judul): isi nama, Bikin room atau ketik kode lalu
  Gabung. Di lobby ada panggung 3D berisi 8 slot dengan baju tiap anggota, tombol Siap,
  Salin link, Ganti baju, dan pengaturan ronde yang hanya bisa diubah host.
- Kode room 6 karakter (contoh `KTPB7X`), bisa juga lewat link `?room=KTPB7X`.

## Bentuk besar

```
apps/web                         packages/protocol              apps/server
OnlineScreen  --ClientMessage->  parseClientMessage  ------->   RoomServer -> Room
              <-ServerMessage--  parseServerMessage  <-------   (satu Room per kode)
RoomConnection (WebSocket)       names.ts, settings.ts
```

Klien dan server memakai tipe pesan yang sama dari `packages/protocol`. Kalau satu sisi
mengubah bentuk pesan, TypeScript langsung menandai sisi lain. `PROTOCOL_VERSION` (sekarang
7) dikirim di `createRoom`, `joinRoom`, dan `rejoinRoom`; server menolak versi yang beda
dengan `versionMismatch`, supaya tab lama yang masih terbuka diberi pesan "muat ulang",
bukan rusak diam-diam.

Alur lobby:

```
klien A                      server                       klien B
createRoom  ------------->   room KTPB7X, A = slot 0
            <-------------   joined { code, slot 0, token }
            <-------------   lobby { ... }
                                               <-------   joinRoom KTPB7X
                             B = slot 1        ------->   joined { code, slot 1, token }
            <-------------   lobby { ... }     ------->   lobby { ... }
setReady    ------------->   ...               ------->   lobby (semua klien)
```

`lobby` selalu dikirim utuh ke semua anggota setiap kali ada yang berubah. Isinya kecil
(paling banyak 8 anggota), jadi tidak perlu mengirim selisih.

## Langkah membangun dari nol

### 1. Protokol (`packages/protocol`)

- `messages.ts`: union `ClientMessage` dan `ServerMessage`, masing-masing dibedakan oleh
  isian `type`. Juga `LobbyState`, `LobbyMember`, dan `ErrorCode`.
- `parse.ts`: `parseClientMessage(raw)` dan `parseServerMessage(raw)`. Keduanya memeriksa
  setiap isian dan mengembalikan `null` untuk pesan yang rusak, bukan melempar Error.
  Server memakai data dari luar, jadi satu klien nakal tidak boleh bisa menjatuhkannya.
- `names.ts`: `sanitizeName` (buang karakter kontrol, rapikan spasi, paling panjang 12)
  dan kode room. Alfabet kode `ABCDEFGHJKMNPQRSTVWXYZ23456789` sengaja tanpa I, L, 1, O,
  0, dan U supaya tidak tertukar saat dibacakan. 30 karakter, 6 posisi -> 30^6 =
  729.000.000 kemungkinan. Kode tidak membedakan huruf besar dan kecil.
- `settings.ts`: `RoomSettings` dan pilihan pengaturan. Bagian yang dulu ada di web
  (`mapForRound`, peluang power-up) dipindah ke sini, supaya layar Atur ronde lokal dan
  lobby online membaca pilihan yang sama persis.

### 2. Server (`apps/server`)

- `Room.ts` tidak tahu apa-apa soal library `ws`. Ia hanya mengenal
  `ClientConnection { id, send(message) }`. Di produksi `main.ts` membungkus WebSocket
  menjadi objek itu; di test, objek palsu yang mencatat pesan. Hasilnya semua aturan room
  bisa dites tanpa jaringan (`RoomServer.test.ts`).
- `RoomServer.ts`: peta kode -> `Room` dan id koneksi -> `Room`. `handleMessage` membaca
  pesan dengan `parseClientMessage` lalu meneruskan ke `dispatch` (satu `switch` per
  jenis pesan). Satu koneksi paling banyak di satu room; room kosong dihapus.
- `Room.ts`: anggota per slot 0-7. Anggota baru mengisi slot kosong terkecil, anggota
  pertama jadi host. Hanya host yang boleh `updateSettings`, dan setiap perubahan
  pengaturan mengosongkan semua status siap, supaya tidak ada yang "siap" untuk pengaturan
  yang belum ia lihat.
- `main.ts`: membuat `WebSocketServer` dengan `maxPayload` 4096 byte, membungkus koneksi,
  dan menjalankan jam room setiap 4 ms.

### 3. Klien (`apps/web`)

- `net/RoomConnection.ts`: satu WebSocket dengan pesan bertipe. Pesan server dibaca
  dengan `parseServerMessage`; yang rusak dibuang dengan peringatan.
- `net/serverUrl.ts`: alamat server diturunkan dari alamat halaman. Saat dev,
  `http://localhost:5173` -> `ws://localhost:8787`, dan teman yang membuka
  `http://192.168.1.5:5173` lewat WiFi -> `ws://192.168.1.5:8787`.
- `online/onlineStorage.ts`: nama di localStorage, kode room di URL (`history.replaceState`
  supaya link undangan dan refresh membuka room yang sama).
- `ui/OnlineScreen.ts`: fase `entry -> connecting -> lobby`. Pengaturan host memakai
  `SettingsForm` yang sama dengan layar Atur ronde.
- `render/LobbyStage.ts`: panggung 3D 8 slot. Karakter memakai baju pilihan anggota
  (pesan `updateProfile` dari tombol Ganti baju dan kolom nama). Siap = cincin hijau dan
  karakter melompat; belum siap = bergoyang pelan; slot kosong = alas redup.

## Masalah yang ditemui

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| Mengetik W, A, S, D, Spasi, Enter, atau M di kolom nama ikut menggerakkan karakter, menaruh mercon, atau mematikan suara | `KeyboardInput` dan `AudioDirector` mendengarkan `keydown` di `window`, termasuk yang berasal dari kolom isian | `input/typing.ts` (`isTypingInField`): tekanan tombol dari `input`, `textarea`, atau elemen contenteditable diabaikan |
| Panel online sudah tampil sebelum dibuka, dan bagian lobby ikut tampil di layar isi nama | Aturan CSS `display: flex` mengalahkan atribut `hidden` | Aturan `#online[hidden] { display: none }` dan sejenisnya, sama seperti layar lain |
| `pnpm install` meminta keputusan soal script install esbuild (dibawa `tsx`) | pnpm 11 tidak lagi menjalankan script install paket tanpa izin | `allowBuilds: esbuild: false` di `pnpm-workspace.yaml`; `tsx` tetap jalan tanpa script itu |

Rencana awal memakai kode 4 huruf (`KTPB`, 22^4 = 234.256 kemungkinan). Setelah dicoba,
kode diganti 6 karakter huruf dan angka seperti sekarang.

## Cara mencoba

1. Terminal 1: `pnpm dev`. Terminal 2: `pnpm dev:server`.
2. Tab 1: `http://localhost:5173`, tekan O, isi nama, Bikin room. Klik Salin link.
3. Tab 2: tempel link itu. Lobby kedua tab langsung menampilkan dua karakter.
4. Ubah pengaturan di tab host: status siap tab tamu ikut lepas.
5. `pnpm --filter @mercon-mania/server test` menjalankan test room tanpa browser.
6. Eksperimen: kirim pesan rusak dari console browser (`new WebSocket("ws://localhost:8787").onopen = (e) => e.target.send("{")`).
   Server menjawab `badMessage` (sebagai frame biner terkompres, lihat 06-deploy.md) dan
   tetap hidup.

Urutan membaca kode: `packages/protocol/src/messages.ts`, `parse.ts`, `names.ts`,
`apps/server/src/Room.ts`, `RoomServer.ts`, `RoomServer.test.ts`, `main.ts`,
`apps/web/src/net/RoomConnection.ts`, `ui/OnlineScreen.ts`, `render/LobbyStage.ts`.
