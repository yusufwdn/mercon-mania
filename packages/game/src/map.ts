import { Rng } from "./rng";

/**
 * Jenis petak di peta.
 * - floor: lantai, bisa dilewati.
 * - wall: dinding keras (pinggir peta dan tiang), tidak bisa dilewati dan tahan ledakan.
 * - crate: kardus, tidak bisa dilewati tetapi hancur kena ledakan.
 */
export type TileKind = "floor" | "wall" | "crate";

/** Posisi satu petak di grid. x = kolom (0 di kiri), y = baris (0 di atas). */
export interface TilePos {
  x: number;
  y: number;
}

/** Peta yang tersedia (docs/design/game-design.md Bagian 8). */
export type MapId = "gangKampung" | "lapangan" | "pinggirKali";

/**
 * Parameter pembuatan peta.
 * - id, name: pengenal peta dan namanya untuk ditampilkan.
 * - width, height: ukuran peta dalam petak. Harus ganjil supaya pola tiang simetris
 *   (pinggir kanan dan bawah jatuh di koordinat genap, sama seperti tiang).
 * - crateDensity: peluang (0 sampai 1) satu petak lantai yang boleh diisi menjadi kardus.
 * - spawnSafeSteps: semua petak lantai yang bisa dicapai dalam sekian langkah dari titik
 *   muncul dijamin kosong, supaya pemain tidak langsung terjebak di awal ronde.
 * - layout: cetakan tembok, satu string per baris, atau null untuk pola tiang klasik
 *   (tiang di setiap x dan y genap). Karakter cetakan:
 *     "#" dinding keras
 *     "." lantai, boleh diisi kardus
 *     "_" lantai yang tidak pernah diisi kardus (misalnya sekeliling bedug Lapangan)
 */
export interface MapConfig {
  id: MapId;
  name: string;
  width: number;
  height: number;
  crateDensity: number;
  spawnSafeSteps: number;
  layout: readonly string[] | null;
}

/** Konfigurasi peta Gang Kampung, sesuai docs/design/game-design.md Bagian 4.1. */
export const GANG_KAMPUNG_CONFIG: MapConfig = {
  id: "gangKampung",
  name: "Gang Kampung",
  width: 21,
  height: 15,
  crateDensity: 0.65,
  spawnSafeSteps: 2,
  layout: null,
};

/**
 * Lapangan: terbuka, tiang jarang, bedug besar di tengah (3 petak dinding keras dengan
 * lantai bebas kardus di sekelilingnya). Ledakan bisa menjalar jauh, jadi kardus yang
 * jadi tempat berlindung utama.
 */
export const LAPANGAN_CONFIG: MapConfig = {
  id: "lapangan",
  name: "Lapangan",
  width: 21,
  height: 15,
  crateDensity: 0.6,
  spawnSafeSteps: 2,
  layout: [
    "#####################",
    "#...................#",
    "#...................#",
    "#..#....#...#....#..#",
    "#...................#",
    "#.....#.......#.....#",
    "#......._____.......#",
    "#...#..._###_...#...#",
    "#......._____.......#",
    "#.....#.......#.....#",
    "#...................#",
    "#..#....#...#....#..#",
    "#...................#",
    "#...................#",
    "#####################",
  ],
};

/**
 * Pinggir Kali: bagian atas berpola tiang dengan pagar bambu dua petak, tiga baris paling
 * bawah adalah tepian kali tanpa tiang (tempat air pasang naik, v0.4).
 */
export const PINGGIR_KALI_CONFIG: MapConfig = {
  id: "pinggirKali",
  name: "Pinggir Kali",
  width: 21,
  height: 15,
  crateDensity: 0.6,
  spawnSafeSteps: 2,
  layout: [
    "#####################",
    "#...................#",
    "#.#.#.#.#.#.#.#.#.#.#",
    "#...................#",
    "#..##..##...##..##..#",
    "#...................#",
    "#.#.#.#.#.#.#.#.#.#.#",
    "#...................#",
    "#..##..##...##..##..#",
    "#...................#",
    "#.#...#...#...#...#.#",
    "#...................#",
    "#...................#",
    "#...................#",
    "#####################",
  ],
};

/** Semua peta, urut seperti di layar Atur ronde. */
export const MAP_CONFIGS: readonly MapConfig[] = [GANG_KAMPUNG_CONFIG, LAPANGAN_CONFIG, PINGGIR_KALI_CONFIG];

/** Konfigurasi peta dari id-nya. Melempar Error kalau id tidak dikenal. */
export function mapConfigById(id: MapId): MapConfig {
  const config = MAP_CONFIGS.find((candidate) => candidate.id === id);
  if (config === undefined) {
    throw new Error(`Unknown map id: ${id}`);
  }
  return config;
}

/**
 * Peta hasil generate.
 * - tiles: semua petak dalam satu array, urut per baris (row-major). Petak (x, y)
 *   ada di indeks y * width + x. Satu array datar lebih mudah disalin dan dikirim lewat
 *   jaringan dibanding array dua dimensi.
 * - spawns: 8 titik muncul, sudah diurutkan supaya pemain tersebar rata (lihat
 *   computeSpawnPoints). Pemain ke-i memakai spawns[i].
 * - id: peta asalnya, supaya tampilan memilih gaya dan bahaya arena yang cocok.
 */
export interface GameMap {
  id: MapId;
  width: number;
  height: number;
  tiles: TileKind[];
  spawns: TilePos[];
}

/**
 * Membuat peta lengkap dari konfigurasi dan seed.
 * Seed yang sama selalu menghasilkan peta yang sama persis.
 *
 * Dipanggil dari: tampilan web saat ronde dimulai (dan nanti dari createMatch).
 * Melempar Error kalau konfigurasi tidak valid.
 */
export function generateMap(config: MapConfig, seed: number): GameMap {
  validateMapConfig(config);

  const rng = new Rng(seed);
  const tiles = createBaseLayout(config);
  const spawns = computeSpawnPoints(config.width, config.height);
  const safeIndices = collectSpawnSafeIndices(
    tiles,
    config.width,
    config.height,
    spawns,
    config.spawnSafeSteps,
  );
  for (const index of collectNoCrateIndices(config)) {
    safeIndices.add(index);
  }
  placeCrates(tiles, safeIndices, config.crateDensity, rng);

  return { id: config.id, width: config.width, height: config.height, tiles, spawns };
}

/**
 * Mengubah koordinat petak menjadi indeks di array `tiles`.
 * Contoh untuk lebar 21: petak (3, 2) -> 2 * 21 + 3 = 45.
 */
export function tileIndex(width: number, x: number, y: number): number {
  return y * width + x;
}

/** true kalau koordinat (x, y) berada di dalam peta. */
export function isInsideMap(map: GameMap, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < map.width && y < map.height;
}

/**
 * Mengambil jenis petak di (x, y).
 * Melempar Error kalau koordinat di luar peta, supaya bug posisi langsung ketahuan
 * alih-alih diam-diam menghasilkan undefined.
 */
export function getTile(map: GameMap, x: number, y: number): TileKind {
  if (!isInsideMap(map, x, y)) {
    throw new Error(`Tile (${x}, ${y}) is outside the ${map.width}x${map.height} map`);
  }
  const tile = map.tiles[tileIndex(map.width, x, y)];
  if (tile === undefined) {
    throw new Error(`Map tiles array is shorter than expected at (${x}, ${y})`);
  }
  return tile;
}

/**
 * Memeriksa konfigurasi peta. Melempar Error dengan pesan yang jelas kalau ada yang
 * tidak valid, supaya kesalahan ketahuan saat pembuatan, bukan saat game berjalan.
 */
function validateMapConfig(config: MapConfig): void {
  const { width, height, crateDensity, spawnSafeSteps } = config;
  for (const [name, size] of [["width", width], ["height", height]] as const) {
    if (!Number.isInteger(size) || size < 7 || size % 2 === 0) {
      throw new Error(`Map ${name} must be an odd integer >= 7, got ${size}`);
    }
  }
  if (crateDensity < 0 || crateDensity > 1) {
    throw new Error(`crateDensity must be between 0 and 1, got ${crateDensity}`);
  }
  if (!Number.isInteger(spawnSafeSteps) || spawnSafeSteps < 0) {
    throw new Error(`spawnSafeSteps must be a non-negative integer, got ${spawnSafeSteps}`);
  }
  if (config.layout !== null) {
    validateLayout(config.layout, width, height);
  }
}

/**
 * Memeriksa cetakan peta: ukurannya sama dengan width x height, hanya memakai karakter
 * yang dikenal, pinggirnya dinding keras semua, dan tidak ada titik muncul yang tertutup
 * dinding. Melempar Error dengan posisi yang salah.
 */
function validateLayout(layout: readonly string[], width: number, height: number): void {
  if (layout.length !== height) {
    throw new Error(`Map layout has ${layout.length} rows, expected ${height}`);
  }
  layout.forEach((row, y) => {
    if (row.length !== width) {
      throw new Error(`Map layout row ${y} has ${row.length} columns, expected ${width}`);
    }
    for (let x = 0; x < width; x++) {
      const char = row[x] ?? "";
      if (!LAYOUT_CHARS.has(char)) {
        throw new Error(`Map layout has unknown character "${char}" at (${x}, ${y})`);
      }
      const isBorder = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      if (isBorder && char !== "#") {
        throw new Error(`Map layout border must be "#", got "${char}" at (${x}, ${y})`);
      }
    }
  });
  for (const spawn of computeSpawnPoints(width, height)) {
    if (layout[spawn.y]?.[spawn.x] === "#") {
      throw new Error(`Map layout covers the spawn point (${spawn.x}, ${spawn.y}) with a wall`);
    }
  }
}

/**
 * true kalau petak (x, y) adalah pagar arena, yaitu baris atau kolom paling pinggir.
 * Dipakai computeBlastArea: Kembang Api Kincir melompati dinding di dalam arena, tetapi
 * berhenti di pagar.
 */
export function isMapBorder(map: GameMap, x: number, y: number): boolean {
  return x === 0 || y === 0 || x === map.width - 1 || y === map.height - 1;
}

/** Karakter yang boleh dipakai di cetakan peta (lihat MapConfig.layout). */
const LAYOUT_CHARS = new Set(["#", ".", "_"]);

/**
 * true kalau posisi (x, y) selalu dinding keras: pinggir peta, atau tiang di
 * koordinat x dan y yang keduanya genap (pola papan catur klasik).
 */
function isHardWallPosition(x: number, y: number, width: number, height: number): boolean {
  const isBorder = x === 0 || y === 0 || x === width - 1 || y === height - 1;
  const isPillar = x % 2 === 0 && y % 2 === 0;
  return isBorder || isPillar;
}

/**
 * Membuat peta dasar: dinding keras di posisinya, sisanya lantai. Belum ada kardus.
 * Dinding diambil dari cetakan kalau ada, selain itu dari pola tiang klasik.
 */
function createBaseLayout(config: MapConfig): TileKind[] {
  const { width, height, layout } = config;
  const tiles: TileKind[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const isWall = layout === null ? isHardWallPosition(x, y, width, height) : layout[y]?.[x] === "#";
      tiles.push(isWall ? "wall" : "floor");
    }
  }
  return tiles;
}

/** Indeks petak bertanda "_" di cetakan: lantai yang tidak boleh diisi kardus. */
function collectNoCrateIndices(config: MapConfig): number[] {
  const indices: number[] = [];
  config.layout?.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === "_") {
        indices.push(tileIndex(config.width, x, y));
      }
    }
  });
  return indices;
}

/**
 * Menghitung 8 titik muncul: 4 pojok lalu 4 tengah sisi.
 *
 * Urutannya disusun supaya berapa pun jumlah pemain, mereka tersebar rata:
 * 2 pemain -> pojok kiri atas dan kanan bawah (berseberangan),
 * 4 pemain -> keempat pojok, 5-8 pemain -> ditambah tengah sisi.
 *
 * Semua titik jatuh di koordinat dengan minimal satu sumbu ganjil, jadi tidak pernah
 * bertabrakan dengan tiang.
 */
function computeSpawnPoints(width: number, height: number): TilePos[] {
  const left = 1;
  const right = width - 2;
  const top = 1;
  const bottom = height - 2;
  const middleX = (width - 1) / 2;
  const middleY = (height - 1) / 2;
  return [
    { x: left, y: top },
    { x: right, y: bottom },
    { x: right, y: top },
    { x: left, y: bottom },
    { x: middleX, y: top },
    { x: middleX, y: bottom },
    { x: left, y: middleY },
    { x: right, y: middleY },
  ];
}

/**
 * Mengumpulkan indeks semua petak yang harus tetap kosong di sekitar titik muncul.
 *
 * Caranya BFS (penelusuran melebar): mulai dari titik muncul, melangkah ke petak
 * tetangga yang bukan dinding, sampai `maxSteps` langkah. Contoh di pojok kiri atas
 * dengan maxSteps 2: (1,1), (2,1), (3,1), (1,2), (1,3) ikut kosong.
 *
 * Dipanggil sebelum kardus ditaruh, jadi yang menghalangi hanya dinding keras.
 */
function collectSpawnSafeIndices(
  tiles: TileKind[],
  width: number,
  height: number,
  spawns: TilePos[],
  maxSteps: number,
): Set<number> {
  const safe = new Set<number>();
  const directions: TilePos[] = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];

  for (const spawn of spawns) {
    const queue: { pos: TilePos; steps: number }[] = [{ pos: spawn, steps: 0 }];
    safe.add(tileIndex(width, spawn.x, spawn.y));

    while (queue.length > 0) {
      const current = queue.shift();
      if (current === undefined || current.steps >= maxSteps) {
        continue;
      }
      for (const dir of directions) {
        const nx = current.pos.x + dir.x;
        const ny = current.pos.y + dir.y;
        const outside = nx < 0 || ny < 0 || nx >= width || ny >= height;
        if (outside) {
          continue;
        }
        const index = tileIndex(width, nx, ny);
        if (tiles[index] === "wall" || safe.has(index)) {
          continue;
        }
        safe.add(index);
        queue.push({ pos: { x: nx, y: ny }, steps: current.steps + 1 });
      }
    }
  }
  return safe;
}

/**
 * Mengisi petak lantai dengan kardus secara acak, kecuali petak aman di sekitar titik
 * muncul. Petak diperiksa berurutan dari kiri atas ke kanan bawah, jadi dengan seed yang
 * sama urutan pemanggilan RNG selalu sama dan hasilnya identik.
 *
 * Mengubah array `tiles` secara langsung (mutasi), karena array ini baru dibuat di
 * generateMap dan belum dipakai siapa pun.
 */
function placeCrates(
  tiles: TileKind[],
  safeIndices: Set<number>,
  density: number,
  rng: Rng,
): void {
  for (let index = 0; index < tiles.length; index++) {
    if (tiles[index] !== "floor" || safeIndices.has(index)) {
      continue;
    }
    if (rng.chance(density)) {
      tiles[index] = "crate";
    }
  }
}
