import { describe, expect, it } from "vitest";
import { tileIndex } from "../map";
import { mapFromAscii } from "../testing/mapFromAscii";
import { countFloorNeighbors, pathTo, searchFrom, UNREACHABLE } from "./pathfinding";

const MAP = mapFromAscii([
  "#######",
  "#...#.#",
  "#.#.#.#",
  "#.....#",
  "#######",
]);
const ANYWHERE = (): boolean => true;
const index = (x: number, y: number): number => tileIndex(MAP.width, x, y);

describe("searchFrom", () => {
  it("counts steps around walls", () => {
    const result = searchFrom(MAP, { x: 1, y: 1 }, 20, ANYWHERE);
    expect(result.distance[index(3, 1)]).toBe(2);
    // (5, 1) hanya bisa dicapai lewat baris bawah: 2 turun + 4 kanan + 2 naik.
    expect(result.distance[index(5, 1)]).toBe(8);
    expect(result.distance[index(2, 2)]).toBe(UNREACHABLE);
  });

  it("lists reachable tiles from nearest to farthest", () => {
    const result = searchFrom(MAP, { x: 1, y: 1 }, 20, ANYWHERE);
    const distances = result.order.map((tile) => result.distance[tile] ?? -1);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
  });

  it("respects the step limit", () => {
    const result = searchFrom(MAP, { x: 1, y: 1 }, 2, ANYWHERE);
    expect(result.distance[index(1, 3)]).toBe(2);
    expect(result.distance[index(2, 3)]).toBe(UNREACHABLE);
  });

  it("does not enter tiles that canEnter rejects", () => {
    const blocked = index(2, 1);
    const result = searchFrom(MAP, { x: 1, y: 1 }, 20, (tile) => tile !== blocked);
    expect(result.distance[index(3, 1)]).toBe(6);
  });
});

describe("pathTo", () => {
  it("builds the tile path without the start tile", () => {
    const result = searchFrom(MAP, { x: 1, y: 1 }, 20, ANYWHERE);
    expect(pathTo(result, index(1, 3))).toEqual([
      { x: 1, y: 2 },
      { x: 1, y: 3 },
    ]);
    expect(pathTo(result, index(1, 1))).toEqual([]);
  });

  it("throws for an unreachable target", () => {
    const result = searchFrom(MAP, { x: 1, y: 1 }, 20, ANYWHERE);
    expect(() => pathTo(result, index(2, 2))).toThrow();
  });
});

describe("countFloorNeighbors", () => {
  it("finds dead ends", () => {
    expect(countFloorNeighbors(MAP, index(5, 1))).toBe(1);
    expect(countFloorNeighbors(MAP, index(3, 3))).toBe(3);
  });
});
