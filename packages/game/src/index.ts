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
export { FLAME_TICKS, FUSE_TICKS } from "./bombs";
export {
  BASE_BOMB_CAPACITY,
  BASE_BOMB_RANGE,
  BASE_SPEED_TILES_PER_SECOND,
  createMatch,
  tick,
} from "./match";
export type { MatchConfig } from "./match";
export { CORNER_TOLERANCE_UNITS } from "./movement";
export { NO_INPUT } from "./state";
export type {
  BombState,
  Direction,
  FlameState,
  GameEvent,
  GameState,
  PlayerInput,
  PlayerState,
  TickResult,
} from "./state";
export {
  HALF_TILE_UNITS,
  TICKS_PER_SECOND,
  TILE_UNITS,
  tileCenterUnits,
  tilesPerSecondToUnitsPerTick,
  unitsToTile,
} from "./units";
