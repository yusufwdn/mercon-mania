import type { TilePos } from "../map";
import { CORNER_TOLERANCE_UNITS } from "../movement";
import type { Direction, PlayerState } from "../state";
import { tileCenterUnits } from "../units";

/** Hasil satu langkah mengikuti jalur. */
export interface SteerResult {
  direction: Direction | null;
  remaining: TilePos[];
}

/**
 * Mengubah jalur petak menjadi arah tombol untuk tick ini, seperti jempol yang menekan
 * stik ke arah petak berikutnya.
 *
 * Dipanggil dari: Bot, setiap tick selama bot punya jalur.
 * Input: pemain dan jalur (petak-petak berikutnya, tanpa petak tempat pemain berdiri).
 * Output: arah yang ditekan (null kalau jalur habis) dan sisa jalur.
 *
 * Aturan:
 * 1. Titik jalan dianggap tercapai kalau jarak pemain ke titik tengahnya paling jauh satu
 *    langkah tick (speed). Lebih ketat dari itu, pemain bisa melewati titik tengah tanpa
 *    pernah tepat di atasnya dan jalur tidak pernah maju.
 * 2. Arah utama = sumbu dengan selisih terbesar ke titik jalan berikutnya.
 * 3. Kalau selisih di sumbu lain lebih dari toleransi belok (480), pemain belum bisa
 *    berbelok (movePlayer akan menolak). Jadi tekan dulu arah sumbu lain itu untuk
 *    mendekati titik tengah, baru belok di tick-tick berikutnya.
 *
 * Contoh: pemain di x = 3000 + 550 (hampir keluar dari petak 2 ke kanan), titik jalan
 * berikutnya petak di atas petak 2. Selisih x = 550 > 480, jadi tekan "left" dulu sampai
 * selisihnya 480 atau kurang, lalu "up" dan corner sliding meluruskan sisanya.
 */
export function steerAlongPath(player: PlayerState, path: readonly TilePos[]): SteerResult {
  let remaining = [...path];
  while (remaining.length > 0) {
    const waypoint = remaining[0];
    if (waypoint === undefined) {
      break;
    }
    const dx = tileCenterUnits(waypoint.x) - player.x;
    const dy = tileCenterUnits(waypoint.y) - player.y;
    if (Math.abs(dx) + Math.abs(dy) <= player.speed) {
      remaining = remaining.slice(1);
      continue;
    }
    return { direction: chooseDirection(dx, dy), remaining };
  }
  return { direction: null, remaining };
}

/** Aturan 2 dan 3 di atas: memilih arah dari selisih posisi ke titik jalan. */
function chooseDirection(dx: number, dy: number): Direction {
  const horizontalIsMain = Math.abs(dx) >= Math.abs(dy);
  const sideOffset = horizontalIsMain ? dy : dx;
  if (Math.abs(sideOffset) > CORNER_TOLERANCE_UNITS) {
    return horizontalIsMain ? verticalDirection(dy) : horizontalDirection(dx);
  }
  return horizontalIsMain ? horizontalDirection(dx) : verticalDirection(dy);
}

function horizontalDirection(dx: number): Direction {
  return dx > 0 ? "right" : "left";
}

function verticalDirection(dy: number): Direction {
  return dy > 0 ? "down" : "up";
}
