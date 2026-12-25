// Pintu masuk package @mercon-mania/game. Hanya yang diekspor di sini yang boleh dipakai
// dari luar (apps/web, nanti apps/server). Fungsi bantu internal tetap privat di filenya.
export { Rng } from "./rng";
export {
  GANG_KAMPUNG_CONFIG,
  generateMap,
  getTile,
  isInsideMap,
  tileIndex,
} from "./map";
export type { GameMap, MapConfig, TileKind, TilePos } from "./map";
