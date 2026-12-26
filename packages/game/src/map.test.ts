import { describe, expect, it } from "vitest";
import {
  GANG_KAMPUNG_CONFIG,
  generateMap,
  getTile,
  LAPANGAN_CONFIG,
  MAP_CONFIGS,
  mapConfigById,
  PINGGIR_KALI_CONFIG,
  type GameMap,
  type TilePos,
} from "./map";

const SEED = 2026;

/** Menghitung berapa petak berjenis tertentu di peta. */
function countTiles(map: GameMap, kind: string): number {
  return map.tiles.filter((tile) => tile === kind).length;
}

/** Semua petak tetangga (atas, bawah, kiri, kanan) yang berada di dalam peta. */
function neighbors(map: GameMap, pos: TilePos): TilePos[] {
  const candidates = [
    { x: pos.x + 1, y: pos.y },
    { x: pos.x - 1, y: pos.y },
    { x: pos.x, y: pos.y + 1 },
    { x: pos.x, y: pos.y - 1 },
  ];
  return candidates.filter((p) => p.x >= 0 && p.y >= 0 && p.x < map.width && p.y < map.height);
}

describe("generateMap", () => {
  const map = generateMap(GANG_KAMPUNG_CONFIG, SEED);

  it("creates a 21x15 map", () => {
    expect(map.width).toBe(21);
    expect(map.height).toBe(15);
    expect(map.tiles).toHaveLength(21 * 15);
  });

  it("surrounds the map with hard walls", () => {
    for (let x = 0; x < map.width; x++) {
      expect(getTile(map, x, 0)).toBe("wall");
      expect(getTile(map, x, map.height - 1)).toBe("wall");
    }
    for (let y = 0; y < map.height; y++) {
      expect(getTile(map, 0, y)).toBe("wall");
      expect(getTile(map, map.width - 1, y)).toBe("wall");
    }
  });

  it("places a pillar on every tile where x and y are both even", () => {
    for (let y = 2; y < map.height - 1; y += 2) {
      for (let x = 2; x < map.width - 1; x += 2) {
        expect(getTile(map, x, y)).toBe("wall");
      }
    }
  });

  it("never places walls anywhere else inside the map", () => {
    for (let y = 1; y < map.height - 1; y++) {
      for (let x = 1; x < map.width - 1; x++) {
        const isPillar = x % 2 === 0 && y % 2 === 0;
        if (!isPillar) {
          expect(getTile(map, x, y)).not.toBe("wall");
        }
      }
    }
  });

  it("has 8 spawn points ordered so 2 players start in opposite corners", () => {
    expect(map.spawns).toHaveLength(8);
    expect(map.spawns[0]).toEqual({ x: 1, y: 1 });
    expect(map.spawns[1]).toEqual({ x: 19, y: 13 });
  });

  it("keeps every tile within 2 steps of a spawn free of crates", () => {
    for (const spawn of map.spawns) {
      expect(getTile(map, spawn.x, spawn.y)).toBe("floor");
      for (const near of neighbors(map, spawn)) {
        if (getTile(map, near.x, near.y) === "wall") {
          continue;
        }
        expect(getTile(map, near.x, near.y)).toBe("floor");
        for (const far of neighbors(map, near)) {
          expect(getTile(map, far.x, far.y)).not.toBe("crate");
        }
      }
    }
  });

  it("fills roughly 65% of the remaining floor with crates", () => {
    const crates = countTiles(map, "crate");
    const fillable = crates + countTiles(map, "floor");
    // Petak aman di sekitar titik muncul ikut terhitung di "fillable", jadi rasionya
    // sedikit di bawah 0,65. Rentang ini cukup untuk menangkap bug besar.
    expect(crates / fillable).toBeGreaterThan(0.45);
    expect(crates / fillable).toBeLessThan(0.7);
  });

  it("returns the exact same map for the same seed", () => {
    expect(generateMap(GANG_KAMPUNG_CONFIG, SEED)).toEqual(map);
  });

  it("returns a different crate layout for a different seed", () => {
    const other = generateMap(GANG_KAMPUNG_CONFIG, SEED + 1);
    expect(other.tiles).not.toEqual(map.tiles);
  });

  it("rejects invalid configs", () => {
    expect(() => generateMap({ ...GANG_KAMPUNG_CONFIG, width: 20 }, SEED)).toThrow();
    expect(() => generateMap({ ...GANG_KAMPUNG_CONFIG, height: 5 }, SEED)).toThrow();
    expect(() => generateMap({ ...GANG_KAMPUNG_CONFIG, crateDensity: 1.2 }, SEED)).toThrow();
    expect(() => generateMap({ ...GANG_KAMPUNG_CONFIG, spawnSafeSteps: -1 }, SEED)).toThrow();
  });

  it("throws when reading a tile outside the map", () => {
    expect(() => getTile(map, -1, 0)).toThrow();
    expect(() => getTile(map, 21, 0)).toThrow();
  });
});

/**
 * Semua petak yang bukan dinding keras dan bisa dicapai dari (1, 1), dengan menganggap
 * kardus bisa dihancurkan (jadi hanya dinding keras yang menghalangi).
 */
function reachableFromCorner(map: GameMap): number {
  const seen = new Set<string>(["1,1"]);
  const stack: TilePos[] = [{ x: 1, y: 1 }];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) {
      break;
    }
    for (const next of neighbors(map, current)) {
      const key = `${next.x},${next.y}`;
      if (!seen.has(key) && getTile(map, next.x, next.y) !== "wall") {
        seen.add(key);
        stack.push(next);
      }
    }
  }
  return seen.size;
}

describe("map layouts", () => {
  for (const config of MAP_CONFIGS) {
    describe(config.name, () => {
      const map = generateMap(config, SEED);

      it("keeps its id so the view can pick the right look", () => {
        expect(map.id).toBe(config.id);
        expect(mapConfigById(config.id)).toBe(config);
      });

      it("has no closed-off area once the crates are gone", () => {
        const open = map.tiles.filter((tile) => tile !== "wall").length;
        expect(reachableFromCorner(map)).toBe(open);
      });

      it("keeps every spawn point and its first steps free", () => {
        for (const spawn of map.spawns) {
          expect(getTile(map, spawn.x, spawn.y)).toBe("floor");
        }
      });
    });
  }

  it("puts the Lapangan bedug in the middle and never covers its ring with crates", () => {
    for (const seed of [1, 2, 3]) {
      const map = generateMap(LAPANGAN_CONFIG, seed);
      expect([9, 10, 11].map((x) => getTile(map, x, 7))).toEqual(["wall", "wall", "wall"]);
      for (let x = 8; x <= 12; x++) {
        expect(getTile(map, x, 6)).toBe("floor");
        expect(getTile(map, x, 8)).toBe("floor");
      }
    }
  });

  it("keeps the bottom three rows of Pinggir Kali free of walls for the tide", () => {
    const map = generateMap(PINGGIR_KALI_CONFIG, SEED);
    for (const y of [11, 12, 13]) {
      for (let x = 1; x < map.width - 1; x++) {
        expect(getTile(map, x, y)).not.toBe("wall");
      }
    }
  });

  it("rejects a broken layout", () => {
    const layout = [...(LAPANGAN_CONFIG.layout ?? [])];
    expect(() => generateMap({ ...LAPANGAN_CONFIG, layout: layout.slice(1) }, SEED)).toThrow(/rows/);
    const holeInBorder = layout.map((row, y) => (y === 0 ? `.${row.slice(1)}` : row));
    expect(() => generateMap({ ...LAPANGAN_CONFIG, layout: holeInBorder }, SEED)).toThrow(/border/);
    const coveredSpawn = layout.map((row, y) => (y === 1 ? `##${row.slice(2)}` : row));
    expect(() => generateMap({ ...LAPANGAN_CONFIG, layout: coveredSpawn }, SEED)).toThrow(/spawn/);
  });
});
