# v0.5 langkah 5: deploy ke Render

Hasil akhir:

- Game bisa dimainkan dari mana saja di https://mercon-mania.onrender.com.
- Satu proses Node menjalankan server room sekaligus mengirim halaman hasil build, jadi
  halaman dan WebSocket ada di satu alamat.
- Setiap push ke `main` dideploy otomatis lewat `Dockerfile` dan `render.yaml`.
- Pesan server dikompres di level aplikasi: snapshot 3,5 KB -> sekitar 160 byte di kabel.

## Bentuk produksi

```
browser --https/wss--> Cloudflare --> proxy Render --> container (Dockerfile)
                                                        node src/main.ts --serve-web
                                                          GET /health   -> "ok"
                                                          GET /...      -> apps/web/dist
                                                          WebSocket     -> RoomServer
```

Pilihan hosting dan alasannya ada di ADR-0019. Ringkasnya: Render Free tidak butuh kartu,
tidur kalau tidak ada pemain (yang memang diinginkan), dan menjalankan proses Node biasa
sehingga kode server tidak perlu ditulis ulang.

Batas paket gratis Render (dicek di halaman harga dan dokumentasinya saat deploy):

- 0,1 CPU dan 512 MB memori, 750 jam instance per bulan.
- 5 GB bandwidth keluar per bulan di workspace Hobby.
- Tidur setelah 15 menit tanpa lalu lintas masuk; bangun lagi sekitar 1 menit.
- Bisa dimulai ulang Render kapan saja. Room hanya ada di memori, jadi ikut hilang.
- Tanpa kartu terdaftar, melewati batas berarti layanan ditangguhkan, bukan ditagih.

Satu ronde ber-8 dengan bot diukur di laptop: 719 ms CPU per 60 detik (sekitar 1,2% satu
core) dan memori proses 73-75 MB. Dengan 0,1 CPU masih ada ruang untuk beberapa room.

## Langkah membangun dari nol

### 1. Halaman ikut alamat server (`apps/web/src/net/serverUrl.ts`)

`serverUrl(location, configured, sameOrigin)`:

- Build produksi (`import.meta.env.PROD`): WebSocket ke host yang sama dengan halaman,
  `https://mercon-mania.onrender.com` -> `wss://mercon-mania.onrender.com`.
- Dev: halaman dari Vite, server di port 8787 pada host yang sama.
- `VITE_SERVER_URL` saat build menimpa keduanya, kalau suatu saat halaman dan server
  dipisah.

### 2. Server mengirim halaman (`apps/server/src/webFiles.ts`, `main.ts`)

- WebSocket menumpang di server HTTP biasa (`createServer`). Server HTTP menjawab
  `/health` dan, dengan `--serve-web`, file dari `apps/web/dist`.
- File teks (html, js, css, json, svg) dikirim gzip kalau browser mendukung.
- File di `assets/` diberi hash isi oleh Vite, jadi boleh disimpan browser setahun
  (`immutable`). `index.html` selalu `no-cache`, supaya deploy baru langsung terpakai.
- Path dicek tetap di dalam folder `dist`; permintaan seperti `/../package.json` ditolak.
- `pnpm start` = build halaman lalu jalankan server dengan `--serve-web`.

### 3. Image (`Dockerfile`, `.dockerignore`)

- `node:24-slim`, pnpm dipasang lewat `npm install -g pnpm@11.5.2` (versi yang sama dengan
  `packageManager`).
- Manifest disalin dan `pnpm install --frozen-lockfile` dijalankan sebelum sisa kode,
  supaya lapisan dependency dipakai ulang selama lockfile tidak berubah.
- Server dijalankan langsung `node --import tsx src/main.ts --serve-web`, tanpa pnpm di
  tengah, supaya sinyal berhenti dari hosting sampai ke proses Node.

### 4. Blueprint (`render.yaml`)

`runtime: docker`, `plan: free`, `region: singapore` (terdekat dari Jakarta, tidak bisa
diganti setelah dibuat), `healthCheckPath: /health`, `autoDeployTrigger: "off"`. Render
mengisi `PORT` sendiri (10000) dan server membacanya.

Membuat layanan: dashboard Render -> New -> Blueprint -> pilih repo ini -> Apply. Lalu
lintas baru dialihkan ke versi baru setelah `/health` menjawab 200.

Deploy otomatis bawaan Render hanya jalan kalau repo dipilih lewat akun GitHub yang
terhubung ke Render (Account Settings -> Git providers). Layanan ini dibuat dari URL repo
publik, jadi Render tidak pernah tahu ada push baru, dan `autoDeployTrigger: commit` yang
dulu tertulis di sini tidak berpengaruh apa-apa. Itu baru ketahuan setelah merge pertama
di v0.6 tidak muncul di situs.

Penggantinya workflow `.github/workflows/ci.yml`: setiap push ke `main` menjalankan
typecheck, test, dan build, lalu kalau semuanya lolos memanggil deploy hook Render dengan
`curl --request POST`. Deploy hook adalah URL rahasia dari dashboard Render (Settings ->
Deploy Hook) yang disimpan sebagai secret `RENDER_DEPLOY_HOOK_URL` di GitHub. Bonusnya,
versi yang gagal test tidak pernah sampai ke situs. `autoDeployTrigger` sekarang `"off"`,
supaya satu push tidak dideploy dua kali kalau suatu saat repo dihubungkan lewat akun
GitHub.

### 5. Kompresi pesan

Kompresi bawaan WebSocket ternyata dibuang perantara di depan Render, jadi pesan server
dikompres sendiri dalam satu aliran deflate per koneksi. Penjelasan lengkap, angka, dan
cara memeriksanya ada di `docs/notes/websocket-compression.md`.

## Masalah yang ditemui

| Masalah | Penyebab | Penyelesaian |
|---|---|---|
| `docker build` di laptop gagal mengambil image dasar ("no such host") | Docker Desktop tidak bisa menghubungi Docker Hub dari jaringan laptop | Mode produksi dicoba tanpa Docker: `pnpm build`, lalu dari `apps/server` jalankan `PORT=8790 node --import tsx src/main.ts --serve-web` dan buka `http://localhost:8790`. Image-nya dibangun Render |
| `corepack enable` tidak bisa diandalkan di image Node baru | corepack mulai dilepas dari distribusi Node | pnpm dipasang lewat npm dengan versi yang dikunci |
| Di Render, snapshot terkirim mentah 3,5 KB walau kompresi bawaan menyala dan terbukti jalan di laptop | Cloudflare di depan Render tidak meneruskan header `Sec-WebSocket-Extensions`, jadi kompresi tidak pernah disepakati | Kompresi di level aplikasi (`MessageEncoder`, `MessageDecoder`), lihat catatan kompresi |
| Ping di HUD sesekali melonjak 300 ms sampai lebih dari 1 detik | Paket hilang di jalur ISP. TCP menunggu paket itu dikirim ulang, jadi semua pesan sesudahnya ikut tertahan. Pola yang sama muncul saat membuka koneksi ke Google dan situs lain; probe ke server lokal bersih | Tidak diubah di kode. Gerak sendiri tetap responsif karena prediksi; yang terasa adalah pemain lain sesekali tersendat |

Pelajaran: fitur yang bergantung pada jaringan (kompresi yang disepakati di jabat tangan,
jeda pesan) harus diukur di lingkungan produksi, bukan hanya di laptop.

## Cara mencoba

1. Mode produksi lokal: `pnpm start`, buka `http://localhost:8787`. Halaman dan WebSocket
   dari satu port.
2. `curl -i http://localhost:8787/health` -> `200 ok`.
3. `curl -I http://localhost:8787/` lalu salah satu file `assets/`: bandingkan header
   `Cache-Control`.
4. Setelah deploy: buka alamat Render di dua perangkat berbeda (misalnya laptop dan HP
   lewat data seluler) dan main di room yang sama.
5. Eksperimen: matikan WiFi HP 5 detik di tengah ronde. Karakternya dimainkan bot lalu
   kembali (05-reconnect-and-seat-tokens.md).

Urutan membaca kode: `apps/web/src/net/serverUrl.ts`, `apps/server/src/main.ts`,
`webFiles.ts`, `webFiles.test.ts`, `Dockerfile`, `render.yaml`,
`docs/notes/websocket-compression.md`.
