import { blastShapeFor, computeBlastArea, FUSE_TICKS, PLUS_BLAST, tryPlaceBomb } from "../bombs";
import { hazardPhase, motorcadeDanger, TIDE_MAX_ROWS } from "../hazards";
import { predictBlastTile } from "../kick";
import { SPECTATOR_OWNER_ID, THROWN_FUSE_TICKS, THROWN_RANGE } from "../throws";
import { tileIndex, type TilePos } from "../map";
import { Rng } from "../rng";
import { NO_INPUT, type BombState, type GameState, type PlayerInput, type PlayerState } from "../state";
import { TILE_UNITS, tileCenterUnits, unitsToTile } from "../units";
import { computeDangerMap, isSafe, SAFE, type DangerMap } from "./danger";
import { BOT_SETTINGS, type BotDifficulty, type BotSettings } from "./difficulty";
import { countFloorNeighbors, pathTo, searchFrom, type SearchResult } from "./pathfinding";
import { steerAlongPath } from "./steering";

/** Rencana bot saat ini. "hunt" hanya dipakai saat bot sudah jadi pocong. */
type Goal = "none" | "escape" | "powerUp" | "bombSpot" | "wander" | "hunt";

/** Seberapa jauh (langkah) bot mencari tempat menaruh mercon dan tujuan jalan-jalan. */
const ROAM_SEARCH_STEPS = 12;
/** Seberapa jauh bot mencari petak aman saat kabur. */
const ESCAPE_SEARCH_STEPS = 10;
/** Jumlah calon tempat mercon terbaik yang diperiksa jalan kaburnya. */
const MAX_SPOT_CANDIDATES = 8;
/** Kalau sekian tick posisi tidak berubah padahal punya jalur, bot berpikir ulang. */
const STUCK_LIMIT_TICKS = 20;
/** Jarak (petak, Manhattan) musuh yang dianggap "dekat" untuk menghindari lorong buntu. */
const ENEMY_NEAR_DISTANCE = 4;
/** Batas jarak tujuan acak saat jalan-jalan. */
const WANDER_MAX_STEPS = 6;
/** Seberapa jauh (langkah) pocong mencari jalan ke pemain hidup. */
const HUNT_SEARCH_STEPS = 40;
/**
 * Amplop THR lebih menarik dari power-up: bot mau berjalan sekian langkah lebih jauh demi
 * amplop, dan amplop dianggap sekian langkah lebih dekat saat dibandingkan dengan power-up.
 */
const ENVELOPE_EXTRA_STEPS = 4;
/** Id untuk mercon khayalan saat bot menimbang "kalau aku taruh mercon di sini". */
const IMAGINED_BOMB_ID = -1;

/**
 * Satu bot. Bot adalah "keyboard palsu": membaca state, lalu menghasilkan PlayerInput
 * yang bentuknya sama dengan input keyboard. Bot tidak pernah mengubah state.
 *
 * Dibuat oleh tampilan web (nanti juga server) satu per slot bot, dan dibuat ulang setiap
 * ronde. decide() dipanggil sekali per tick, tepat sebelum tick().
 *
 * Memori bot (Rng, jalur, rencana) disimpan di sini, bukan di GameState, karena bukan
 * bagian dari aturan main. Rng-nya ber-seed, jadi seed ronde yang sama dan input manusia
 * yang sama menghasilkan kelakuan bot yang sama persis (keputusan 3A).
 *
 * Bahaya arena: baris yang akan dilewati rombongan motor masuk peta bahaya (jadi bot
 * menyingkir begitu peringatan muncul), dan selama air pasang bot tidak menaruh mercon di
 * baris-baris bawah yang bisa tergenang. Mati lampu tidak memengaruhi bot (keputusan 3A).
 *
 * Cara berpikir (setiap thinkIntervalTicks):
 * 1. Berdiri di petak bahaya -> cari petak aman terdekat yang sempat dicapai, kabur.
 * 2. Musuh di jalur ledakan dan masih ada jalan kabur -> taruh mercon (dengan peluang).
 * 3. Ada power-up atau amplop THR dekat yang bisa dicapai lewat petak aman -> ambil.
 * 4. Ada petak yang kalau dibom mengenai kardus atau musuh -> ke sana, lalu taruh mercon.
 * 5. Tidak ada apa-apa -> jalan-jalan, kadang mendekati musuh.
 * Di antara waktu berpikir, bot hanya mengikuti jalurnya (steerAlongPath).
 *
 * Setelah gosong, bot diam dan melupakan rencananya. Kalau bangkit jadi pocong, cara
 * berpikirnya diganti decideAsPocong(): kejar pemain hidup terdekat, taruh cabe rawit kalau
 * ada yang kena. Di mode THR bot muncul kembali di titik muncul dan berpikir dari awal.
 */
export class Bot {
  readonly playerId: number;
  private readonly settings: BotSettings;
  private readonly rng: Rng;
  private path: TilePos[] = [];
  private goal: Goal = "none";
  private ticksUntilThink = 0;
  private lastX = -1;
  private lastY = -1;
  private stuckTicks = 0;

  /**
   * Input: id pemain yang dikendalikan, tingkat kesulitan, dan seed ronde. Seed dicampur
   * dengan id supaya setiap bot punya urutan angka acak sendiri.
   */
  constructor(playerId: number, difficulty: BotDifficulty, roundSeed: number) {
    if (!Number.isInteger(playerId) || playerId < 0) {
      throw new Error(`Bot playerId must be a non-negative integer, got ${playerId}`);
    }
    this.playerId = playerId;
    this.settings = BOT_SETTINGS[difficulty];
    this.rng = new Rng(roundSeed ^ Math.imul(playerId + 1, 0x9e3779b9));
  }

  /** Input bot untuk tick ini. */
  decide(state: GameState): PlayerInput {
    const me = state.players[this.playerId];
    if (me === undefined) {
      throw new Error(`Bot controls player ${this.playerId}, which does not exist`);
    }
    if (me.status === "burned" || state.phase === "ended") {
      // Jalur lama tidak berlaku lagi: di mode THR bot muncul kembali di tempat lain.
      this.setPlan("none", []);
      this.ticksUntilThink = 0;
      return NO_INPUT;
    }
    if (me.status === "pocong") {
      return this.decideAsPocong(state, me);
    }

    const danger = this.dangerOf(state, state.bombs);
    this.trackStuck(me);
    this.ticksUntilThink--;

    if (this.shouldThinkNow()) {
      this.ticksUntilThink = this.settings.thinkIntervalTicks;
      this.stuckTicks = 0;
      if (!this.rng.chance(this.settings.hesitateChance) && this.think(state, me, danger)) {
        // Diam di tick ini supaya mercon pasti jatuh di petak yang dihitung.
        return { move: null, placeBomb: true };
      }
    }
    return { move: this.followPath(state, me, danger), placeBomb: false };
  }

  /**
   * Input bot yang sudah jadi pocong. Pocong tidak bisa mati, jadi tidak perlu peta bahaya
   * dan tidak perlu jalan kabur: cukup mendekati pemain hidup terdekat, lalu menaruh cabe
   * rawit kalau ada pemain hidup di area ledakannya (dengan peluang attackChance, supaya
   * pocong bot level mudah tidak terlalu ganas).
   */
  private decideAsPocong(state: GameState, me: PlayerState): PlayerInput {
    this.trackStuck(me);
    this.ticksUntilThink--;
    if (this.shouldThinkNow()) {
      this.ticksUntilThink = this.settings.thinkIntervalTicks;
      this.stuckTicks = 0;
      const cabe = tryPlaceBomb(me, state.bombs, IMAGINED_BOMB_ID);
      if (cabe !== null && enemiesInBlast(state, me, cabe).length > 0 && this.rng.chance(this.settings.attackChance)) {
        return { move: null, placeBomb: true };
      }
      this.setPlan("hunt", this.findHuntPath(state, me));
    }
    const step = steerAlongPath(me, this.path);
    this.path = step.remaining;
    return { move: step.direction, placeBomb: false };
  }

  /**
   * Jalur pocong ke petak terdekat dari pemain hidup mana pun. Mercon dianggap tembok,
   * kardus dan dinding sudah ditolak oleh searchFrom. Output: jalur, [] kalau tidak ada
   * pemain hidup yang bisa didekati.
   */
  private findHuntPath(state: GameState, me: PlayerState): TilePos[] {
    const width = state.map.width;
    const enemies = enemiesOf(state, me);
    if (enemies.length === 0) {
      return [];
    }
    const bombTiles = tilesOfBombs(width, state.bombs);
    const reach = searchFrom(state.map, tileOf(me), HUNT_SEARCH_STEPS, (index) => !bombTiles.has(index));
    let best = reach.start;
    let bestDistance = distanceToNearest(reach.start, width, enemies);
    for (const index of reach.order) {
      const distance = distanceToNearest(index, width, enemies);
      if (distance < bestDistance) {
        best = index;
        bestDistance = distance;
      }
    }
    return pathTo(reach, best);
  }

  /**
   * Waktunya berpikir: jadwalnya tiba, baru sampai di tujuan yang butuh tindakan
   * (tempat mercon atau power-up), atau tersangkut.
   */
  private shouldThinkNow(): boolean {
    const arrived = this.path.length === 0 && (this.goal === "bombSpot" || this.goal === "powerUp");
    return this.ticksUntilThink <= 0 || arrived || this.stuckTicks >= STUCK_LIMIT_TICKS;
  }

  /**
   * Menyusun rencana baru (lihat urutan di komentar kelas).
   * Output: true kalau bot menaruh mercon di tick ini.
   */
  private think(state: GameState, me: PlayerState, danger: DangerMap): boolean {
    const myTile = tileOf(me);
    if (!isSafe(danger, tileIndex(state.map.width, myTile.x, myTile.y))) {
      this.setPlan("escape", this.findEscape(state, me, danger, state.bombs) ?? []);
      return false;
    }

    const canPlace = tryPlaceBomb(me, state.bombs, IMAGINED_BOMB_ID) !== null && !inTideZone(state, myTile.y);
    if (canPlace && this.wantsToAttack(state, me)) {
      const escape = this.escapeAfterPlacing(state, me);
      if (escape !== null) {
        this.setPlan("escape", escape);
        return true;
      }
    }

    const safeArea = this.searchSafeArea(state, me, danger);
    const powerUpPath = this.findPickup(state, safeArea);
    if (powerUpPath !== null) {
      this.setPlan("powerUp", powerUpPath);
      return false;
    }

    if (canPlace) {
      const spot = this.findBombSpot(state, me, safeArea);
      if (spot !== null && spot.path.length === 0) {
        this.setPlan("escape", spot.escape);
        return true;
      }
      if (spot !== null) {
        this.setPlan("bombSpot", spot.path);
        return false;
      }
    }

    this.setPlan("wander", this.findWanderPath(state, me, safeArea));
    return false;
  }

  private setPlan(goal: Goal, path: TilePos[]): void {
    this.goal = goal;
    this.path = path;
  }

  /**
   * Mengikuti jalur satu tick. Saat sedang tidak kabur, bot berhenti di depan petak yang
   * mulai berbahaya (misalnya ada mercon baru) dan menunggu waktu berpikir berikutnya,
   * daripada berjalan masuk ke jalur ledakan.
   */
  private followPath(state: GameState, me: PlayerState, danger: DangerMap): PlayerInput["move"] {
    const step = steerAlongPath(me, this.path);
    this.path = step.remaining;
    const next = step.remaining[0];
    if (next === undefined || step.direction === null) {
      return null;
    }
    const myTile = tileOf(me);
    const hereIsSafe = isSafe(danger, tileIndex(state.map.width, myTile.x, myTile.y));
    const nextIsSafe = isSafe(danger, tileIndex(state.map.width, next.x, next.y));
    if (this.goal !== "escape" && hereIsSafe && !nextIsSafe) {
      return null;
    }
    return step.direction;
  }

  /** Menghitung tick berturut-turut posisi bot tidak berubah padahal ia punya jalur. */
  private trackStuck(me: PlayerState): void {
    const notMoving = me.x === this.lastX && me.y === this.lastY;
    this.stuckTicks = this.path.length > 0 && notMoving ? this.stuckTicks + 1 : 0;
    this.lastX = me.x;
    this.lastY = me.y;
  }

  /**
   * Peta bahaya dari daftar mercon (bisa termasuk mercon khayalan). Mercon yang sedang
   * meluncur dihitung di petak tempat ia diperkirakan meledak (predictBlastTile), bukan
   * di petaknya sekarang, supaya bot tidak kabur ke arah luncuran mercon.
   *
   * Lemparan penonton yang masih terbang ikut dihitung sebagai mercon di petak tujuannya,
   * dengan sumbu = sisa waktu terbang + sumbu mercon lemparan. Jadi bot sudah menyingkir
   * begitu petaknya ditandai, tidak menunggu mercon mendarat.
   */
  private dangerOf(state: GameState, bombs: readonly BombState[]): DangerMap {
    const blockers = { bombs, players: state.players, powerUps: state.powerUps };
    const incoming = state.incomingThrows.map((throwing): BombState => ({
      id: IMAGINED_BOMB_ID,
      ownerId: SPECTATOR_OWNER_ID,
      kind: "mercon",
      tileX: throwing.tileX,
      tileY: throwing.tileY,
      fuseTicks: throwing.landTick - state.tick + THROWN_FUSE_TICKS,
      range: THROWN_RANGE,
      ...PLUS_BLAST,
      slide: null,
      slideTicks: 0,
    }));
    const predicted = [...bombs, ...incoming].map((bomb) => {
      if (bomb.slide === null) {
        return bomb;
      }
      const tile = predictBlastTile(state.map, bomb, blockers);
      return { ...bomb, tileX: tile.x, tileY: tile.y };
    });
    const danger = computeDangerMap(state.map, predicted, state.flames, this.settings.understandsChains);
    for (const tile of motorcadeDanger(state.hazard, state.map, state.tick)) {
      const current = danger.ticksUntilFire[tile.index] ?? SAFE;
      danger.ticksUntilFire[tile.index] = Math.min(current, tile.ticksUntilFire);
    }
    return danger;
  }

  /**
   * Mencari jalan ke petak aman terdekat.
   *
   * Petak berbahaya boleh dilewati asal sempat ditinggalkan sebelum terbakar. Contoh:
   * kecepatan 80 unit/tick -> 15 tick per petak. Petak yang dicapai di langkah ke-2 harus
   * terbakar lebih lambat dari (2 + 1) x 15 + cadangan tick. Kalau tidak, petak itu
   * dianggap tembok.
   *
   * Kalau ada beberapa petak aman sama dekatnya, dipilih acak (Rng ber-seed).
   * Output: jalur, atau null kalau tidak ada jalan kabur.
   */
  private findEscape(
    state: GameState,
    runner: PlayerState,
    danger: DangerMap,
    bombs: readonly BombState[],
    marginTicks = this.settings.safetyMarginTicks,
  ): TilePos[] | null {
    const bombTiles = tilesOfBombs(state.map.width, bombs);
    // Di zona air pasang bot bisa berjalan setengah kecepatan, jadi hitungannya dibuat aman.
    const speed = inTideZone(state, tileOf(runner).y) ? runner.speed / 2 : runner.speed;
    const ticksPerTile = Math.ceil(TILE_UNITS / speed);
    const result = searchFrom(state.map, tileOf(runner), ESCAPE_SEARCH_STEPS, (index, steps) => {
      if (bombTiles.has(index)) {
        return false;
      }
      const fireIn = danger.ticksUntilFire[index] ?? SAFE;
      return fireIn > (steps + 1) * ticksPerTile + marginTicks;
    });

    const safeTiles = result.order.filter((index) => isSafe(danger, index) && !bombTiles.has(index));
    const nearest = safeTiles[0];
    if (nearest === undefined) {
      return null;
    }
    const nearestDistance = result.distance[nearest];
    const ties = safeTiles.filter((index) => result.distance[index] === nearestDistance);
    const chosen = ties[this.rng.nextInt(ties.length)] ?? nearest;
    return pathTo(result, chosen);
  }

  /**
   * "Kalau aku taruh mercon di petakku sekarang, apakah aku masih bisa kabur?"
   * Mercon khayalan ditambahkan, peta bahaya dihitung ulang, lalu jalan kabur dicari.
   */
  private escapeAfterPlacing(state: GameState, me: PlayerState): TilePos[] | null {
    const bombs = [...state.bombs, imaginedBomb(me)];
    return this.findEscape(state, me, this.dangerOf(state, bombs), bombs);
  }

  /** Petak-petak aman yang bisa dicapai tanpa melewati bahaya sama sekali. */
  private searchSafeArea(state: GameState, me: PlayerState, danger: DangerMap): SearchResult {
    const bombTiles = tilesOfBombs(state.map.width, state.bombs);
    return searchFrom(
      state.map,
      tileOf(me),
      ROAM_SEARCH_STEPS,
      (index) => !bombTiles.has(index) && isSafe(danger, index),
    );
  }

  /**
   * Apakah bot mau menyerang sekarang: ada musuh hidup di area ledakan mercon yang akan
   * ditaruh di petaknya.
   *
   * Level susah (lookahead) selalu menyerang musuh yang tidak punya jalan kabur, misalnya
   * yang terjebak di lorong buntu. Selain itu, menyerang dengan peluang attackChance.
   */
  private wantsToAttack(state: GameState, me: PlayerState): boolean {
    const bomb = imaginedBomb(me);
    const targets = enemiesInBlast(state, me, bomb);
    if (targets.length === 0) {
      return false;
    }
    if (this.settings.lookahead && targets.some((enemy) => this.isTrapped(state, enemy, bomb))) {
      return true;
    }
    return this.rng.chance(this.settings.attackChance);
  }

  /**
   * Lookahead: apakah musuh tidak punya jalan kabur kalau mercon ini ditaruh. Dinilai
   * seolah musuh bermain sempurna (sadar berantai, tanpa cadangan waktu), supaya bot
   * tidak membuang mercon pada musuh yang sebenarnya masih bisa lolos.
   */
  private isTrapped(state: GameState, enemy: PlayerState, bomb: BombState): boolean {
    const bombs = [...state.bombs, bomb];
    const danger = computeDangerMap(state.map, bombs, state.flames, true);
    const tile = tileOf(enemy);
    if (isSafe(danger, tileIndex(state.map.width, tile.x, tile.y))) {
      return false;
    }
    return this.findEscape(state, enemy, danger, bombs, 0) === null;
  }

  /**
   * Jalur ke barang terdekat yang layak diambil, atau null.
   * - Power-up: dalam jangkauan powerUpSearchSteps.
   * - Amplop THR: dalam jangkauan powerUpSearchSteps + ENVELOPE_EXTRA_STEPS, dan jaraknya
   *   dikurangi ENVELOPE_EXTRA_STEPS saat dibandingkan. Contoh bot normal (8 langkah):
   *   power-up 5 langkah vs amplop 8 langkah (dinilai 4) -> amplop yang dikejar.
   */
  private findPickup(state: GameState, safeArea: SearchResult): TilePos[] | null {
    const width = state.map.width;
    const targets = [
      ...state.powerUps.map((powerUp) => ({ index: tileIndex(width, powerUp.tileX, powerUp.tileY), bonus: 0 })),
      ...state.envelopes.map((envelope) => ({
        index: tileIndex(width, envelope.tileX, envelope.tileY),
        bonus: ENVELOPE_EXTRA_STEPS,
      })),
    ];
    let best: number | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const target of targets) {
      const distance = safeArea.distance[target.index] ?? -1;
      const inRange = distance > 0 && distance <= this.settings.powerUpSearchSteps + target.bonus;
      if (inRange && distance - target.bonus < bestScore) {
        best = target.index;
        bestScore = distance - target.bonus;
      }
    }
    return best === null ? null : pathTo(safeArea, best);
  }

  /**
   * Mencari petak terbaik untuk menaruh mercon.
   *
   * Nilai petak = kardus yang akan hancur (yang belum terkena mercon lain) + musuh di
   * jalur ledakan (berbobot attackChance x 3). Biaya = jarak - 2 x nilai + sedikit acak,
   * jadi petak yang sedikit lebih jauh tapi mengenai 2 kardus bisa mengalahkan petak dekat
   * yang mengenai 1 kardus. Calon termurah diperiksa satu per satu sampai ada yang masih
   * punya jalan kabur setelah mercon ditaruh di sana.
   *
   * Output: jalur ke petak itu ([] kalau bot sudah di sana) dan jalan kabur dari sana.
   */
  private findBombSpot(
    state: GameState,
    me: PlayerState,
    safeArea: SearchResult,
  ): { path: TilePos[]; escape: TilePos[] } | null {
    const doomedCrates = cratesAlreadyTargeted(state);
    const candidates: { index: number; cost: number }[] = [];
    for (const index of safeArea.order) {
      if (this.settings.lookahead && isRiskyDeadEnd(state, me, index)) {
        continue;
      }
      if (inTideZone(state, Math.floor(index / state.map.width))) {
        continue;
      }
      const score = this.spotScore(state, me, index, doomedCrates);
      if (score > 0) {
        const distance = safeArea.distance[index] ?? 0;
        candidates.push({ index, cost: distance - 2 * score + this.rng.nextFloat() * 1.5 });
      }
    }
    candidates.sort((a, b) => a.cost - b.cost);

    for (const candidate of candidates.slice(0, MAX_SPOT_CANDIDATES)) {
      const there = atTile(me, candidate.index, state.map.width);
      const escape = this.escapeAfterPlacing(state, there);
      if (escape !== null) {
        return { path: pathTo(safeArea, candidate.index), escape };
      }
    }
    return null;
  }

  /** Nilai menaruh mercon di petak `index` (lihat findBombSpot). */
  private spotScore(
    state: GameState,
    me: PlayerState,
    index: number,
    doomedCrates: ReadonlySet<number>,
  ): number {
    const width = state.map.width;
    const blast = computeBlastArea(state.map, imaginedBomb(atTile(me, index, width)));
    const crates = blast.crateTiles.filter(
      (tile) => !doomedCrates.has(tileIndex(width, tile.x, tile.y)),
    ).length;
    const flameSet = new Set(blast.flameTiles.map((tile) => tileIndex(width, tile.x, tile.y)));
    const enemies = enemiesOf(state, me).filter((enemy) => {
      const tile = tileOf(enemy);
      return flameSet.has(tileIndex(width, tile.x, tile.y));
    }).length;
    return crates + enemies * this.settings.attackChance * 3;
  }

  /**
   * Tujuan saat tidak ada pekerjaan: separuh waktu mendekati musuh terdekat, separuh lagi
   * petak acak di sekitar. Output: jalur, bisa [] kalau tidak ada tempat untuk dituju.
   */
  private findWanderPath(state: GameState, me: PlayerState, safeArea: SearchResult): TilePos[] {
    const width = state.map.width;
    const choices = safeArea.order.filter((index) => {
      const distance = safeArea.distance[index] ?? 0;
      const tooRisky = this.settings.lookahead && isRiskyDeadEnd(state, me, index);
      return distance >= 1 && distance <= ROAM_SEARCH_STEPS && !tooRisky;
    });
    if (choices.length === 0) {
      return [];
    }

    const enemies = enemiesOf(state, me);
    if (enemies.length > 0 && this.rng.chance(0.5)) {
      let best = choices[0] ?? safeArea.start;
      let bestDistance = Number.POSITIVE_INFINITY;
      for (const index of choices) {
        const distance = distanceToNearest(index, width, enemies);
        if (distance < bestDistance) {
          best = index;
          bestDistance = distance;
        }
      }
      return pathTo(safeArea, best);
    }

    const nearby = choices.filter((index) => (safeArea.distance[index] ?? 0) <= WANDER_MAX_STEPS);
    const pool = nearby.length > 0 ? nearby : choices;
    const target = pool[this.rng.nextInt(pool.length)] ?? safeArea.start;
    return pathTo(safeArea, target);
  }
}

/** Petak tempat titik tengah pemain berada. */
function tileOf(player: PlayerState): TilePos {
  return { x: unitsToTile(player.x), y: unitsToTile(player.y) };
}

/** Salinan pemain yang dipindah ke tengah petak lain, untuk perhitungan "seandainya". */
function atTile(player: PlayerState, index: number, width: number): PlayerState {
  return {
    ...player,
    x: tileCenterUnits(index % width),
    y: tileCenterUnits(Math.floor(index / width)),
  };
}

/** Mercon khayalan di petak pemain, dengan jangkauan, bentuk, dan sumbu yang akan dipakai. */
function imaginedBomb(player: PlayerState): BombState {
  const tile = tileOf(player);
  return {
    id: IMAGINED_BOMB_ID,
    ownerId: player.id,
    kind: "mercon",
    tileX: tile.x,
    tileY: tile.y,
    fuseTicks: FUSE_TICKS,
    range: player.bombRange,
    ...blastShapeFor(player),
    slide: null,
    slideTicks: 0,
  };
}

function tilesOfBombs(width: number, bombs: readonly BombState[]): Set<number> {
  return new Set(bombs.map((bomb) => tileIndex(width, bomb.tileX, bomb.tileY)));
}

/**
 * Pemain hidup selain bot ini. Pocong dan pemain gosong bukan sasaran: mereka tidak bisa
 * mati lagi. Pemain THR yang baru muncul kembali juga bukan sasaran selama masih kebal.
 */
function enemiesOf(state: GameState, me: PlayerState): PlayerState[] {
  return state.players.filter(
    (player) => player.status === "alive" && player.invulnerableTicks === 0 && player.id !== me.id,
  );
}

/** Musuh hidup yang berdiri di area ledakan `bomb`. */
function enemiesInBlast(state: GameState, me: PlayerState, bomb: BombState): PlayerState[] {
  const width = state.map.width;
  const blast = new Set(computeBlastArea(state.map, bomb).flameTiles.map((tile) => tileIndex(width, tile.x, tile.y)));
  return enemiesOf(state, me).filter((enemy) => {
    const tile = tileOf(enemy);
    return blast.has(tileIndex(width, tile.x, tile.y));
  });
}

/** Kardus yang sudah akan hancur oleh mercon yang ada, supaya tidak dibom dua kali. */
function cratesAlreadyTargeted(state: GameState): Set<number> {
  const doomed = new Set<number>();
  for (const bomb of state.bombs) {
    for (const tile of computeBlastArea(state.map, bomb).crateTiles) {
      doomed.add(tileIndex(state.map.width, tile.x, tile.y));
    }
  }
  return doomed;
}

/**
 * Lookahead: ujung lorong buntu (hanya satu tetangga lantai) dengan musuh dalam jarak
 * ENEMY_NEAR_DISTANCE. Berdiri di sana gampang dikurung mercon musuh.
 */
function isRiskyDeadEnd(state: GameState, me: PlayerState, index: number): boolean {
  if (countFloorNeighbors(state.map, index) > 1) {
    return false;
  }
  return distanceToNearest(index, state.map.width, enemiesOf(state, me)) <= ENEMY_NEAR_DISTANCE;
}

/** Jarak Manhattan (petak) dari petak `index` ke musuh terdekat. */
function distanceToNearest(index: number, width: number, enemies: readonly PlayerState[]): number {
  const x = index % width;
  const y = Math.floor(index / width);
  let nearest = Number.POSITIVE_INFINITY;
  for (const enemy of enemies) {
    const tile = tileOf(enemy);
    nearest = Math.min(nearest, Math.abs(tile.x - x) + Math.abs(tile.y - y));
  }
  return nearest;
}

/**
 * true kalau air pasang sedang berjalan (peringatan atau aktif) dan baris `tileY` termasuk
 * baris bawah yang bisa tergenang. Mercon yang ditaruh di sana bisa melempem, dan pemain
 * di sana bisa melambat.
 */
function inTideZone(state: GameState, tileY: number): boolean {
  const hazard = state.hazard;
  if (hazard === null || hazard.kind !== "tide" || hazardPhase(hazard, state.tick) === null) {
    return false;
  }
  return tileY >= state.map.height - 1 - TIDE_MAX_ROWS && tileY < state.map.height - 1;
}
