// Pintu masuk package @mercon-mania/game. Hanya yang diekspor di sini yang boleh dipakai
// dari luar (apps/web, nanti apps/server). Fungsi bantu internal tetap privat di filenya.
export { Rng } from "./rng";
export {
  GANG_KAMPUNG_CONFIG,
  generateMap,
  LAPANGAN_CONFIG,
  MAP_CONFIGS,
  mapConfigById,
  PINGGIR_KALI_CONFIG,
  getTile,
  isInsideMap,
  tileIndex,
} from "./map";
export type { GameMap, MapConfig, MapId, TileKind, TilePos } from "./map";
export {
  FLAME_TICKS,
  FUSE_TICKS,
  MAX_ROKET_RANGE,
  ROKET_RANGE_BONUS,
  computeBlastArea,
  tryPlaceBomb,
} from "./bombs";
export {
  activeTicks,
  BLACKOUT_TICKS,
  floodedRows,
  HAZARD_BY_MAP,
  HAZARD_WARNING_TICKS,
  hazardPhase,
  isRowFlooded,
  motorcadeHead,
  MOTORCADE_TICKS_PER_TILE,
  tideLevel,
  TIDE_MAX_ROWS,
} from "./hazards";
export type { HazardKind, HazardOccurrence, HazardPhase, HazardState } from "./hazards";
export { Bot } from "./bot/Bot";
export { BOT_DIFFICULTIES } from "./bot/difficulty";
export type { BotDifficulty } from "./bot/difficulty";
export {
  BASE_BOMB_CAPACITY,
  BASE_BOMB_RANGE,
  BASE_SPEED_TILES_PER_SECOND,
  DEFAULT_ROUND_SECONDS,
  DEFAULT_RULES,
  createMatch,
  tick,
} from "./match";
export type { MatchConfig } from "./match";
export {
  CABE_RAWIT_COOLDOWN_TICKS,
  CABE_RAWIT_RANGE,
  POCONG_RISE_TICKS,
  POCONG_SPEED_TILES_PER_SECOND,
  isAlive,
} from "./pocong";
export { CORNER_TOLERANCE_UNITS } from "./movement";
export { bombTileIndices, stepPlayerMovement } from "./playerStep";
export { ENVELOPE_CHANCE, INVULNERABLE_TICKS, RESPAWN_TICKS, SPILL_RADIUS } from "./thr";
export { SLIDE_TICKS_PER_TILE } from "./kick";
export {
  SPECTATOR_OWNER_ID,
  THROW_FLIGHT_TICKS,
  THROW_START_TICKS_BEFORE_END,
  THROWN_FUSE_TICKS,
  THROWN_RANGE,
} from "./throws";
export {
  BLAST_POWER_UPS,
  MAX_BOMB_CAPACITY,
  MAX_BOMB_RANGE,
  MAX_SPEED_TILES_PER_SECOND,
  POWER_UP_DROP_CHANCE,
  POWER_UP_KINDS,
  POWER_UP_WEIGHTS,
} from "./powerups";
export { NO_INPUT } from "./state";
export type {
  BlastAxis,
  BlastType,
  BombKind,
  BombState,
  EnvelopeState,
  IncomingThrow,
  Direction,
  FlameState,
  GameEvent,
  GameMode,
  GameState,
  PlayerInput,
  PlayerState,
  PlayerStatus,
  PowerUpKind,
  PowerUpState,
  RoundPhase,
  RoundResult,
  RoundRules,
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
export {
  createSeries,
  isDecidingRound,
  recordRound,
  roundWinner,
  seriesChampion,
  winsNeeded,
  type SeriesState,
} from "./series";
