import { generateMap, getTile, MAP_CONFIGS, tileIndex, type GameMap, type MapId } from "@mercon-mania/game";
import { findPropRuns, MAP_LOOKS, type MapLook } from "./mapLooks";
import { colorToCss, COLORS } from "./palette";

/** Lebar dan tinggi satu petak di denah, dalam piksel canvas. */
const TILE_PX = 6;
/**
 * Seed tetap untuk kardus di denah. Kardus asli diacak setiap ronde, jadi denah hanya
 * contoh; seed tetap membuat gambarnya tidak berubah-ubah setiap layar dibuka.
 */
const THUMBNAIL_SEED = 2026;

/**
 * Warna tiang per gaya, disamakan dengan model 3D-nya: bata (palette.ts), pagar tanaman
 * dan batu (hedgeMaterial dan stoneMaterial di mapProps.ts).
 */
const PILLAR_COLORS: Readonly<Record<MapLook["pillar"], string>> = {
  brick: COLORS.pillarBrick,
  hedge: "#2f6b2f",
  stone: "#8a8d90",
};

/** Warna properti, disamakan dengan bedugBodyMaterial dan bambooMaterial di mapProps.ts. */
const PROP_COLORS: Readonly<Record<NonNullable<MapLook["prop"]>["kind"], string>> = {
  bedug: "#8b3a1e",
  bamboo: "#c8b36a",
};

/** Peta contoh per id, dibuat sekali lalu disimpan, supaya form yang digambar ulang tidak membuat peta lagi. */
const sampleMaps = new Map<MapId, GameMap>();

/**
 * Membuat canvas berisi denah peta dari atas: lantai, tembok pinggir, tiang, properti,
 * dan contoh susunan kardus. Warnanya diambil dari MAP_LOOKS, sama dengan arena 3D.
 *
 * Dipanggil SettingsForm untuk kartu peta. `mapId` null = pilihan "Acak tiap ronde":
 * denah ketiga peta dipotong menjadi tiga lajur tegak berdampingan.
 * Output: canvas berukuran (lebar peta x TILE_PX) x (tinggi peta x TILE_PX); CSS yang
 * mengatur ukuran tampilnya.
 */
export function createMapThumbnail(mapId: MapId | null): HTMLCanvasElement {
  const first = MAP_CONFIGS[0];
  if (first === undefined) {
    throw new Error("No maps are available");
  }
  const canvas = document.createElement("canvas");
  canvas.width = first.width * TILE_PX;
  canvas.height = first.height * TILE_PX;
  const context = canvas.getContext("2d");
  if (context === null) {
    console.warn("Canvas 2D is not available, map thumbnail left blank");
    return canvas;
  }
  if (mapId !== null) {
    drawMap(context, sampleMap(mapId));
    return canvas;
  }
  drawMixedMaps(context, canvas.width, canvas.height);
  return canvas;
}

/** Peta contoh untuk denah, dari cache. */
function sampleMap(mapId: MapId): GameMap {
  const cached = sampleMaps.get(mapId);
  if (cached !== undefined) {
    return cached;
  }
  const config = MAP_CONFIGS.find((candidate) => candidate.id === mapId);
  if (config === undefined) {
    throw new Error(`Unknown map id ${mapId}`);
  }
  const map = generateMap(config, THUMBNAIL_SEED);
  sampleMaps.set(mapId, map);
  return map;
}

/** Denah untuk "Acak": setiap peta mengisi satu lajur selebar sepertiga canvas. */
function drawMixedMaps(context: CanvasRenderingContext2D, width: number, height: number): void {
  const stripWidth = width / MAP_CONFIGS.length;
  MAP_CONFIGS.forEach((config, index) => {
    context.save();
    context.beginPath();
    context.rect(index * stripWidth, 0, stripWidth, height);
    context.clip();
    drawMap(context, sampleMap(config.id));
    context.restore();
  });
  // Garis pemisah tipis antar lajur, supaya terlihat sebagai tiga peta, bukan satu.
  context.fillStyle = "rgba(27, 18, 32, 0.85)";
  for (let index = 1; index < MAP_CONFIGS.length; index++) {
    context.fillRect(Math.round(index * stripWidth) - 1, 0, 2, height);
  }
}

/** Menggambar semua petak satu peta, satu kotak per petak. */
function drawMap(context: CanvasRenderingContext2D, map: GameMap): void {
  const look = MAP_LOOKS[map.id];
  const propTiles = new Set<number>();
  for (const run of findPropRuns(map)) {
    for (let i = 0; i < run.length; i++) {
      propTiles.add(tileIndex(map.width, run.x + i, run.y));
    }
  }
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      context.fillStyle = tileColor(map, look, propTiles, x, y);
      context.fillRect(x * TILE_PX, y * TILE_PX, TILE_PX, TILE_PX);
      if (getTile(map, x, y) === "crate") {
        // Tepi gelap di kanan dan bawah supaya kardus yang berjejer tetap terlihat terpisah.
        context.fillStyle = COLORS.crateEdge;
        context.fillRect(x * TILE_PX + TILE_PX - 1, y * TILE_PX, 1, TILE_PX);
        context.fillRect(x * TILE_PX, y * TILE_PX + TILE_PX - 1, TILE_PX, 1);
      }
    }
  }
}

/** Warna satu petak: tembok pinggir, properti, tiang, kardus, atau lantai papan catur. */
function tileColor(map: GameMap, look: MapLook, propTiles: ReadonlySet<number>, x: number, y: number): string {
  const kind = getTile(map, x, y);
  if (kind === "wall") {
    const isBorder = x === 0 || y === 0 || x === map.width - 1 || y === map.height - 1;
    if (isBorder) {
      return look.border[0];
    }
    if (look.prop !== null && propTiles.has(tileIndex(map.width, x, y))) {
      return PROP_COLORS[look.prop.kind];
    }
    return PILLAR_COLORS[look.pillar];
  }
  if (kind === "crate") {
    return COLORS.crate;
  }
  const isBank = y >= map.height - 1 - look.bankRows;
  const [light, dark] = isBank && look.bank !== null ? look.bank : look.floor;
  return colorToCss((x + y) % 2 === 0 ? light : dark);
}
