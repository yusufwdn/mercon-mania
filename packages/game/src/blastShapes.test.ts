import { describe, expect, it } from "vitest";
import { computeBlastArea, MAX_ROKET_RANGE } from "./bombs";
import type { TilePos } from "./map";
import { tick } from "./match";
import { makeBomb, makeState, PRESS_BOMB } from "./testing/makeState";
import { mapFromAscii } from "./testing/mapFromAscii";

// Lorong terbuka 15 x 9 tanpa tiang, supaya garis roket muat ke dua arah.
const OPEN = mapFromAscii([
  "###############",
  "#.............#",
  "#.............#",
  "#.............#",
  "#.............#",
  "#.............#",
  "#.............#",
  "#.............#",
  "###############",
]);

// Pola tiang klasik: tiang di x dan y yang keduanya genap.
const PILLARS = mapFromAscii([
  "#########",
  "#.......#",
  "#.#.#.#.#",
  "#.......#",
  "#.#.#.#.#",
  "#.......#",
  "#.#.#.#.#",
  "#.......#",
  "#########",
]);

/** Petak sebagai string "x,y", diurutkan supaya mudah dibandingkan. */
function sorted(tiles: readonly TilePos[]): string[] {
  return tiles.map((tile) => `${tile.x},${tile.y}`).sort();
}

/** Semua petak dari (fromX, y) sampai (toX, y), untuk menulis garis lurus dengan ringkas. */
function row(y: number, fromX: number, toX: number): string[] {
  const tiles: string[] = [];
  for (let x = fromX; x <= toX; x++) {
    tiles.push(`${x},${y}`);
  }
  return tiles;
}

describe("plus blast", () => {
  it("stays the default shape with 9 flame tiles at range 2", () => {
    const area = computeBlastArea(OPEN, makeBomb(1, 0, 7, 4, 0, 2));
    expect(area.flameTiles).toHaveLength(9);
  });
});

describe("roket blast", () => {
  it("fires along its axis only, with 2 extra tiles of range", () => {
    const area = computeBlastArea(OPEN, makeBomb(1, 0, 7, 4, 0, 2, "mercon", "roket", "horizontal"));
    expect(sorted(area.flameTiles)).toEqual(row(4, 3, 11).sort());
  });

  it("fires up and down on the vertical axis", () => {
    const area = computeBlastArea(OPEN, makeBomb(1, 0, 7, 4, 0, 2, "mercon", "roket", "vertical"));
    expect(sorted(area.flameTiles)).toEqual(["7,1", "7,2", "7,3", "7,4", "7,5", "7,6", "7,7"].sort());
  });

  it("caps its range at MAX_ROKET_RANGE", () => {
    const long = mapFromAscii(["#".repeat(25), "#" + ".".repeat(23) + "#", "#".repeat(25)]);
    const area = computeBlastArea(long, makeBomb(1, 0, 12, 1, 0, 8, "mercon", "roket", "horizontal"));
    expect(sorted(area.flameTiles)).toEqual(row(1, 12 - MAX_ROKET_RANGE, 12 + MAX_ROKET_RANGE).sort());
  });

  it("takes its axis from the way the player faces when placing", () => {
    const start = makeState(OPEN, [{ tileX: 7, tileY: 4, blastType: "roket", facing: "up" }]);
    const bomb = tick(start, [PRESS_BOMB]).state.bombs[0];
    expect(bomb).toMatchObject({ blastType: "roket", axis: "vertical" });
  });
});

describe("kincir blast", () => {
  it("jumps over pillars on all four diagonals", () => {
    const area = computeBlastArea(PILLARS, makeBomb(1, 0, 3, 3, 0, 2, "mercon", "kincir"));
    expect(sorted(area.flameTiles)).toEqual(["1,1", "1,5", "3,3", "5,1", "5,5"]);
  });

  it("stops at the arena fence", () => {
    const area = computeBlastArea(PILLARS, makeBomb(1, 0, 1, 1, 0, 2, "mercon", "kincir"));
    expect(sorted(area.flameTiles)).toEqual(["1,1", "3,3"]);
  });

  it("breaks the first crate on a diagonal and stops there", () => {
    const map = mapFromAscii([
      "#########",
      "#.......#",
      "#.......#",
      "#.......#",
      "#.......#",
      "#....c..#",
      "#.......#",
      "#.......#",
      "#########",
    ]);
    const area = computeBlastArea(map, makeBomb(1, 0, 4, 4, 0, 3, "mercon", "kincir"));
    expect(sorted(area.crateTiles)).toEqual(["5,5"]);
    expect(area.flameTiles.some((tile) => tile.x === 6 && tile.y === 6)).toBe(false);
    expect(area.flameTiles).toHaveLength(1 + 3 * 3);
  });
});

describe("tembus blast", () => {
  it("breaks every crate in reach and keeps burning behind them", () => {
    const map = mapFromAscii([
      "#########",
      "#.......#",
      "#...cc..#",
      "#.......#",
      "#########",
    ]);
    const area = computeBlastArea(map, makeBomb(1, 0, 3, 2, 0, 3, "mercon", "tembus"));
    expect(sorted(area.crateTiles)).toEqual(["4,2", "5,2"]);
    // Petak kardus tidak jadi api, supaya power-up yang muncul dari situ selamat.
    expect(sorted(area.flameTiles).filter((tile) => tile.endsWith(",2"))).toEqual(["1,2", "2,2", "3,2", "6,2"]);
  });

  it("still stops at walls", () => {
    const area = computeBlastArea(PILLARS, makeBomb(1, 0, 2, 1, 0, 3, "mercon", "tembus"));
    expect(area.flameTiles.some((tile) => tile.x === 2 && tile.y === 3)).toBe(false);
  });
});

describe("bombs outside the power-up", () => {
  it("gives a pocong's cabe rawit the plus shape", () => {
    const start = makeState(OPEN, [{ tileX: 7, tileY: 4, status: "pocong", blastType: "kincir" }]);
    const bomb = tick(start, [PRESS_BOMB]).state.bombs[0];
    expect(bomb).toMatchObject({ kind: "cabeRawit", blastType: "plus" });
  });

  it("keeps a kicked bomb's shape", () => {
    const bomb = { ...makeBomb(1, 0, 5, 4, 100, 2, "mercon", "kincir"), slide: "right" as const, slideTicks: 1 };
    const moved = tick(makeState(OPEN, [{ tileX: 1, tileY: 1 }], [bomb]), []).state.bombs[0];
    expect(moved?.tileX).toBe(6);
    expect(moved?.blastType).toBe("kincir");
  });
});
