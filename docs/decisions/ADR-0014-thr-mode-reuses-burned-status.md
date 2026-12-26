# ADR-0014: THR mode as a game mode that reuses the burned status

Status: Accepted (2026-12-26)

## Context

Mode THR (v0.4) mengganti syarat menang: bukan lagi yang terakhir hidup, tetapi yang
memegang amplop THR terbanyak saat waktu habis. Pemain yang gosong menumpahkan separuh
amplopnya lalu muncul kembali di titik awalnya setelah 3 detik, kebal api 2 detik.
Pocong tidak dipakai di mode ini.

Ada beberapa pertanyaan desain data:

- Di mana mode disimpan: sebagai twist di `RoundRules`, atau terpisah?
- Bagaimana mewakili pemain yang menunggu muncul kembali: status baru, atau status
  `"burned"` yang sudah ada (ADR-0011)?
- Di mana aturan THR ditulis supaya `match.ts` tidak penuh percabangan mode?

## Decision

1. `GameMode = "survival" | "thr"` disimpan di `GameState.mode` dan diisi dari
   `MatchConfig.mode` (bawaan `"survival"`). Mode tidak masuk `RoundRules`, karena
   mengubah syarat menang dan bentuk hasil ronde, bukan sekadar menyalakan atau
   mematikan satu kejadian.
2. Di mode THR, `createMatch` memaksa `rules.pocong = false` (keputusan v0.4 6A). Kode
   pocong tidak perlu tahu soal mode.
3. Pemain yang menunggu muncul kembali memakai status `"burned"` dan hitung mundur
   `riseTicks` yang sudah ada. Yang berbeda hanya apa yang terjadi saat hitungan habis:
   di Bertahan Hidup bangkit jadi pocong, di THR kembali `"alive"` di titik muncul.
   Kebal api disimpan di `invulnerableTicks`, amplop di `envelopes`.
4. Semua aturan THR ada di `thr.ts` sebagai fungsi murni (`rollHiddenEnvelopes`,
   `revealEnvelopes`, `burnAndSpill`, `collectEnvelopes`, `advanceRespawnTimer`,
   `envelopeResult`). `match.ts` hanya memilih fungsi sesuai mode di tiga tempat:
   hitung mundur, gosong, dan cek akhir ronde.
5. Hasil ronde THR adalah varian baru `RoundResult`:
   `{ reason: "mostEnvelopes"; leaderIds; envelopes }`. Skor antar ronde memberi poin
   hanya kalau pemimpinnya satu orang.

## Alternatives considered

- Status baru `"respawning"`
  - Pro: maksudnya lebih eksplisit di data.
  - Kontra: semua tempat yang sudah memperlakukan `"burned"` dengan benar (tidak bisa
    bergerak, tidak menaruh mercon, tidak mengambil barang, bukan sasaran bot, tampilan
    karakter gosong) harus menangani nilai baru dengan perilaku yang persis sama.
- Mode sebagai `RoundRules.thr: boolean`
  - Pro: satu tempat untuk semua pengaturan ronde di state.
  - Kontra: kombinasi seperti `thr: true, pocong: true` jadi mungkin dan harus dijelaskan
    di setiap pemakai. Mode berikutnya (misalnya v0.6) akan menambah boolean lagi yang
    saling meniadakan.
- Aturan THR ditulis langsung di `match.ts`
  - Pro: lebih sedikit file.
  - Kontra: `tick()` yang sudah panjang jadi penuh `if (mode === "thr")`, dan aturan
    tumpahan atau muncul kembali sulit dites terpisah.

## Consequences

- Tampilan cukup memeriksa `state.mode` untuk HUD dan layar hasil. Karakter gosong di
  THR tampil sama seperti di Bertahan Hidup; yang baru hanya karakter yang diganti baru
  saat pemain hidup lagi.
- Pemain di Bertahan Hidup selalu punya `envelopes` dan `invulnerableTicks` bernilai 0.
  Sedikit data yang tidak terpakai, sama seperti `cabeCooldownTicks` untuk pemain yang
  tidak pernah jadi pocong.
- Online v0.5 mengirim `mode`, `envelopes`, dan `hiddenEnvelopes` seperti isian lain.
  `hiddenEnvelopes`, sama seperti `hiddenPowerUps`, tidak boleh dikirim ke klien.
