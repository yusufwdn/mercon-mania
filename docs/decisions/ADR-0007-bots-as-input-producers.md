# ADR-0007: Bots as input producers in the game package

Status: Accepted (2026-12-25)

## Context

v0.1 butuh lawan untuk main sendiri, dan mode online (v0.5) butuh pengisi slot kosong di
room. Bot harus bisa dites tanpa browser, kelakuannya harus bisa diulang untuk melacak
bug, dan tidak boleh membuat aturan main bercabang antara "pemain manusia" dan "pemain
bot".

## Decision

1. Bot tinggal di `packages/game/src/bot/`, tanpa DOM dan tanpa Three.js, sama seperti
   logic game.
2. Bot hanya menghasilkan `PlayerInput`, bentuk yang sama dengan input keyboard. `tick()`
   tidak tahu pemain mana yang bot. Bot membaca `GameState` dan tidak pernah mengubahnya.
3. Memori bot (rencana, jalur, Rng) disimpan di objek `Bot`, bukan di `GameState`. Satu
   `Bot` per slot, dibuat ulang setiap ronde oleh pihak yang menjalankan game loop (saat
   ini `apps/web/src/main.ts`, nanti server).
4. Keacakan bot memakai `Rng` ber-seed dari seed ronde dicampur id pemain. Bot tidak
   memakai `Math.random`.
5. Tingkat kesulitan adalah tabel angka (`BOT_SETTINGS`), bukan logic terpisah per level.

```
keyboard ---> PlayerInput --\
                             >--> tick(state, inputs) --> state baru
Bot.decide(state) ---------/
     ^                                   |
     +-----------------------------------+
```

## Alternatives considered

- Bot di `apps/web`
  - Pro: dekat dengan sumber input lain (keyboard).
  - Kontra: tidak bisa dites dengan Vitest tanpa DOM, dan server tidak bisa memakainya.
- Bot sebagai bagian dari `tick()` (pemain punya flag `isBot`)
  - Pro: satu tempat untuk semua pemain.
  - Kontra: aturan main bercampur dengan AI, state membengkak dengan memori bot, dan setiap
    perubahan bot berisiko mengubah aturan.
- `Math.random` di bot
  - Pro: lebih sederhana.
  - Kontra: kelakuan bot tidak bisa diulang, test bot jadi tidak stabil.

## Consequences

- Bot bisa dites dengan skenario peta ASCII seperti aturan mercon, termasuk ronde penuh
  8 bot yang hasilnya selalu sama.
- Seed ronde yang sama dan input manusia yang sama menghasilkan kelakuan bot yang sama.
- Bot memanggil fungsi logic yang sama dengan `tick()` (`computeBlastArea`,
  `tryPlaceBomb`), jadi perkiraan bot tidak bisa diam-diam berbeda dari aturan aslinya.
- Server online nanti menjalankan `Bot.decide()` untuk slot kosong, tanpa kode baru di
  sisi aturan main.
