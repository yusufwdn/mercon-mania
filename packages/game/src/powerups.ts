import { getTile, type GameMap, type TilePos } from "./map";
import type { Rng } from "./rng";
import type { BlastType, GameEvent, PlayerState, PowerUpKind, PowerUpState } from "./state";
import { tilesPerSecondToUnitsPerTick, unitsToTile } from "./units";

/** Peluang sebuah kardus menyimpan power-up (docs/design/game-design.md Bagian 5). */
export const POWER_UP_DROP_CHANCE = 0.3;

/** Semua jenis power-up, urutan ini juga urutan tampil di layar Cara main. */
export const POWER_UP_KINDS: readonly PowerUpKind[] = ["range", "bombs", "speed", "kick", "roket", "kincir", "tembus"];

/** Power-up jenis mercon dan bentuk ledakan yang diberikannya. */
export const BLAST_POWER_UPS: Readonly<Partial<Record<PowerUpKind, BlastType>>> = {
  roket: "roket",
  kincir: "kincir",
  tembus: "tembus",
};

/**
 * Bobot undian jenis power-up. Sandal Jepit hanya berguna sekali (setelah punya, yang
 * berikutnya tidak berefek), dan jenis mercon mengubah cara main, jadi peluangnya dibuat
 * kecil supaya terasa spesial.
 * Dengan bobot 3, 3, 3, 1, 1, 1, 1 (total 13): statistik masing-masing sekitar 23%,
 * Sandal Jepit dan setiap jenis mercon sekitar 7,7%. Nilai awal v0.6, disetel saat
 * playtest (simulasi bot: packages/game/scripts/blastBalance.ts).
 */
export const POWER_UP_WEIGHTS: Readonly<Record<PowerUpKind, number>> = {
  range: 3,
  bombs: 3,
  speed: 3,
  kick: 1,
  roket: 1,
  kincir: 1,
  tembus: 1,
};

/** Batas statistik pemain (docs/design/game-design.md Bagian 4.2). */
export const MAX_BOMB_RANGE = 7;
export const MAX_BOMB_CAPACITY = 6;
export const MAX_SPEED_TILES_PER_SECOND = 7;

/**
 * Mengundi isi setiap kardus di peta, sekali di awal ronde.
 *
 * Dipanggil dari: createMatch() di match.ts.
 * Input: peta yang baru dibuat, Rng khusus power-up, dan peluang sebuah kardus berisi
 * power-up (pengaturan frekuensi power-up; bawaan POWER_UP_DROP_CHANCE).
 * Output: daftar power-up tersembunyi, satu untuk setiap kardus yang kebagian.
 *
 * Kardus diperiksa urut baris demi baris, jadi seed yang sama selalu menghasilkan isi
 * kardus yang sama.
 */
export function rollHiddenPowerUps(map: GameMap, rng: Rng, dropChance = POWER_UP_DROP_CHANCE): PowerUpState[] {
  const hidden: PowerUpState[] = [];
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (getTile(map, x, y) !== "crate" || !rng.chance(dropChance)) {
        continue;
      }
      hidden.push({ tileX: x, tileY: y, kind: pickWeightedKind(rng) });
    }
  }
  return hidden;
}

/**
 * Mengundi satu jenis power-up sesuai POWER_UP_WEIGHTS.
 * Caranya: ambil angka bulat 0 sampai total bobot - 1, lalu kurangi dengan bobot setiap
 * jenis berurutan sampai angkanya jatuh di jenis itu. Contoh bobot 3, 3, 3, 1 (total 10):
 * angka 0-2 -> range, 3-5 -> bombs, 6-8 -> speed, 9 -> kick.
 */
function pickWeightedKind(rng: Rng): PowerUpKind {
  const total = POWER_UP_KINDS.reduce((sum, kind) => sum + POWER_UP_WEIGHTS[kind], 0);
  let roll = rng.nextInt(total);
  for (const kind of POWER_UP_KINDS) {
    roll -= POWER_UP_WEIGHTS[kind];
    if (roll < 0) {
      return kind;
    }
  }
  throw new Error("Power-up roll fell outside POWER_UP_WEIGHTS");
}

/** Hasil pembaruan power-up dalam satu tick. */
export interface PowerUpUpdate {
  powerUps: PowerUpState[];
  hiddenPowerUps: PowerUpState[];
  events: GameEvent[];
}

/**
 * Memperbarui power-up setelah ledakan di tick ini.
 *
 * Dipanggil dari: tick() di match.ts, tepat setelah updateBombs().
 * Input: power-up yang tergeletak, yang tersembunyi, petak yang terkena ledakan di tick
 * ini, dan kardus yang hancur di tick ini.
 *
 * Urutan:
 * 1. Power-up yang tergeletak di petak ledakan hancur.
 * 2. Isi kardus yang hancur muncul sebagai power-up.
 *
 * Urutan ini penting: power-up yang baru muncul tidak boleh langsung hancur oleh ledakan
 * yang sama. Sebenarnya petak kardus memang tidak pernah masuk blastTiles (lihat
 * computeBlastArea), tetapi urutan ini membuat aturannya tetap benar kalau suatu saat
 * ada jenis mercon yang menembus kardus.
 */
export function updatePowerUps(
  powerUps: readonly PowerUpState[],
  hiddenPowerUps: readonly PowerUpState[],
  blastTiles: readonly TilePos[],
  destroyedCrates: readonly TilePos[],
): PowerUpUpdate {
  const events: GameEvent[] = [];

  // Langkah 1.
  const survivors: PowerUpState[] = [];
  for (const powerUp of powerUps) {
    if (containsTile(blastTiles, powerUp.tileX, powerUp.tileY)) {
      events.push({ type: "powerUpDestroyed", ...powerUp });
    } else {
      survivors.push(powerUp);
    }
  }

  // Langkah 2.
  const stillHidden: PowerUpState[] = [];
  for (const powerUp of hiddenPowerUps) {
    if (containsTile(destroyedCrates, powerUp.tileX, powerUp.tileY)) {
      survivors.push(powerUp);
      events.push({ type: "powerUpSpawned", ...powerUp });
    } else {
      stillHidden.push(powerUp);
    }
  }

  return { powerUps: survivors, hiddenPowerUps: stillHidden, events };
}

/** Hasil pengambilan power-up dalam satu tick. */
export interface CollectResult {
  players: PlayerState[];
  powerUps: PowerUpState[];
  events: GameEvent[];
}

/**
 * Pemain hidup yang titik tengahnya berada di petak power-up mengambil power-up itu.
 * Pocong melewati power-up tanpa mengambilnya.
 *
 * Dipanggil dari: tick() di match.ts, setelah pemain yang kena api ditandai gosong.
 * Pemain diproses urut id. Kalau dua pemain berada di petak power-up yang sama, pemain
 * dengan id lebih kecil yang dapat. Jarang terjadi, tetapi aturannya harus pasti supaya
 * hasil tick selalu sama untuk input yang sama.
 */
export function collectPowerUps(
  players: readonly PlayerState[],
  powerUps: readonly PowerUpState[],
): CollectResult {
  const events: GameEvent[] = [];
  let remaining = [...powerUps];

  const updatedPlayers = players.map((player) => {
    if (player.status !== "alive") {
      return player;
    }
    const tileX = unitsToTile(player.x);
    const tileY = unitsToTile(player.y);
    const found = remaining.find((powerUp) => powerUp.tileX === tileX && powerUp.tileY === tileY);
    if (found === undefined) {
      return player;
    }
    remaining = remaining.filter((powerUp) => powerUp !== found);
    events.push({ type: "powerUpCollected", playerId: player.id, ...found });
    return applyPowerUp(player, found.kind);
  });

  return { players: updatedPlayers, powerUps: remaining, events };
}

/**
 * Menaikkan satu statistik pemain sesuai jenis power-up, tidak melewati batasnya.
 * Power-up yang diambil saat statistik sudah mentok tetap habis, hanya tidak berefek.
 * Jenis mercon mengganti bentuk ledakan pemain (keputusan v0.6 8A: permanen sampai
 * mengambil jenis lain); mercon yang sudah ditaruh tidak berubah.
 *
 * Contoh kecepatan: 4 petak/detik = 80 unit/tick, +1 petak/detik = +20 unit/tick,
 * jadi 80 -> 100 -> 120 -> 140 (batas 7 petak/detik).
 */
export function applyPowerUp(player: PlayerState, kind: PowerUpKind): PlayerState {
  switch (kind) {
    case "range":
      return { ...player, bombRange: Math.min(player.bombRange + 1, MAX_BOMB_RANGE) };
    case "bombs":
      return { ...player, bombCapacity: Math.min(player.bombCapacity + 1, MAX_BOMB_CAPACITY) };
    case "speed": {
      const step = tilesPerSecondToUnitsPerTick(1);
      const max = tilesPerSecondToUnitsPerTick(MAX_SPEED_TILES_PER_SECOND);
      return { ...player, speed: Math.min(player.speed + step, max) };
    }
    case "kick":
      return { ...player, canKick: true };
    case "roket":
    case "kincir":
    case "tembus":
      return { ...player, blastType: kind };
  }
}

/** true kalau daftar petak berisi petak (x, y). */
function containsTile(tiles: readonly TilePos[], x: number, y: number): boolean {
  return tiles.some((tile) => tile.x === x && tile.y === y);
}
