import { getTile, type GameMap, type TilePos } from "./map";
import type { BombState, Direction, GameEvent, PlayerInput, PlayerState, PowerUpState } from "./state";
import { tileCenterUnits, unitsToTile } from "./units";

// Tendang mercon dengan Sandal Jepit (docs/design/game-design.md Bagian 3 dan 7, keputusan
// v0.3 3A). Mercon tetap selalu berada di satu petak utuh: saat meluncur, ia pindah satu
// petak setiap SLIDE_TICKS_PER_TILE tick. Tampilan yang menghaluskan geraknya. Dengan
// begitu aturan ledakan, tabrakan, dan peta bahaya bot tidak perlu tahu posisi pecahan.

/** Tick per petak saat mercon meluncur: 6 tick = 10 petak/detik, lebih cepat dari pemain tercepat (7). */
export const SLIDE_TICKS_PER_TILE = 6;

/** Langkah satu petak untuk setiap arah. */
const DIRECTION_STEP: Readonly<Record<Direction, TilePos>> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/** Benda-benda yang menghentikan mercon meluncur, selain tembok dan kardus. */
export interface SlideBlockers {
  bombs: readonly BombState[];
  players: readonly PlayerState[];
  powerUps: readonly PowerUpState[];
}

/** Hasil langkah tendang dalam satu tick. */
export interface KickResult {
  bombs: BombState[];
  events: GameEvent[];
}

/**
 * Memeriksa setiap pemain apakah sedang menendang mercon, dan memulai luncurannya.
 *
 * Pemain menendang kalau semua ini benar:
 * 1. Masih hidup dan punya Sandal Jepit (pocong tidak bisa menendang).
 * 2. Menekan arah gerak, dan berdiri tepat di tengah petak (artinya ia tertahan, tidak
 *    bisa maju lagi).
 * 3. Petak di depannya, ke arah yang ditekan, berisi mercon yang sedang diam.
 * 4. Petak sesudah mercon itu kosong, jadi mercon punya tempat untuk meluncur.
 *
 * Mercon yang ditendang langsung pindah satu petak dan mulai meluncur. Satu mercon hanya
 * bisa ditendang satu pemain per tick (pemain dengan id terkecil).
 *
 * Dipanggil dari: tick() di match.ts, setelah pemain bergerak dan sebelum mercon
 * dimajukan.
 */
export function applyKicks(
  map: GameMap,
  players: readonly PlayerState[],
  inputs: readonly PlayerInput[],
  bombs: readonly BombState[],
  powerUps: readonly PowerUpState[],
): KickResult {
  let current = [...bombs];
  const events: GameEvent[] = [];
  players.forEach((player, index) => {
    const direction = inputs[index]?.move ?? null;
    if (direction === null || !isReadyToKick(player)) {
      return;
    }
    const step = DIRECTION_STEP[direction];
    const bombX = unitsToTile(player.x) + step.x;
    const bombY = unitsToTile(player.y) + step.y;
    const target = current.find((bomb) => bomb.tileX === bombX && bomb.tileY === bombY && bomb.slide === null);
    if (target === undefined) {
      return;
    }
    const blockers = { bombs: current, players, powerUps };
    if (isSlideBlocked(map, bombX + step.x, bombY + step.y, blockers)) {
      return;
    }
    const kicked: BombState = {
      ...target,
      tileX: bombX + step.x,
      tileY: bombY + step.y,
      slide: direction,
      slideTicks: SLIDE_TICKS_PER_TILE,
    };
    current = current.map((bomb) => (bomb.id === target.id ? kicked : bomb));
    events.push({ type: "bombKicked", bombId: target.id, playerId: player.id, direction });
  });
  return { bombs: current, events };
}

/** Syarat 1 dan 2 dari applyKicks(): hidup, punya sandal, dan berdiri tepat di tengah petak. */
function isReadyToKick(player: PlayerState): boolean {
  const centered =
    player.x === tileCenterUnits(unitsToTile(player.x)) && player.y === tileCenterUnits(unitsToTile(player.y));
  return player.status === "alive" && player.canKick && centered;
}

/**
 * Memajukan semua mercon yang sedang meluncur satu tick. Setiap kali hitungannya habis,
 * mercon pindah ke petak berikutnya, atau berhenti kalau petak itu terhalang.
 *
 * Mercon diproses urut daftar, dan setiap mercon melihat posisi mercon lain yang sudah
 * dipindah lebih dulu di tick ini, jadi dua mercon tidak pernah berakhir di petak yang sama.
 *
 * Dipanggil dari: advanceWorld() di match.ts, sebelum sumbu dan ledakan diproses. Mercon
 * yang meluncur masuk ke petak berapi meledak di tick yang sama (aturan updateBombs).
 */
export function slideBombs(
  map: GameMap,
  bombs: readonly BombState[],
  players: readonly PlayerState[],
  powerUps: readonly PowerUpState[],
): BombState[] {
  const current = [...bombs];
  current.forEach((bomb, index) => {
    if (bomb.slide === null) {
      return;
    }
    if (bomb.slideTicks > 1) {
      current[index] = { ...bomb, slideTicks: bomb.slideTicks - 1 };
      return;
    }
    const step = DIRECTION_STEP[bomb.slide];
    const nextX = bomb.tileX + step.x;
    const nextY = bomb.tileY + step.y;
    if (isSlideBlocked(map, nextX, nextY, { bombs: current, players, powerUps })) {
      current[index] = { ...bomb, slide: null, slideTicks: 0 };
    } else {
      current[index] = { ...bomb, tileX: nextX, tileY: nextY, slideTicks: SLIDE_TICKS_PER_TILE };
    }
  });
  return current;
}

/**
 * Perkiraan petak tempat mercon akan meledak, untuk peta bahaya bot.
 *
 * Mercon diam: petaknya sendiri. Mercon meluncur: dijalankan maju petak demi petak dengan
 * halangan yang ada sekarang, sampai terhalang atau sumbunya habis lebih dulu.
 * Contoh: sumbu 20, slideTicks 6 -> maju di tick 6, 12, 18; di tick 20 meledak, jadi
 * paling jauh 3 petak dari posisinya sekarang.
 *
 * Perkiraan ini menganggap pemain tidak bergerak. Pemain yang berjalan ke jalur mercon
 * bisa menghentikannya lebih awal; bot memikirkan ulang rencananya beberapa kali per
 * detik, jadi selisih itu cepat terkoreksi.
 */
export function predictBlastTile(map: GameMap, bomb: BombState, blockers: SlideBlockers): TilePos {
  let x = bomb.tileX;
  let y = bomb.tileY;
  if (bomb.slide === null) {
    return { x, y };
  }
  const step = DIRECTION_STEP[bomb.slide];
  const others = { ...blockers, bombs: blockers.bombs.filter((other) => other.id !== bomb.id) };
  for (let ticks = bomb.slideTicks; ticks <= bomb.fuseTicks; ticks += SLIDE_TICKS_PER_TILE) {
    if (isSlideBlocked(map, x + step.x, y + step.y, others)) {
      break;
    }
    x += step.x;
    y += step.y;
  }
  return { x, y };
}

/**
 * true kalau mercon tidak bisa masuk petak (x, y): bukan lantai, atau ada mercon lain,
 * pemain (hidup atau pocong, dilihat dari petak titik tengahnya), atau power-up.
 * Pemain gosong tidak menghalangi, karena sebentar lagi hilang dari arena.
 */
export function isSlideBlocked(map: GameMap, x: number, y: number, blockers: SlideBlockers): boolean {
  if (getTile(map, x, y) !== "floor") {
    return true;
  }
  const hasBomb = blockers.bombs.some((bomb) => bomb.tileX === x && bomb.tileY === y);
  const hasPlayer = blockers.players.some(
    (player) => player.status !== "burned" && unitsToTile(player.x) === x && unitsToTile(player.y) === y,
  );
  const hasPowerUp = blockers.powerUps.some((powerUp) => powerUp.tileX === x && powerUp.tileY === y);
  return hasBomb || hasPlayer || hasPowerUp;
}
