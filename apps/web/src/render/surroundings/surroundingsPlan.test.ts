import { describe, expect, it } from "vitest";
import {
  distanceToNearest,
  planSurroundings,
  streetRect,
  type Activity,
  type HousePlan,
  type Rect,
} from "./surroundingsPlan";

const WIDTH = 21;
const HEIGHT = 15;

/** Kotak tapak rumah di tanah. Rumah barat/timur diputar, jadi lebar dan kedalamannya tertukar. */
function footprint(house: HousePlan): Rect {
  const alongX = house.side === "north" || house.side === "south";
  const halfX = (alongX ? house.width : house.depth) / 2;
  const halfZ = (alongX ? house.depth : house.width) / 2;
  return { minX: house.x - halfX, maxX: house.x + halfX, minZ: house.z - halfZ, maxZ: house.z + halfZ };
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

describe("planSurroundings", () => {
  it("gives the same layout for the same seed and a different one for another seed", () => {
    expect(planSurroundings(WIDTH, HEIGHT, 42)).toEqual(planSurroundings(WIDTH, HEIGHT, 42));
    expect(planSurroundings(WIDTH, HEIGHT, 42)).not.toEqual(planSurroundings(WIDTH, HEIGHT, 43));
  });

  it("never puts a house on the street or the arena, and houses never overlap each other", () => {
    const street = streetRect(WIDTH, HEIGHT);
    for (let seed = 0; seed < 50; seed++) {
      const footprints = planSurroundings(WIDTH, HEIGHT, seed).houses.map(footprint);
      footprints.forEach((house, index) => {
        expect(overlaps(house, street)).toBe(false);
        footprints.slice(index + 1).forEach((other) => expect(overlaps(house, other)).toBe(false));
      });
    }
  });

  it("keeps every spectator on the street, outside the arena", () => {
    const street = streetRect(WIDTH, HEIGHT);
    const arena: Rect = { minX: -0.5, maxX: WIDTH - 0.5, minZ: -0.5, maxZ: HEIGHT - 0.5 };
    for (let seed = 0; seed < 50; seed++) {
      for (const spectator of planSurroundings(WIDTH, HEIGHT, seed).spectators) {
        const insideStreet =
          spectator.x > street.minX && spectator.x < street.maxX && spectator.z > street.minZ && spectator.z < street.maxZ;
        const insideArena =
          spectator.x > arena.minX && spectator.x < arena.maxX && spectator.z > arena.minZ && spectator.z < arena.maxZ;
        expect(insideStreet && !insideArena).toBe(true);
      }
    }
  });

  it("gives pacers room to walk without bumping into a neighbor", () => {
    for (let seed = 0; seed < 50; seed++) {
      const spectators = planSurroundings(WIDTH, HEIGHT, seed).spectators;
      for (const spectator of spectators) {
        const room = distanceToNearest(spectator, spectators);
        expect(room).toBeGreaterThanOrEqual(0.9 - 1e-9);
        if (spectator.activity === "pace") {
          expect(spectator.paceRange * 2 + 0.8).toBeLessThanOrEqual(room + 1e-9);
        }
      }
    }
  });

  it("has at most one bedug player, never on the south side, and uses every activity over many rounds", () => {
    const seen = new Set<Activity>();
    for (let seed = 0; seed < 50; seed++) {
      const spectators = planSurroundings(WIDTH, HEIGHT, seed).spectators;
      const drummers = spectators.filter((spectator) => spectator.activity === "bedug");
      expect(drummers.length).toBeLessThanOrEqual(1);
      drummers.forEach((drummer) => expect(drummer.side).not.toBe("south"));
      spectators.forEach((spectator) => seen.add(spectator.activity));
    }
    expect([...seen].sort()).toEqual(["bedug", "pace", "sparkler", "torch", "watch"]);
  });
});
