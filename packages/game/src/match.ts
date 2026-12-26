import { isInFlames, tryPlaceBomb, updateBombs } from "./bombs";
import {
  applyMotorcade,
  createHazard,
  fizzleFloodedBombs,
  isRowFlooded,
  updateHazard,
  type HazardState,
} from "./hazards";
import { generateMap, tileIndex, type GameMap, type MapConfig, type TilePos } from "./map";
import { applyKicks, slideBombs } from "./kick";
import { movePlayer } from "./movement";
import { updateThrows } from "./throws";
import { advancePocongTimers, burnPlayer, CABE_RAWIT_COOLDOWN_TICKS, canAct, isAlive } from "./pocong";
import { collectPowerUps, POWER_UP_DROP_CHANCE, rollHiddenPowerUps, updatePowerUps } from "./powerups";
import { Rng } from "./rng";
import {
  advanceRespawnTimer,
  burnAndSpill,
  collectEnvelopes,
  envelopeResult,
  revealEnvelopes,
  rollHiddenEnvelopes,
} from "./thr";
import {
  NO_INPUT,
  type BombState,
  type EnvelopeState,
  type FlameState,
  type GameEvent,
  type GameMode,
  type GameState,
  type PlayerInput,
  type PlayerState,
  type PowerUpState,
  type RoundResult,
  type RoundRules,
  type TickResult,
} from "./state";
import {
  HALF_TILE_UNITS,
  TICKS_PER_SECOND,
  tileCenterUnits,
  tilesPerSecondToUnitsPerTick,
  unitsToTile,
} from "./units";

/** Statistik awal pemain (docs/design/game-design.md Bagian 4.2). */
export const BASE_SPEED_TILES_PER_SECOND = 4;
export const BASE_BOMB_CAPACITY = 1;
export const BASE_BOMB_RANGE = 2;

/** Durasi ronde bawaan: 3 menit (docs/design/game-design.md Bagian 11). */
export const DEFAULT_ROUND_SECONDS = 180;

/**
 * Angka yang dicampur ke seed untuk Rng power-up. Tanpa ini, Rng power-up memakai seed
 * yang sama persis dengan Rng peta, sehingga kedua urutan angka acaknya identik dan isi
 * kardus ikut berpola sama dengan tata letak kardus.
 */
const POWER_UP_SEED_SALT = 0x5bd1e995;
/** Sama seperti POWER_UP_SEED_SALT, untuk Rng isi amplop kardus di mode THR. */
const ENVELOPE_SEED_SALT = 0x1b873593;

/** Twist bawaan kalau MatchConfig tidak mengisi `rules`: semua menyala. */
export const DEFAULT_RULES: RoundRules = { pocong: true, spectatorThrows: true, arenaHazards: true };

/**
 * Pengaturan satu ronde.
 * - map: konfigurasi peta (ukuran, kepadatan kardus).
 * - playerCount: jumlah pemain, 1 sampai jumlah titik muncul (8).
 * - roundSeconds: durasi ronde. Tidak diisi = DEFAULT_ROUND_SECONDS.
 * - rules: twist yang menyala. Tidak diisi = DEFAULT_RULES.
 * - powerUpDropChance: peluang kardus berisi power-up, 0 sampai 1. Tidak diisi =
 *   POWER_UP_DROP_CHANCE (0,3).
 * - mode: mode permainan. Tidak diisi = "survival" (Bertahan Hidup).
 */
export interface MatchConfig {
  map: MapConfig;
  playerCount: number;
  roundSeconds?: number;
  rules?: RoundRules;
  powerUpDropChance?: number;
  mode?: GameMode;
}

/**
 * Membuat state awal ronde: peta dari seed, isi kardus, lalu pemain di titik muncul
 * masing-masing, tepat di tengah petak, menghadap ke bawah, dengan statistik awal.
 * Di mode THR, kardus juga diisi amplop dan twist pocong selalu dimatikan (keputusan
 * v0.4 6A), apa pun isi `rules`.
 *
 * Dipanggil dari: tampilan web saat ronde dimulai.
 * Melempar Error kalau jumlah pemain atau durasi tidak valid.
 */
export function createMatch(config: MatchConfig, seed: number): GameState {
  const map = generateMap(config.map, seed);
  const { playerCount } = config;
  if (!Number.isInteger(playerCount) || playerCount < 1 || playerCount > map.spawns.length) {
    throw new Error(`playerCount must be between 1 and ${map.spawns.length}, got ${playerCount}`);
  }

  const roundSeconds = config.roundSeconds ?? DEFAULT_ROUND_SECONDS;
  if (!Number.isInteger(roundSeconds) || roundSeconds < 1) {
    throw new Error(`roundSeconds must be a positive integer, got ${roundSeconds}`);
  }

  const dropChance = config.powerUpDropChance ?? POWER_UP_DROP_CHANCE;
  if (!(dropChance >= 0 && dropChance <= 1)) {
    throw new Error(`powerUpDropChance must be between 0 and 1, got ${dropChance}`);
  }

  const speed = tilesPerSecondToUnitsPerTick(BASE_SPEED_TILES_PER_SECOND);
  if (speed >= HALF_TILE_UNITS) {
    // movePlayer mengandalkan pemain tidak bisa melompati titik tengah petak dalam satu tick.
    throw new Error(`Speed ${speed} units/tick must stay below half a tile`);
  }

  const players: PlayerState[] = map.spawns.slice(0, playerCount).map((spawn, index) => ({
    id: index,
    x: tileCenterUnits(spawn.x),
    y: tileCenterUnits(spawn.y),
    facing: "down",
    speed,
    status: "alive",
    riseTicks: 0,
    cabeCooldownTicks: 0,
    bombCapacity: BASE_BOMB_CAPACITY,
    bombRange: BASE_BOMB_RANGE,
    canKick: false,
    envelopes: 0,
    invulnerableTicks: 0,
  }));

  const mode = config.mode ?? "survival";
  const baseRules = config.rules ?? DEFAULT_RULES;
  const rules: RoundRules = mode === "thr" ? { ...baseRules, pocong: false } : baseRules;
  const hiddenPowerUps = rollHiddenPowerUps(map, new Rng(seed ^ POWER_UP_SEED_SALT), dropChance);
  return {
    tick: 0,
    map,
    players,
    bombs: [],
    flames: [],
    nextBombId: 1,
    powerUps: [],
    hiddenPowerUps,
    timeLimitTicks: roundSeconds * TICKS_PER_SECOND,
    phase: "playing",
    result: null,
    rules,
    incomingThrows: [],
    nextThrowTick: null,
    throwCount: 0,
    throwSeed: seed,
    hazard: rules.arenaHazards ? createHazard(map.id, seed) : null,
    mode,
    envelopes: [],
    hiddenEnvelopes:
      mode === "thr" ? rollHiddenEnvelopes(map, hiddenPowerUps, new Rng(seed ^ ENVELOPE_SEED_SALT)) : [],
  };
}

/**
 * Memajukan game tepat satu tick (1/60 detik).
 *
 * Dipanggil dari: game loop di tampilan web (nanti juga dari server), 60 kali per detik.
 * Input: state sekarang dan input setiap pemain. inputs[i] untuk players[i]; pemain
 * tanpa input dianggap diam.
 * Output: state baru dan event yang terjadi. State lama tidak diubah, jadi tampilan bisa
 * menyimpan keduanya untuk interpolasi, dan test bisa membandingkan sebelum dan sesudah.
 *
 * Urutan dalam satu tick:
 * 0. Hitungan mundur pemain yang sudah kalah: gosong -> bangkit jadi pocong, jeda cabe
 *    rawit pocong berkurang (pocong.ts). Di mode THR: gosong -> muncul kembali, waktu kebal
 *    berkurang (thr.ts). Lalu jadwal bahaya arena maju (hazards.ts).
 * 1. Pemain hidup dan pocong bergerak (mercon menghalangi; di air pasang setengah
 *    kecepatan). Lalu pemain bersandal jepit yang tertahan mercon menendangnya (kick.ts).
 * 2. Efek bahaya: mercon di air melempem, motor menyalakan api dan menabrak kardus.
 *    Lalu mercon yang meluncur maju, mercon dan api dimajukan: sumbu berkurang, ledakan
 *    (termasuk berantai), kardus hancur. Lalu power-up yang kena ledakan hancur dan isi
 *    kardus yang hancur (power-up, amplop) muncul.
 * 3. Mercon baru ditaruh (pocong: cabe rawit). Sesudah langkah 2, supaya mercon baru
 *    memakai sumbu penuh.
 *    Lalu lemparan penonton: yang sudah sampai mendarat jadi mercon, dan lemparan baru
 *    dimulai kalau jadwalnya tiba (throws.ts).
 * 4. Pemain hidup yang berdiri di petak berapi jadi gosong. Pocong dan pemain yang masih
 *    kebal tidak bisa gosong. Di mode THR, separuh amplopnya tumpah.
 * 5. Pemain yang masih hidup mengambil power-up dan amplop di petaknya.
 * 6. Cek akhir ronde.
 *
 * Setelah ronde berakhir (phase "ended"), hanya langkah 2 yang berjalan.
 */
export function tick(state: GameState, inputs: readonly PlayerInput[]): TickResult {
  if (state.phase === "ended") {
    return tickAfterRoundEnd(state);
  }

  const events: GameEvent[] = [];
  const inputFor = (index: number): PlayerInput => inputs[index] ?? NO_INPUT;

  // Langkah 0.
  const timedPlayers = state.players.map((player) => advanceTimers(state, player, events));
  const nextTick = state.tick + 1;
  const hazardUpdate = updateHazard(state.hazard, state.map, nextTick);
  const hazard = hazardUpdate.hazard;
  events.push(...hazardUpdate.events);

  // Langkah 1.
  const bombTiles = bombTileIndices(state.map.width, state.bombs);
  const movedPlayers = timedPlayers.map((player, index) =>
    canAct(player)
      ? moveWithTide(player, inputFor(index).move, state.map, bombTiles, hazard, nextTick)
      : player,
  );
  const kicks = applyKicks(
    state.map,
    movedPlayers,
    state.players.map((_, index) => inputFor(index)),
    state.bombs,
    state.powerUps,
  );
  events.push(...kicks.events);

  // Langkah 2.
  const fizzled = fizzleFloodedBombs(hazard, state.map, kicks.bombs, nextTick);
  const motorcade = applyMotorcade(hazard, state.map, state.flames, nextTick);
  events.push(...fizzled.events, ...motorcade.events);
  const world = advanceWorld(
    { ...state, map: motorcade.map, bombs: fizzled.bombs, flames: motorcade.flames },
    movedPlayers,
    motorcade.destroyedCrates,
  );
  events.push(...world.events);

  // Langkah 3.
  const bombs = [...world.bombs];
  let nextBombId = state.nextBombId;
  const placedPlayers = movedPlayers.map((player, index) => {
    if (!inputFor(index).placeBomb) {
      return player;
    }
    const bomb = tryPlaceBomb(player, bombs, nextBombId);
    if (bomb === null) {
      return player;
    }
    bombs.push(bomb);
    nextBombId++;
    events.push({ type: "bombPlaced", bombId: bomb.id, kind: bomb.kind, tileX: bomb.tileX, tileY: bomb.tileY });
    return bomb.kind === "cabeRawit" ? { ...player, cabeCooldownTicks: CABE_RAWIT_COOLDOWN_TICKS } : player;
  });

  const throws = updateThrows({ ...state, nextBombId }, bombs, nextTick);
  events.push(...throws.events);

  // Langkah 4.
  let floorEnvelopes = world.envelopes;
  const burnedPlayers = placedPlayers.map((player) => {
    if (!isAlive(player) || player.invulnerableTicks > 0 || !isInFlames(player, world.flames)) {
      return player;
    }
    events.push({ type: "playerBurned", playerId: player.id });
    if (state.mode !== "thr") {
      return burnPlayer(player);
    }
    const burn = burnAndSpill(player, world.map, floorEnvelopes);
    floorEnvelopes = burn.envelopes;
    events.push(...burn.events);
    return burn.player;
  });

  // Langkah 5.
  const collected = collectPowerUps(burnedPlayers, world.powerUps);
  events.push(...collected.events);
  const pickedUp = collectEnvelopes(collected.players, floorEnvelopes);
  events.push(...pickedUp.events);

  // Langkah 6.
  const result = checkRoundEnd(pickedUp.players, nextTick, state.timeLimitTicks, state.mode);
  if (result !== null) {
    events.push({ type: "roundEnded", result });
  }

  return {
    state: {
      ...state,
      tick: nextTick,
      map: world.map,
      players: pickedUp.players,
      bombs: throws.bombs,
      flames: world.flames,
      nextBombId: throws.nextBombId,
      powerUps: collected.powerUps,
      hiddenPowerUps: world.hiddenPowerUps,
      envelopes: pickedUp.envelopes,
      hiddenEnvelopes: world.hiddenEnvelopes,
      phase: result === null ? "playing" : "ended",
      result,
      // Lemparan yang masih terbang saat ronde selesai dibatalkan.
      incomingThrows: result === null ? throws.incomingThrows : [],
      nextThrowTick: throws.nextThrowTick,
      throwCount: throws.throwCount,
      // Bahaya yang sedang berjalan saat ronde selesai dihentikan (lampu menyala lagi,
      // air surut), supaya layar hasil tidak tertutup gelap atau air.
      hazard: result === null || hazard === null ? hazard : { ...hazard, current: null },
    },
    events,
  };
}

/**
 * Langkah 0 untuk satu pemain: hitung mundur sesuai mode. Event pocongRose atau
 * playerRespawned ditambahkan ke `events`.
 */
function advanceTimers(state: GameState, player: PlayerState, events: GameEvent[]): PlayerState {
  if (state.mode === "thr") {
    const timer = advanceRespawnTimer(player, state.map.spawns[player.id]);
    if (timer.respawned) {
      events.push({ type: "playerRespawned", playerId: player.id });
    }
    return timer.player;
  }
  const timer = advancePocongTimers(player, state.rules);
  if (timer.rose) {
    events.push({ type: "pocongRose", playerId: player.id });
  }
  return timer.player;
}

/**
 * Menggerakkan pemain, dengan kecepatan setengah kalau barisnya tergenang air pasang.
 * Kecepatan asli dikembalikan setelah bergerak, karena air hanya memperlambat selama
 * pemain berada di dalamnya.
 */
function moveWithTide(
  player: PlayerState,
  move: PlayerInput["move"],
  map: GameMap,
  bombTiles: ReadonlySet<number>,
  hazard: HazardState | null,
  tickNumber: number,
): PlayerState {
  if (!isRowFlooded(hazard, map, tickNumber, unitsToTile(player.y))) {
    return movePlayer(player, move, map, bombTiles);
  }
  const moved = movePlayer({ ...player, speed: Math.floor(player.speed / 2) }, move, map, bombTiles);
  return { ...moved, speed: player.speed };
}

/**
 * Tick setelah ronde berakhir: mercon, api, kardus, dan power-up tetap berjalan supaya
 * arena tidak membeku di belakang layar hasil. Pemain tidak diproses sama sekali, jadi
 * hasil yang sudah dikunci tidak bisa berubah.
 */
function tickAfterRoundEnd(state: GameState): TickResult {
  const world = advanceWorld(state, state.players);
  return {
    state: {
      ...state,
      tick: state.tick + 1,
      map: world.map,
      bombs: world.bombs,
      flames: world.flames,
      powerUps: world.powerUps,
      hiddenPowerUps: world.hiddenPowerUps,
      envelopes: world.envelopes,
      hiddenEnvelopes: world.hiddenEnvelopes,
    },
    events: world.events,
  };
}

/** Bagian state yang berubah di langkah 2 (semua kecuali pemain). */
interface WorldUpdate {
  map: GameMap;
  bombs: BombState[];
  flames: FlameState[];
  powerUps: PowerUpState[];
  hiddenPowerUps: PowerUpState[];
  envelopes: EnvelopeState[];
  hiddenEnvelopes: EnvelopeState[];
  events: GameEvent[];
}

/**
 * Langkah 2 dari tick: mercon yang meluncur, mercon dan api, lalu power-up yang
 * terpengaruh ledakan dan amplop yang keluar dari kardus. Dipakai bersama oleh tick() dan tickAfterRoundEnd().
 * `players` adalah posisi pemain yang menghalangi mercon meluncur (sesudah bergerak).
 * `hazardCrates` adalah kardus yang sudah dihancurkan bahaya di tick ini (motor), supaya
 * isinya ikut muncul.
 */
function advanceWorld(
  state: GameState,
  players: readonly PlayerState[],
  hazardCrates: readonly TilePos[] = [],
): WorldUpdate {
  const slidBombs = slideBombs(state.map, state.bombs, players, state.powerUps);
  const bombUpdate = updateBombs(state.map, slidBombs, state.flames);
  const destroyedCrates = [...hazardCrates, ...bombUpdate.destroyedCrates];
  const powerUpUpdate = updatePowerUps(
    state.powerUps,
    state.hiddenPowerUps,
    bombUpdate.blastTiles,
    destroyedCrates,
  );
  const envelopeUpdate = revealEnvelopes(state.envelopes, state.hiddenEnvelopes, destroyedCrates);
  return {
    map: bombUpdate.map,
    bombs: bombUpdate.bombs,
    flames: bombUpdate.flames,
    powerUps: powerUpUpdate.powerUps,
    hiddenPowerUps: powerUpUpdate.hiddenPowerUps,
    envelopes: envelopeUpdate.envelopes,
    hiddenEnvelopes: envelopeUpdate.hiddenEnvelopes,
    events: [...bombUpdate.events, ...powerUpUpdate.events, ...envelopeUpdate.events],
  };
}

/**
 * Menentukan apakah ronde berakhir di tick ini, dan hasilnya.
 *
 * Input: pemain setelah langkah gosong, nomor tick baru, batas waktu, dan mode. Yang
 * dihitung hidup hanya status "alive"; pemain gosong dan pocong sudah kalah.
 * Output: hasil ronde, atau null kalau ronde masih berjalan.
 *
 * Mode THR hanya berakhir saat waktu habis, karena pemain yang gosong muncul kembali.
 * Pemenangnya ditentukan envelopeResult() di thr.ts.
 *
 * Aturan (docs/design/game-design.md Bagian 4.6), diperiksa berurutan:
 * 1. Ronde berisi 2 pemain atau lebih dan tinggal 1 yang hidup -> dia menang.
 * 2. Tidak ada yang hidup -> seri (semua yang tersisa gosong di tick yang sama).
 * 3. Waktu habis -> semua yang masih hidup seri.
 *
 * Ronde 1 pemain (untuk mencoba sendiri) tidak punya pemenang: berakhir saat pemain itu
 * gosong atau waktu habis. Ronde tanpa pemain hanya ada di test aturan mercon, dan tidak
 * pernah berakhir supaya test itu bisa fokus ke ledakan.
 */
function checkRoundEnd(
  players: readonly PlayerState[],
  tickNumber: number,
  timeLimitTicks: number,
  mode: GameMode,
): RoundResult | null {
  if (players.length === 0) {
    return null;
  }
  if (mode === "thr") {
    return tickNumber >= timeLimitTicks ? envelopeResult(players) : null;
  }
  const alive = players.filter(isAlive);
  const lastStanding = alive[0];
  if (players.length >= 2 && alive.length === 1 && lastStanding !== undefined) {
    return { reason: "lastStanding", winnerId: lastStanding.id };
  }
  if (alive.length === 0) {
    return { reason: "allBurned" };
  }
  if (tickNumber >= timeLimitTicks) {
    return { reason: "timeUp", survivorIds: alive.map((player) => player.id) };
  }
  return null;
}

/** Himpunan indeks petak yang berisi mercon, untuk pengecekan halangan saat bergerak. */
function bombTileIndices(mapWidth: number, bombs: readonly BombState[]): Set<number> {
  return new Set(bombs.map((bomb) => tileIndex(mapWidth, bomb.tileX, bomb.tileY)));
}
