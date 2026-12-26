# ADR-0013: Arena hazards live in game logic, derived from seed and tick

Status: Accepted (2026-12-26)

## Context

v0.4 menambah satu bahaya per peta: rombongan motor di Gang Kampung, mati lampu di
Lapangan, dan air pasang di Pinggir Kali. Dua di antaranya mengubah jalannya ronde:
motor membuat pemain gosong dan menghancurkan kardus, air memperlambat pemain dan
membuat mercon melempem. Satu lagi (mati lampu) hanya mengubah apa yang terlihat.

Bahaya harus datang di waktu yang tidak bisa dihafal, tetapi hasil ronde tetap harus
sama untuk seed dan input yang sama: syarat test, `?seed=` untuk mengulang ronde, dan
mode online v0.5 di mana semua pemain harus melihat bahaya yang sama.

Logic, bot, dan tampilan sama-sama perlu tahu di mana motor berada dan setinggi apa air
pada tick tertentu.

## Decision

1. Semua bahaya, termasuk mati lampu, dijadwalkan di `packages/game/src/hazards.ts` dan
   disimpan di `GameState.hazard`. Mati lampu tidak mengubah aturan, tetapi jadwalnya
   tetap di game supaya online nanti semua pemain gelap bersamaan.
2. Jadwal ditentukan dari seed: kemunculan pertama di detik acak 15-30, lalu setiap
   20 detik dari awal ke awal. Undian per kemunculan (baris dan arah motor) memakai
   `Rng(seed ^ (nomor + 1) x SALT)`, jadi state hanya menyimpan nomor kemunculan, bukan
   isi Rng.
3. State hanya menyimpan kemunculan yang sedang berjalan (`startTick`, `row`,
   `direction`). Posisi kepala rombongan dan tinggi air dihitung dari tick oleh fungsi
   murni (`motorcadeHead`, `tideLevel`, `isRowFlooded`) yang dipakai logic, bot, dan
   tampilan.
4. Efek bahaya memakai aturan yang sudah ada sejauh mungkin: jejak motor adalah
   `FlameState` biasa, kardus yang ditabrak masuk ke jalur isi kardus yang sama dengan
   ledakan, mercon melempem cukup dibuang dari daftar mercon.
5. Bahaya bisa dimatikan lewat `RoundRules.arenaHazards` (`hazard: null`).

## Alternatives considered

- Bahaya diatur di tampilan web, hanya mati lampu yang ada di sana
  - Pro: game package tidak berubah untuk bahaya yang murni visual.
  - Kontra: online nanti waktu gelap bisa berbeda antar pemain, dan bahaya lain tetap
    harus di game. Dua tempat penjadwalan untuk satu fitur.
- Bahaya maju selangkah demi selangkah dan posisinya disimpan di state setiap tick
  - Pro: mirip cara mercon meluncur (ADR-0012).
  - Kontra: tampilan dan bot harus menebak posisi berikutnya sendiri, dan state jadi
    lebih besar untuk dikirim lewat jaringan. Menghitung dari tick memberi jawaban yang
    sama di mana pun tanpa menyimpan apa-apa.
- Jadwal tetap (misalnya setiap 40 detik tepat)
  - Pro: paling sederhana dan mudah dites.
  - Kontra: pemain bisa menghafal waktunya. Keputusan v0.4: tiap 20 detik tetapi awalnya
    acak.

## Consequences

- Menambah bahaya untuk peta baru cukup menambah satu jenis di `HazardKind`,
  `HAZARD_BY_MAP`, `activeTicks`, dan efeknya di `tick()`. TypeScript menunjukkan
  `switch` yang belum menangani jenis baru.
- Bot bisa menghindari bahaya dengan peta bahaya yang sama (`motorcadeDanger` digabung ke
  `ticksUntilFire`), tanpa logika khusus di banyak tempat.
- Test yang tidak membahas bahaya mematikannya lewat `makeState`, supaya batas waktu
  pendek tidak tiba-tiba kedatangan motor.
