// Simulasi keseimbangan jenis mercon dengan bot (keputusan v0.6: cara membuktikan tidak
// ada jenis yang dominan).
//
// Setiap ronde: 8 bot normal di satu peta, setiap jenis (plus, roket, kincir, tembus)
// dipegang 2 bot sejak awal ronde. Pembagiannya digeser setiap seed supaya tidak ada
// jenis yang selalu kebagian titik muncul yang sama. Power-up jenis mercon dibuang dari
// isi kardus, jadi jenis setiap bot tetap sampai ronde selesai.
//
// Yang dihitung per jenis per peta: bagian kemenangan. Pemenang tunggal mendapat 1,
// waktu habis dengan beberapa yang selamat membagi 1 sama rata, semua gosong tidak
// mendapat apa-apa. Kalau seimbang, setiap jenis mendekati 25%.
//
// Jalankan dari akar repo:
//   pnpm --filter @mercon-mania/game sim:blast            (170 ronde per peta)
//   pnpm --filter @mercon-mania/game sim:blast -- 40      (40 ronde per peta, lebih cepat)
//
// Bot tidak bermain sepintar manusia. Angka ini hanya untuk menangkap ketimpangan besar,
// misalnya satu jenis menang dua kali lipat yang lain, bukan untuk menyetel angka halus.

import {
  BLAST_POWER_UPS,
  Bot,
  createMatch,
  GANG_KAMPUNG_CONFIG,
  LAPANGAN_CONFIG,
  PINGGIR_KALI_CONFIG,
  tick,
  type BlastType,
  type GameState,
  type MapConfig,
} from "../src/index";

const BLAST_TYPES: readonly BlastType[] = ["plus", "roket", "kincir", "tembus"];
const PLAYER_COUNT = 8;
const DEFAULT_ROUNDS_PER_MAP = 170;
const MAPS: readonly { name: string; config: MapConfig }[] = [
  { name: "Gang Kampung", config: GANG_KAMPUNG_CONFIG },
  { name: "Lapangan", config: LAPANGAN_CONFIG },
  { name: "Pinggir Kali", config: PINGGIR_KALI_CONFIG },
];

/** Jumlah ronde per peta dari argumen pertama, atau nilai bawaan. */
function readRoundsPerMap(): number {
  const raw = process.argv.slice(2).find((arg) => arg !== "--");
  if (raw === undefined) {
    return DEFAULT_ROUNDS_PER_MAP;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`Rounds per map must be a positive integer, got "${raw}"`);
  }
  return value;
}

/**
 * State awal satu ronde simulasi: pemain ke-i memegang jenis ke (i + seed) mod 4, dan
 * power-up jenis mercon dibuang dari isi kardus.
 */
function startRound(config: MapConfig, seed: number): GameState {
  const state = createMatch(
    { map: config, playerCount: PLAYER_COUNT, rules: { pocong: false, spectatorThrows: true, arenaHazards: false } },
    seed,
  );
  return {
    ...state,
    players: state.players.map((player) => ({
      ...player,
      blastType: BLAST_TYPES[(player.id + seed) % BLAST_TYPES.length] ?? "plus",
    })),
    hiddenPowerUps: state.hiddenPowerUps.filter((powerUp) => BLAST_POWER_UPS[powerUp.kind] === undefined),
  };
}

/** Menjalankan satu ronde sampai selesai. Mengembalikan state terakhir. */
function playRound(start: GameState, seed: number): GameState {
  const bots = start.players.map((player) => new Bot(player.id, "normal", seed));
  let state = start;
  while (state.phase === "playing") {
    const inputs = bots.map((bot) => bot.decide(state));
    state = tick(state, inputs).state;
  }
  return state;
}

/** Bagian kemenangan setiap jenis dari hasil satu ronde (jumlahnya 1, atau 0 kalau semua gosong). */
function winShares(end: GameState): Map<BlastType, number> {
  const shares = new Map<BlastType, number>();
  const result = end.result;
  let winners: number[] = [];
  if (result?.reason === "lastStanding") {
    winners = [result.winnerId];
  } else if (result?.reason === "timeUp") {
    winners = result.survivorIds;
  }
  for (const id of winners) {
    const blastType = end.players[id]?.blastType ?? "plus";
    shares.set(blastType, (shares.get(blastType) ?? 0) + 1 / winners.length);
  }
  return shares;
}

/** Baris tabel: jenis, bagian kemenangan, dan persentasenya. */
function formatRow(blastType: BlastType, share: number, rounds: number): string {
  const percent = ((share / rounds) * 100).toFixed(1).padStart(5);
  return `  ${blastType.padEnd(7)} ${share.toFixed(1).padStart(7)}  ${percent}%`;
}

function main(): void {
  const roundsPerMap = readRoundsPerMap();
  const startedAt = Date.now();
  for (const map of MAPS) {
    const totals = new Map<BlastType, number>(BLAST_TYPES.map((blastType) => [blastType, 0]));
    let allBurned = 0;
    for (let seed = 1; seed <= roundsPerMap; seed++) {
      const end = playRound(startRound(map.config, seed), seed);
      if (end.result?.reason === "allBurned") {
        allBurned++;
      }
      for (const [blastType, share] of winShares(end)) {
        totals.set(blastType, (totals.get(blastType) ?? 0) + share);
      }
    }
    console.log(`\n${map.name}: ${roundsPerMap} ronde, ${allBurned} ronde semua gosong`);
    console.log("  jenis    menang  bagian");
    for (const blastType of BLAST_TYPES) {
      console.log(formatRow(blastType, totals.get(blastType) ?? 0, roundsPerMap));
    }
  }
  console.log(`\nSelesai dalam ${((Date.now() - startedAt) / 1000).toFixed(0)} detik.`);
}

main();
