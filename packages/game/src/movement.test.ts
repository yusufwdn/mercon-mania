import { describe, expect, it } from "vitest";
import { getTile } from "./map";
import { CORNER_TOLERANCE_UNITS, movePlayer } from "./movement";
import { Rng } from "./rng";
import type { Direction, PlayerState } from "./state";
import { mapFromAscii } from "./testing/mapFromAscii";
import { TILE_UNITS, tileCenterUnits, unitsToTile } from "./units";

// Peta uji kecil dengan pola tiang yang sama seperti peta asli.
//   x: 0123456
const MAP = mapFromAscii([
  "#######", // y 0
  "#.....#", // y 1
  "#.#.#c#", // y 2   kardus di (5, 2)
  "#.....#", // y 3
  "#######", // y 4
]);

const SPEED = 80;

/** Membuat pemain yang berdiri tepat di tengah petak (tileX, tileY), lalu digeser. */
function playerAt(tileX: number, tileY: number, shiftX = 0, shiftY = 0): PlayerState {
  return {
    id: 0,
    x: tileCenterUnits(tileX) + shiftX,
    y: tileCenterUnits(tileY) + shiftY,
    facing: "down",
    speed: SPEED,
    status: "alive",
    riseTicks: 0,
    cabeCooldownTicks: 0,
    bombCapacity: 1,
    bombRange: 2,
    blastType: "plus",
    canKick: false,
    envelopes: 0,
    invulnerableTicks: 0,
  };
}

/** Menjalankan movePlayer berulang dengan arah yang sama. */
function moveRepeatedly(player: PlayerState, direction: Direction, ticks: number): PlayerState {
  let current = player;
  for (let i = 0; i < ticks; i++) {
    current = movePlayer(current, direction, MAP);
  }
  return current;
}

describe("movePlayer in a straight lane", () => {
  it("moves 80 units per tick along an open row", () => {
    const moved = movePlayer(playerAt(1, 1), "right", MAP);
    expect(moved.x).toBe(tileCenterUnits(1) + 80);
    expect(moved.y).toBe(tileCenterUnits(1));
  });

  it("does not move when no direction is pressed", () => {
    const player = playerAt(1, 1);
    expect(movePlayer(player, null, MAP)).toBe(player);
  });

  it("stays put when the next tile is a wall", () => {
    const player = playerAt(1, 1);
    const moved = movePlayer(player, "up", MAP);
    expect(moved.x).toBe(player.x);
    expect(moved.y).toBe(player.y);
    expect(moved.facing).toBe("up");
  });

  it("stops exactly at the tile center in front of a wall", () => {
    // Petak (5, 1) adalah ujung kanan baris 1, kanannya tembok pinggir.
    const end = moveRepeatedly(playerAt(1, 1), "right", 200);
    expect(end.x).toBe(tileCenterUnits(5));
  });

  it("stops in front of a crate", () => {
    // Dari (5, 1) turun: (5, 2) kardus.
    const moved = moveRepeatedly(playerAt(5, 1), "down", 10);
    expect(moved.y).toBe(tileCenterUnits(1));
  });

  it("never moves the cross axis while moving straight", () => {
    const end = moveRepeatedly(playerAt(1, 3), "right", 20);
    expect(end.y).toBe(tileCenterUnits(3));
  });
});

describe("movePlayer corner sliding", () => {
  it("slides toward the column center before turning", () => {
    // Pemain di baris 1, 300 unit lewat dari tengah kolom 3, menekan bawah.
    // (3, 2) lantai, jadi x digeser 80 mendekati tengah kolom.
    const moved = movePlayer(playerAt(3, 1, 300), "down", MAP);
    expect(moved.x).toBe(tileCenterUnits(3) + 220);
    expect(moved.y).toBe(tileCenterUnits(1));
  });

  it("uses leftover movement to start turning in the same tick", () => {
    // Meleset 50: 50 dipakai untuk geser, sisa 30 dipakai untuk turun.
    const moved = movePlayer(playerAt(3, 1, 50), "down", MAP);
    expect(moved.x).toBe(tileCenterUnits(3));
    expect(moved.y).toBe(tileCenterUnits(1) + 30);
  });

  it("works in the negative direction too", () => {
    const moved = movePlayer(playerAt(3, 1, -50), "down", MAP);
    expect(moved.x).toBe(tileCenterUnits(3));
    expect(moved.y).toBe(tileCenterUnits(1) + 30);
  });

  it("ignores the turn when too far from the lane center", () => {
    const player = playerAt(3, 1, CORNER_TOLERANCE_UNITS + 20);
    const moved = movePlayer(player, "down", MAP);
    expect(moved.x).toBe(player.x);
    expect(moved.y).toBe(player.y);
  });

  it("ignores the turn when the target tile is blocked", () => {
    // Kolom 2 di baris 2 adalah tiang.
    const player = playerAt(2, 1, 100);
    const moved = movePlayer(player, "down", MAP);
    expect(moved.x).toBe(player.x);
    expect(moved.y).toBe(player.y);
  });

  it("eventually turns the corner when the key is held", () => {
    const end = moveRepeatedly(playerAt(3, 1, 300), "down", 40);
    expect(end.x).toBe(tileCenterUnits(3));
    expect(end.y).toBe(tileCenterUnits(3));
  });
});

describe("movePlayer invariants", () => {
  it("keeps the player on a lane and on floor tiles under random input", () => {
    const rng = new Rng(7);
    const directions: Direction[] = ["up", "down", "left", "right"];
    let player = playerAt(1, 1);

    for (let i = 0; i < 5000; i++) {
      // Ganti arah sesekali, kadang diam, supaya mirip pemain sungguhan.
      const roll = rng.nextInt(10);
      const direction = roll < 8 ? (directions[rng.nextInt(4)] ?? null) : null;
      player = movePlayer(player, direction, MAP);

      const onRowCenter = player.y % TILE_UNITS === TILE_UNITS / 2;
      const onColumnCenter = player.x % TILE_UNITS === TILE_UNITS / 2;
      expect(onRowCenter || onColumnCenter).toBe(true);
      expect(getTile(MAP, unitsToTile(player.x), unitsToTile(player.y))).toBe("floor");
    }
  });

  it("does not mutate the input player", () => {
    const player = playerAt(3, 1, 300);
    const snapshot = { ...player };
    movePlayer(player, "down", MAP);
    expect(player).toEqual(snapshot);
  });
});
