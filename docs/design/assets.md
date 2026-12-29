# Mercon Mania: Daftar dan Spesifikasi Aset

Status: Draft v3 (2026-12-26), tampilan 3D

Dokumen ini adalah daftar kerja produksi aset. Gambar dan audio dari generator dibuat
sekaligus di tahap seni (lihat roadmap di `docs/design/game-design.md` Bagian 12),
supaya gayanya seragam. Sampai saat itu game memakai tekstur canvas dan suara sintesis
dari kode, dan setiap aset bisa masuk kapan saja tanpa mengubah kode (ADR-0010).
Aturan game ada di
`docs/design/game-design.md`, alasan teknis tampilan 3D ada di
`docs/decisions/ADR-0006-three-js-3d-rendering.md`.

## 1. Pembagian kerja aset

Tampilan 3D dibangun dari dua bahan:

- **Bentuk** dibuat kode dengan bentuk dasar Three.js: kotak untuk tembok dan kardus,
  silinder, kapsul, dan bola untuk karakter, mercon, dan objek lain. Tidak ada model 3D
  yang perlu dibuat.
- **Gambar** dibuat dengan Google Flow: tekstur yang ditempel ke permukaan bentuk, latar
  lukisan di sekeliling arena, partikel efek, ikon, dan UI.

## 2. Spesifikasi umum

| Hal | Ketentuan |
|---|---|
| Gaya | Kartun hangat malam hari, warna jenuh, garis lembut. Konsisten dengan referensi gaya (Bagian 3) |
| Tekstur permukaan | 512 x 512 px, harus tileable (bisa diulang tanpa sambungan terlihat), dilihat lurus dari depan tanpa perspektif |
| Gambar transparan (partikel, ikon) | PNG, digenerate di atas background magenta polos `#FF00FF`, lalu background dihapus |
| Bayangan dan cahaya di gambar | Tidak ada bayangan jatuh dan sumber cahaya yang kuat di gambar. Cahaya dan bayangan dihitung oleh Three.js |
| Format | PNG untuk yang transparan, WebP atau JPG untuk tekstur dan latar |

## 3. Alur produksi

```
1. Referensi gaya  -> generate 1 tekstur kardus + 1 tekstur tembok + potongan latar
                      sampai gayanya pas. Simpan sebagai acuan semua aset berikutnya.
2. Generate aset   -> satu aset per gambar, sertakan gambar referensi gaya.
3. Rapikan         -> crop, resize ke ukuran spesifikasi. Untuk tekstur, cek tileable
                      dengan menyusun 2 x 2 salinan berdampingan.
4. Hapus background-> hanya untuk partikel dan ikon (Photopea atau tool remove-background).
5. Simpan          -> sesuai konvensi nama di Bagian 8.
6. Uji di game     -> lihat langsung di arena dengan cahaya malam. Warna sering terlihat
                      lebih gelap di game dibanding di layar generator.
```

File mentah hasil generate disimpan di luar repo (misalnya
`C:/Personal/art/mercon-mania/raw/`) dan tidak ikut dimuat game. Hasil akhir tekstur
masuk `apps/web/src/assets/textures/`.

## 4. Tekstur arena

| Aset | Variasi | Dipakai di | Versi |
|---|---|---|---|
| Lantai gang (paving/tanah) | 2 | Permukaan atas petak lantai | Tahap seni |
| Tembok rumah | 1 | Sisi tembok pinggir | Tahap seni |
| Atas tembok | 1 | Permukaan atas tembok pinggir | Tahap seni |
| Tiang (tembok bata/pos ronda) | 1 | Sisi dan atas tiang | Tahap seni |
| Sisi kardus | 2 | Sisi kardus | Tahap seni |
| Atas kardus (lakban) | 1 | Permukaan atas kardus | Tahap seni |
| Genteng atap | 1 | Atap rumah kampung di luar arena, diwarnai per rumah | Tahap seni |
| Latar kampung malam | 1 panorama | Layar judul dan layar kustomisasi | Tahap seni |

Nama file yang dikenali game (daftar lengkapnya `TEXTURE_NAMES` di
`apps/web/src/render/textureFiles.ts`), disimpan di `apps/web/src/assets/textures/`
dengan ekstensi `.png`, `.webp`, atau `.jpg`:

| Nama file | Dipakai di | Kalau belum ada |
|---|---|---|
| `tex_gang_floor_1`, `tex_gang_floor_2` | Lantai, berselang-seling seperti papan catur | Dua warna polos. Kalau hanya variasi 1 yang ada, variasi 1 dipakai dua kali dengan yang kedua sedikit digelapkan |
| `tex_house_wall_1` | Sisi tembok pinggir | Bata canvas |
| `tex_house_wall_top_1` | Atas tembok pinggir | Memakai `tex_house_wall_1` |
| `tex_pillar_1` | Semua sisi tiang | Bata canvas |
| `tex_crate_side_1`, `tex_crate_side_2` | Sisi kardus, berselang-seling | Kardus canvas. Kalau variasi 2 belum ada, variasi 1 dipakai semua |
| `tex_crate_top_1` | Atas kardus | Memakai sisi kardus |
| `tex_fabric_sarung`, `tex_fabric_batik` | Sarung, sarung selempang, kemeja batik | Motif canvas |
| `tex_roof_1` | Atap rumah kampung, abu-abu terang supaya bisa diwarnai | Genteng canvas |
| `tex_house_wall_1` (juga) | Tembok rumah kampung, dicampur warna cat per rumah | Warna polos |

File dengan nama lain tidak dipakai dan dicatat sebagai peringatan di console browser,
supaya salah ketik langsung ketahuan.

Latar arena (keputusan 5A): kamera melihat ke bawah dengan sudut 65 derajat dan tidak
pernah melihat cakrawala, jadi panorama tegak di sekeliling arena hanya akan terlihat
sebagai pita tipis. Gantinya, di luar tembok pinggir dibangun kampung dari bentuk dasar:
gang tempat penonton berdiri, deretan rumah beratap genteng dengan jendela menyala, dan
tali lampu hias. Penonton punya aktivitas acak (menonton, menabuh bedug, kembang api
lidi, obor, mondar-mandir) dan bereaksi ke ledakan dan pemain gosong. Rinciannya di
`docs/learning/v0.2/03-surroundings.md`. Lukisan panorama tetap dibuat, untuk latar
layar judul dan layar kustomisasi.

Latar berupa lukisan panorama lebar (acuan 4096 x 1024 px) berisi atap rumah, lampu
hias, langit malam, dan kembang api di kejauhan. Arena Lapangan, Pinggir Kali, dan Pasar
mengikuti tabel yang sama dan dirinci saat versinya dimulai.

## 5. Karakter

Badan dan pakaian dibangun dari bentuk dasar, jadi tidak butuh sprite. Gambar hanya
dibutuhkan untuk motif kain.

| Aset | Ukuran | Versi | Catatan |
|---|---|---|---|
| Motif sarung kotak-kotak | 256 x 256, tileable | Tahap seni | Abu-abu, diwarnai di game sesuai pilihan pemain |
| Motif batik | 256 x 256, tileable | Tahap seni | Abu-abu, diwarnai di game |

Bentuk yang dibuat kode: badan, kepala, mata, rambut (5 gaya), peci hitam dan putih,
kerudung, topi caping, kacamata, sarung diselempangkan, efek gosong (rambut kribo,
wajah hitam), pocong.

## 6. Objek, efek, dan ikon

| Aset | Jenis | Versi | Catatan |
|---|---|---|---|
| Mercon | Bentuk kode | v0.1 | Silinder merah dengan sumbu, membesar-mengecil berdenyut |
| Percikan sumbu | Gambar partikel | Tahap seni | Bintik api kecil |
| Api ledakan | Gambar partikel | Tahap seni | 2-3 variasi gumpalan api |
| Asap | Gambar partikel | Tahap seni | 2 variasi gumpalan asap |
| Serpihan kardus | Gambar partikel | Tahap seni | Potongan kardus kecil |
| Ikon Bubuk Mesiu | Ikon 256 x 256 | Tahap seni | Melayang dan berputar di atas petak |
| Ikon Mercon Renteng | Ikon 256 x 256 | Tahap seni | |
| Ikon Sepatu Lebaran | Ikon 256 x 256 | Tahap seni | |
| Ikon Sandal Jepit | Ikon 256 x 256 | Tahap seni | v0.3 memakai bentuk kode (sol dan tali V) |
| Ikon Kembang Api Roket | Ikon 256 x 256 | Tahap seni | v0.6 memakai bentuk kode (roket merah, moncong kuning, tongkat) |
| Ikon Kembang Api Kincir | Ikon 256 x 256 | Tahap seni | v0.6 memakai bentuk kode (kincir X merah muda dan putih) |
| Ikon Mercon Tembus | Ikon 256 x 256 | Tahap seni | v0.6 memakai bentuk kode (mercon dengan paku perak) |
| Penanda Lemparan Penonton | Bentuk kode (cincin merah berkedip) | v0.3 | Selesai, tidak butuh aset |
| Amplop THR | Bentuk kode (amplop hijau, pita emas, segel merah) | v0.4 | Tumpukan di lantai sampai 4 lembar. Ikon 256 x 256 untuk HUD di tahap seni |

Di v0.1 api dan asap boleh berupa bentuk sederhana yang digambar kode.

## 7. UI

| Aset | Versi | Catatan |
|---|---|---|
| Logo Mercon Mania | Tahap seni | Layar judul dan HUD |
| Ikon HUD (jam, mercon, jangkauan, kecepatan) | Tahap seni | 64 x 64 px |

## 8. Konvensi nama file

Huruf kecil, dipisah garis bawah, pola `<kategori>_<item>_<varian>.<ext>`.

```
tex_gang_floor_1.webp
tex_crate_side_2.webp
tex_fabric_sarung.png
bg_gang_panorama.webp
fx_fire_1.png
icon_bubuk-mesiu.png
ui_logo.png
```

## 9. Audio

Semua suara mulai sebagai sintesis dari kode (ADR-0008). Satu per satu bisa diganti file:
taruh file bernama persis seperti nama suara di `SoundBank` di folder
`apps/web/src/assets/sounds/`, misalnya `explosion.mp3`, lalu muat ulang halaman. Suara
yang belum punya file tetap memakai sintesis. Nama file salah ketik dicatat di console.
Aturan nama di Bagian 8 tidak berlaku untuk suara: nama file mengikuti nama suara
(camelCase) supaya pencocokannya langsung.

Format: mp3, ogg, atau wav. Yang aman di semua browser mp3 atau ogg, mono, 44,1 kHz,
puncak sekitar -3 dB, tanpa jeda senyap di awal file. Sebelum file masuk repo, pastikan
lisensinya mengizinkan dipakai dan didistribusikan bersama game (cek ketentuan paket
generator efek suara yang dipakai).

Beda dengan sintesis: file diputar utuh apa adanya. Kejadian sejenis yang digabung
(misalnya 4 ledakan berantai) tetap satu kali putar, dan kecepatan putarnya diacak plus
minus 5 persen supaya tidak monoton. Mencoba file tanpa menaruhnya di folder: buka
`sound-lab.html`, bagian "Ganti dengan file".

Prompt ditulis dalam bahasa Inggris karena generator efek suara umumnya lebih patuh.
Durasi adalah panjang file yang disarankan. Prompt yang efektif pendek dan menyebut
bunyinya langsung (benda, tekstur, ruang), satu bunyi per prompt; kata yang sifatnya
visual seperti "cartoon" tidak membantu.

Suara yang bisa terdengar bersamaan dengan ledakan (bahaya arena) sengaja dibuat tanpa
dentuman bass: generator cenderung memberi hentakan berat plus gema ke semua suara pendek,
sehingga misalnya lampu padam terdengar mirip ledakan. Menulis "no boom, no bass" dan
menyebut nada tinggi di prompt cukup untuk memisahkannya. Kalau hasil masih condong ke
gaya yang sama, naikkan setelan kepatuhan prompt di generator (dari 0,3 ke sekitar 0,6).

Suara yang mengikuti gerakan di arena dibuat sepanjang gerakannya: rombongan motor
melintas dalam 1,9 detik, jadi filenya 2 detik dan kencang sejak awal. Arah kiri-kanannya
digeser oleh kode (`soundCues.ts`), bukan oleh file.

Status: semua suara di tabel sudah punya file. Prompt dan durasi di tabel adalah yang
dipakai untuk file tersebut. Sintesis tetap ada di kode sebagai cadangan kalau file
dihapus atau gagal dimuat.

| Nama file | Kejadian | Durasi | Prompt |
|---|---|---|---|
| `bombPlaced` | Taruh mercon | 0,8 dtk | Small firecracker placed on concrete ground, short soft thud, then a fuse starts sizzling |
| `cabePlaced` | Pocong menaruh cabe rawit | 0,6 dtk | Tiny comic pop, small object dropped, short playful fuse fizz |
| `bombKicked` | Mercon ditendang | 0,5 dtk | Quick kick with a rubber sandal, small object sliding on concrete |
| `throwIncoming` | Penonton melempar mercon | 1,0 dtk | Small object whistling through the air, rising then falling pitch |
| `explosion` | Ledakan | 1,2 dtk | Loud firecracker explosion outdoors at night, sharp crack with a short boom and debris |
| `crateBreak` | Kardus hancur | 0,6 dtk | Cardboard box bursting and tearing, crisp paper debris |
| `playerBurned` | Pemain gosong | 0,8 dtk | Comic character scorched by fire, quick fiery whoosh and a short goofy falling groan |
| `pocongRose` | Pocong bangkit | 1,2 dtk | Cute spooky ghost rising, soft airy whoosh with a wobbly low tone |
| `powerUpCollected` | Ambil power-up | 0,5 dtk | Bright arcade pickup chime, three quick rising notes |
| `roundEnded` | Ronde selesai | 1,5 dtk | Large traditional mosque drum struck twice slowly with a padded mallet, deep resonant low boom, warm wooden body, close-mic |
| `bombFizzled` | Mercon melempem di air | 0,8 dtk | Firecracker fuse extinguished in water, sharp hiss and a small splash |
| `motorHorn` | Peringatan rombongan motor | 1,0 dtk | Small motorbike horn beeping twice, short and nasal |
| `motorcadePass` | Rombongan motor lewat | 2,0 dtk | Group of small motorbikes speeding past very close, loud revving engines right from the start, then quickly fading away |
| `lightsFlicker` | Peringatan mati lampu | 1,0 dtk | Fluorescent tube light flickering, rapid thin electrical ticking and bright buzzing, high frequency, no bass, no impact |
| `powerDown` | Lampu padam | 1,0 dtk | Small light switch click, then a thin high-pitched electrical whine winding down to silence, no boom, no bass, no impact |
| `powerOn` | Lampu menyala lagi | 0,8 dtk | Breaker switched on, electrical hum rising back to life |
| `waterRising` | Air pasang | 2,5 dtk | River water rising and sloshing against a concrete bank, gentle waves |
| `envelopeCollected` | Ambil amplop THR | 0,5 dtk | Paper envelope snatched quickly, then a bright coin jingle |
| `envelopesSpilled` | Amplop tumpah | 1,0 dtk | Light paper rustle burst as several thin envelopes flutter, small coins jingling brightly, no thud, no bass, close-mic |
| `playerRespawned` | Muncul kembali (THR) | 0,6 dtk | Magical pop with a quick rising sparkle chime |
| `cricket` | Suasana: jangkrik | 1,0 dtk | Single cricket chirping at night, close-mic, no background |
| `crowdMurmur` | Suasana: dengung keramaian | 6,0 dtk | Distant crowd murmur at a night festival, soft, no clear words, fade in and fade out |
| `crowdChatter` | Suasana: obrolan samar | 2,0 dtk | Muffled people chatting in the distance outdoors at night, unintelligible |
| `distantBedug` | Suasana: bedug jauh | 2,0 dtk | Single mosque drum hit far away, long echo, quiet |
| `distantFirecrackers` | Suasana: mercon tetangga | 2,0 dtk | String of small firecrackers popping far away in a neighborhood, muffled |

### Musik latar

Dua lagu instrumental yang diputar berulang selama ronde (ADR-0020). Nama file mengikuti
`MUSIC_TRACKS` di `apps/web/src/audio/musicTracks.ts`, ditaruh di
`apps/web/src/assets/music/`. Menu tidak memakai musik, cukup suasana malam.

| Nama file | Nama di Pengaturan | Durasi | Prompt |
|---|---|---|---|
| `pawaiTakbiran` | Pawai Takbiran | 180 dtk | Instrumental background music for a playful party video game, festive Indonesian night street parade, steady 110 BPM throughout, kendang drum groove, light bedug drum accents only on downbeats, bright angklung bamboo melody, wooden kentongan accents, cheerful and bouncy. Structure over three minutes: start directly in the main groove with no intro; then a variation where the angklung plays a new melody; then a lighter breakdown with only kendang and kentongan; then a fuller, more energetic section with angklung and extra percussion; then return to the main groove so the end flows seamlessly back into the beginning. No fade out, no ending. No vocals. |
| `koploJenaka` | Koplo Jenaka | 60 dtk | Instrumental background music for a playful party video game, Indonesian dangdut koplo style, 130 BPM, energetic kendang koplo rhythm, bamboo suling flute melody, groovy bass, comedic and upbeat. Seamless game loop: starts directly in the groove with no intro, constant energy throughout, no build-up, no ending, no fade out. No vocals. |

Catatan membuat lagu:
- Coba arah musiknya dulu dengan potongan 10 detik sebelum membuat lagu penuh; ongkos
  generator musik dihitung per detik.
- Lagu untuk loop harus diminta tanpa intro, tanpa penutup, dan tanpa fade out, lalu
  sambungan akhir ke awal didengarkan dulu sebelum file masuk repo.
- Panjang lagu sebaiknya sama dengan ronde terpendek (3 menit) dan punya beberapa bagian
  dengan energi berbeda. Lagu 60 detik dengan energi rata cepat terasa monoton karena
  diulang beberapa kali dalam satu ronde.
- Bedug cukup sebagai aksen. Bagian bas milik ledakan; melodi ditaruh di alat bernada
  tinggi (angklung, suling) supaya tidak tertutup efek suara.
- Musik diputar sekitar 0,35 dari volume efek suara, jadi dengarkan dengan volume pelan.

Tidak memakai rekaman takbir sebagai efek suara.

## 10. Prompt awal Google Flow (referensi gaya)

Lima aset pertama untuk langkah 1 alur produksi (Bagian 3). Prompt ditulis dalam
bahasa Inggris karena generator gambar umumnya lebih patuh. Generate beberapa kali,
pilih yang paling pas, lalu pakai hasil terpilih sebagai gambar referensi untuk aset
berikutnya supaya gayanya seragam.

Kalimat penutup yang sama untuk semua tekstur permukaan:

```
Seamless tileable texture, flat orthographic front view, no perspective, even soft
lighting, no cast shadows, no text, no watermark, square image.
```

| Aset | Prompt |
|---|---|
| Sisi kardus (`tex_crate_side_1`) | Stylized cartoon cardboard box surface, warm brown corrugated cardboard with a strip of beige packing tape across the middle, slightly worn edges, hand-painted look with soft outlines, saturated warm colors. |
| Tembok rumah (`tex_house_wall_1`) | Stylized cartoon wall of an Indonesian village house, plastered brick wall painted pastel green with small chipped spots showing red bricks underneath, hand-painted look with soft outlines, warm saturated colors. |
| Lantai gang (`tex_gang_floor_1`) | Stylized cartoon paving blocks of a narrow Indonesian village alley, grey-brown interlocking concrete pavers with a few small cracks and tufts of grass, hand-painted look with soft outlines. |
| Genteng (`tex_roof_1`) | Stylized cartoon clay roof tiles seen from above, overlapping rows of curved tiles in light neutral grey so they can be tinted in game, subtle shading between rows, hand-painted look with soft outlines. |
| Latar kampung (`bg_gang_panorama`) | Wide panoramic painting of an Indonesian village at night during Eid al-Fitr eve, rows of tiled roofs, strings of colorful festive lights, a mosque dome in the distance, fireworks in a deep purple night sky, warm cozy cartoon style, hand-painted, no people, no text. Ukuran acuan 4096 x 1024, tidak perlu tileable. |

Setelah gaya cocok: simpan file mentah di luar repo (misalnya
`C:/Personal/art/mercon-mania/raw/`), rapikan ke ukuran di Bagian 2, lalu taruh hasil
akhirnya di `apps/web/src/assets/` dengan nama sesuai Bagian 8.
