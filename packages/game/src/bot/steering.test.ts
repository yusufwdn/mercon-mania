import { describe, expect, it } from "vitest";
import type { TilePos } from "../map";
import { movePlayer } from "../movement";
import type { PlayerState } from "../state";
import { mapFromAscii } from "../testing/mapFromAscii";
import { tileCenterUnits } from "../units";
import { steerAlongPath } from "./steering";

const MAP = mapFromAscii([
  "#######",
  "#.....#",
  "#.#.#.#",
  "#.....#",
  "#######",
]);

function playerAt(x: number, y: number, speed = 80): PlayerState {
  return { id: 0, x, y, facing: "down", speed, status: "alive", riseTicks: 0, cabeCooldownTicks: 0, bombCapacity: 1, bombRange: 2, blastType: "plus", canKick: false, envelopes: 0, invulnerableTicks: 0 };
}

/** Mengikuti jalur dengan movePlayer sampai habis, paling banyak `maxTicks`. */
function follow(start: PlayerState, path: TilePos[], maxTicks = 300): PlayerState {
  let player = start;
  let remaining = path;
  for (let i = 0; i < maxTicks && remaining.length > 0; i++) {
    const step = steerAlongPath(player, remaining);
    remaining = step.remaining;
    player = movePlayer(player, step.direction, MAP);
  }
  if (remaining.length > 0) {
    throw new Error(`Path not finished, stuck at (${player.x}, ${player.y})`);
  }
  return player;
}

describe("steerAlongPath", () => {
  it("presses the direction of the next tile", () => {
    const player = playerAt(tileCenterUnits(1), tileCenterUnits(1));
    expect(steerAlongPath(player, [{ x: 2, y: 1 }]).direction).toBe("right");
    expect(steerAlongPath(player, [{ x: 1, y: 2 }]).direction).toBe("down");
  });

  it("returns no direction when the path is done", () => {
    const player = playerAt(tileCenterUnits(1), tileCenterUnits(1));
    expect(steerAlongPath(player, [])).toEqual({ direction: null, remaining: [] });
    expect(steerAlongPath(player, [{ x: 1, y: 1 }]).direction).toBeNull();
  });

  it("follows a path with two corners to the end", () => {
    const path = [
      { x: 2, y: 1 },
      { x: 3, y: 1 },
      { x: 3, y: 2 },
      { x: 3, y: 3 },
      { x: 4, y: 3 },
      { x: 5, y: 3 },
    ];
    const end = follow(playerAt(tileCenterUnits(1), tileCenterUnits(1)), path);
    expect(Math.abs(end.x - tileCenterUnits(5))).toBeLessThanOrEqual(80);
    expect(Math.abs(end.y - tileCenterUnits(3))).toBeLessThanOrEqual(80);
  });

  it("backs up first when too far past a corner to turn", () => {
    // 550 unit melewati tengah petak (3, 1), padahal harus belok turun di (3, 1).
    const player = playerAt(tileCenterUnits(3) + 550, tileCenterUnits(1));
    expect(steerAlongPath(player, [{ x: 3, y: 2 }]).direction).toBe("left");
    const end = follow(player, [{ x: 3, y: 2 }, { x: 3, y: 3 }]);
    expect(end.x).toBe(tileCenterUnits(3));
  });

  it("works at the maximum speed", () => {
    const path = [
      { x: 2, y: 1 },
      { x: 3, y: 1 },
      { x: 3, y: 2 },
      { x: 3, y: 3 },
    ];
    expect(() => follow(playerAt(tileCenterUnits(1), tileCenterUnits(1), 140), path)).not.toThrow();
  });
});
