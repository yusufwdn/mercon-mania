import { GANG_KAMPUNG_CONFIG } from "@mercon-mania/game";

// Ukuran tampilan. Semua angka di sini adalah pixel di "dunia" Phaser sebelum di-scale
// menyesuaikan jendela browser, bukan pixel layar sebenarnya.

/** Ukuran satu petak di layar (docs/design/game-design.md Bagian 4.1). */
export const TILE_PX = 48;

/** Tinggi bar informasi di atas peta. */
export const HUD_PX = 56;

/** Lebar dan tinggi area game, dihitung dari ukuran peta Gang Kampung. */
export const GAME_WIDTH = GANG_KAMPUNG_CONFIG.width * TILE_PX;
export const GAME_HEIGHT = GANG_KAMPUNG_CONFIG.height * TILE_PX + HUD_PX;
