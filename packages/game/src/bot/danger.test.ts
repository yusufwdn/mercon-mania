import { describe, expect, it } from "vitest";
import { tileIndex } from "../map";
import { makeBomb } from "../testing/makeState";
import { mapFromAscii } from "../testing/mapFromAscii";
import { computeDangerMap, SAFE } from "./danger";

const OPEN = mapFromAscii([
  "#########",
  "#.......#",
  "#.......#",
  "#.......#",
  "#########",
]);

/** Nilai peta bahaya di petak (x, y). */
function at(danger: { ticksUntilFire: number[] }, x: number, y: number): number | undefined {
  return danger.ticksUntilFire[tileIndex(OPEN.width, x, y)];
}

describe("computeDangerMap", () => {
  it("marks the plus-shaped blast with the bomb's remaining fuse", () => {
    const danger = computeDangerMap(OPEN, [makeBomb(1, 0, 4, 2, 40)], [], true);
    for (const [x, y] of [[4, 2], [5, 2], [6, 2], [3, 2], [2, 2], [4, 1], [4, 3]] as const) {
      expect(at(danger, x, y)).toBe(40);
    }
    expect(at(danger, 7, 2)).toBe(SAFE);
    expect(at(danger, 5, 1)).toBe(SAFE);
  });

  it("marks burning tiles with 0", () => {
    const danger = computeDangerMap(OPEN, [], [{ tileX: 2, tileY: 1, ticksLeft: 10 }], true);
    expect(at(danger, 2, 1)).toBe(0);
  });

  it("brings a chained bomb forward to the earlier fuse", () => {
    // A (sumbu 10) di (2, 2) mengenai B (sumbu 100) di (4, 2). (6, 2) hanya terkena B.
    const bombs = [makeBomb(1, 0, 2, 2, 10), makeBomb(2, 0, 4, 2, 100)];
    expect(at(computeDangerMap(OPEN, bombs, [], true), 6, 2)).toBe(10);
  });

  it("ignores chains when asked to, like an easy bot", () => {
    const bombs = [makeBomb(1, 0, 2, 2, 10), makeBomb(2, 0, 4, 2, 100)];
    expect(at(computeDangerMap(OPEN, bombs, [], false), 6, 2)).toBe(100);
  });

  it("treats a bomb standing in flames as exploding next tick", () => {
    const flames = [{ tileX: 4, tileY: 2, ticksLeft: 5 }];
    const danger = computeDangerMap(OPEN, [makeBomb(1, 0, 4, 2, 100)], flames, true);
    expect(at(danger, 6, 2)).toBe(1);
  });
});
