# ADR-0009: Player slot markers instead of slot-colored clothing

Status: Accepted (2026-12-26)

## Context

Di v0.1 setiap pemain dikenali dari warna bajunya: P1 merah, P2 biru, dan seterusnya,
sama dengan warna di HUD dan layar hasil. v0.2 menambah kustomisasi, termasuk warna
atasan. Kalau baju bebas, dua pemain bisa sama-sama berbaju merah, dan di arena yang
dilihat dari jauh tidak ada lagi cara cepat membedakan mereka. Di mode online (v0.5)
masalahnya lebih besar: delapan orang memilih bajunya sendiri-sendiri.

## Decision

1. Warna baju sepenuhnya pilihan pemain (dari palet tetap 12 warna).
2. Warna slot (`PLAYER_COLORS`) pindah ke penanda yang dibangun terpisah dari karakter
   (`render/playerMarker.ts`):
   - Cincin rata di lantai, di bawah kaki pemain.
   - Label teks di atas kepala, berpinggiran warna slot.
3. Label menerima teks apa saja. Mode lokal memakai "P1" sampai "P8", mode online memakai
   username. Penandanya tidak berubah.
4. Penanda bukan anak dari Group karakter, jadi tidak ikut membal, memipih, atau
   menghitam saat gosong. Label digambar tanpa depth test supaya tidak tertutup tembok.
5. Penanda disembunyikan begitu pemain gosong.

## Alternatives considered

- Warna atasan dikunci ke warna slot
  - Pro: arena tetap bersih tanpa elemen tambahan.
  - Kontra: kustomisasi kehilangan slot yang paling terlihat. Di online, warna slot
    ditentukan urutan masuk room, jadi pemain tidak bisa memakai warna kesukaannya.
- Hanya label teks, tanpa cincin
  - Pro: lebih sedikit elemen.
  - Kontra: label kecil susah dibaca sekilas saat panik. Warna di lantai lebih cepat
    ditangkap mata.
- Garis tepi (outline) karakter berwarna slot
  - Pro: menempel langsung di karakter.
  - Kontra: butuh render pass tambahan di Three.js, lebih rumit untuk hasil yang mirip.

## Consequences

- HUD, layar hasil, dan penanda memakai warna yang sama, jadi "pemain biru" tetap punya
  arti walau bajunya merah.
- Satu Sprite dan satu tekstur canvas per pemain. `disposeObjectTree` sekarang juga
  melepas material dan tekstur Sprite.
- Server online cukup mengirim username dan `CharacterLook`. Warna slot tetap ditentukan
  dari urutan slot di room.
