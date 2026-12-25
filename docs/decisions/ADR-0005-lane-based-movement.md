# ADR-0005: Lane-based movement

Status: Accepted (2026-12-25)

## Context

Peta memakai pola tiang papan catur: setiap petak dengan x dan y genap adalah dinding
keras. Akibatnya ruang yang bisa dilewati berbentuk jaringan lorong selebar satu petak
yang saling bersilangan. Masalah klasik di game seperti ini adalah pemain tersangkut di
sudut tiang saat mencoba belok, padahal posisinya hanya meleset beberapa pixel dari
lorong.

## Decision

Gerakan berbasis lajur:

1. Pada setiap saat, pemain berada tepat di garis tengah baris (bergerak horizontal)
   atau tepat di garis tengah kolom (bergerak vertikal).
2. Pemain bergerak di sepanjang lajurnya sampai mentok di petak yang tidak bisa
   dilewati (dinding, kardus, mercon).
3. Saat pemain menekan arah tegak lurus, logic mencari garis tengah lajur tujuan
   terdekat. Kalau jaraknya masih dalam toleransi dan lajur tujuan terbuka, pemain
   digeser ke arah lajur itu dulu, lalu berbelok. Toleransi awal 0,4 petak = 480 unit.
4. Kalau lajur tujuan tertutup, input tegak lurus diabaikan dan pemain tetap di
   lajurnya.

```
Pemain (P) di baris y, sedikit lewat dari kolom terbuka, menekan "atas":

   #  .  #        jarak P ke tengah kolom = 0,25 petak (< 0,4)
   .  .P .   ->   P digeser ke kiri ke tengah kolom, lalu naik
   #  .  #
```

## Alternatives considered

- Hitbox kotak bebas dengan dorongan di sudut
  - Pro: gerakan paling bebas, bisa berada di antara dua lajur.
  - Kontra: logic tabrakan dua sumbu paling rumit, banyak kasus tepi (menempel di dua
    tiang sekaligus), rawan tersangkut.
- Berbasis lajur (dipilih)
  - Pro: logic jauh lebih sederhana (satu sumbu bergerak, satu sumbu terkunci), tidak
    pernah tersangkut, terasa seperti game maze klasik.
  - Kontra: pemain tidak bisa berdiri di antara dua lajur. Untuk peta berpola tiang ini
    bukan kekurangan yang berarti.

## Consequences

- Petak tempat pemain "berada" (untuk menaruh mercon dan terkena api) adalah petak yang
  memuat titik tengah pemain.
- Angka toleransi 480 unit adalah titik awal dan disetel saat playtest gerak.
- Kalau nanti ada peta tanpa pola tiang (ruang terbuka luas), model ini tetap bekerja
  karena setiap baris dan kolom tetap dianggap lajur.
