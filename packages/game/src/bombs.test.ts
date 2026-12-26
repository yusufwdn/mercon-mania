import { describe, expect, it } from "vitest";
import { FLAME_TICKS, FUSE_TICKS } from "./bombs";
import { getTile } from "./map";
import { tick } from "./match";
import { NO_INPUT, type GameState, type PlayerInput, type TickResult } from "./state";
import { makeBomb, makeState, PRESS_BOMB } from "./testing/makeState";
import { mapFromAscii } from "./testing/mapFromAscii";
import { tileCenterUnits } from "./units";

// Peta terbuka 9 x 9 tanpa tiang, supaya bentuk ledakan mudah dihitung.
const OPEN = mapFromAscii([
  "#########",
  "#.......#",
  "#.......#",
  "#.......#",
  "#.......#",
  "#.......#",
  "#.......#",
  "#.......#",
  "#########",
]);

/** Menjalankan tick berkali-kali dengan input yang sama, mengumpulkan semua event. */
function run(state: GameState, ticks: number, inputs: PlayerInput[] = []): TickResult {
  let current: TickResult = { state, events: [] };
  const events = [];
  for (let i = 0; i < ticks; i++) {
    current = tick(current.state, inputs);
    events.push(...current.events);
  }
  return { state: current.state, events };
}

/** Daftar petak berapi sebagai string "x,y", diurutkan supaya mudah dibandingkan. */
function flameTiles(state: GameState): string[] {
  return state.flames.map((flame) => `${flame.tileX},${flame.tileY}`).sort();
}

describe("placing bombs", () => {
  it("places a bomb on the tile under the player", () => {
    const { state, events } = tick(makeState(OPEN, [{ tileX: 3, tileY: 4 }]), [PRESS_BOMB]);
    expect(state.bombs).toHaveLength(1);
    expect(state.bombs[0]).toMatchObject({ ownerId: 0, tileX: 3, tileY: 4, fuseTicks: FUSE_TICKS });
    expect(events).toContainEqual({ type: "bombPlaced", bombId: 100, kind: "mercon", tileX: 3, tileY: 4 });
  });

  it("copies the player's range into the bomb", () => {
    const { state } = tick(makeState(OPEN, [{ tileX: 3, tileY: 4, bombRange: 5 }]), [PRESS_BOMB]);
    expect(state.bombs[0]?.range).toBe(5);
  });

  it("does not place a second bomb beyond the player's capacity", () => {
    const start = makeState(OPEN, [{ tileX: 3, tileY: 4 }], [makeBomb(1, 0, 6, 6, 100)]);
    expect(tick(start, [PRESS_BOMB]).state.bombs).toHaveLength(1);
  });

  it("allows more bombs with a higher capacity", () => {
    const start = makeState(OPEN, [{ tileX: 3, tileY: 4, bombCapacity: 2 }], [makeBomb(1, 0, 6, 6, 100)]);
    expect(tick(start, [PRESS_BOMB]).state.bombs).toHaveLength(2);
  });

  it("does not stack two bombs on the same tile", () => {
    const start = makeState(OPEN, [{ tileX: 3, tileY: 4, bombCapacity: 3 }], [makeBomb(1, 0, 3, 4, 100)]);
    expect(tick(start, [PRESS_BOMB]).state.bombs).toHaveLength(1);
  });

  it("does not let a burned player place bombs", () => {
    const start = makeState(OPEN, [{ tileX: 3, tileY: 4, status: "burned" }]);
    expect(tick(start, [PRESS_BOMB]).state.bombs).toHaveLength(0);
  });
});

describe("bombs and movement", () => {
  it("lets the owner walk off the bomb they are standing on", () => {
    let state = tick(makeState(OPEN, [{ tileX: 3, tileY: 4 }]), [PRESS_BOMB]).state;
    state = run(state, 10, [{ move: "right", placeBomb: false }]).state;
    expect(state.players[0]?.x).toBe(tileCenterUnits(3) + 800);
  });

  it("blocks other players from walking into a bomb", () => {
    // Pemain 0 di (2, 4) berjalan ke kanan, mercon di (3, 4).
    const start = makeState(OPEN, [{ tileX: 2, tileY: 4 }], [makeBomb(1, 5, 3, 4, 100)]);
    const { state } = run(start, 10, [{ move: "right", placeBomb: false }]);
    expect(state.players[0]?.x).toBe(tileCenterUnits(2));
  });
});

describe("explosions", () => {
  it("explodes exactly when the fuse runs out", () => {
    const start = makeState(OPEN, [], [makeBomb(1, 0, 4, 4, 3)]);
    const afterTwo = run(start, 2);
    expect(afterTwo.state.bombs).toHaveLength(1);
    const afterThree = run(start, 3);
    expect(afterThree.state.bombs).toHaveLength(0);
    expect(afterThree.events).toContainEqual({ type: "bombExploded", bombId: 1, tileX: 4, tileY: 4 });
  });

  it("burns a plus shape of 9 tiles with range 2 in the open", () => {
    const { state } = tick(makeState(OPEN, [], [makeBomb(1, 0, 4, 4, 1)]), []);
    expect(flameTiles(state)).toEqual(
      ["4,4", "5,4", "6,4", "3,4", "2,4", "4,5", "4,6", "4,3", "4,2"].sort(),
    );
  });

  it("stops at a hard wall without burning it", () => {
    const map = mapFromAscii([
      "#######",
      "#.....#",
      "#.#...#",
      "#.....#",
      "#######",
    ]);
    // Mercon di (2, 1), dinding (2, 2) di bawahnya dan pinggir (2, 0) di atasnya.
    const { state } = tick(makeState(map, [], [makeBomb(1, 0, 2, 1, 1)]), []);
    expect(flameTiles(state)).toEqual(["1,1", "2,1", "3,1", "4,1"].sort());
  });

  it("destroys the first crate in each direction and stops there", () => {
    const map = mapFromAscii([
      "#######",
      "#.cc..#",
      "#######",
    ]);
    // Mercon di (1, 1) jangkauan 3: kardus (2, 1) hancur, kardus (3, 1) selamat.
    const { state, events } = tick(makeState(map, [], [makeBomb(1, 0, 1, 1, 1, 3)]), []);
    expect(getTile(state.map, 2, 1)).toBe("floor");
    expect(getTile(state.map, 3, 1)).toBe("crate");
    expect(flameTiles(state)).toEqual(["1,1"]);
    expect(events).toContainEqual({ type: "crateDestroyed", tileX: 2, tileY: 1 });
  });

  it("does not let two bombs destroy the same crate row in one tick", () => {
    const map = mapFromAscii([
      "########",
      "#..cc..#",
      "########",
    ]);
    // Dua mercon meledak bersamaan dari kiri; kardus pertama menghalangi keduanya.
    const bombs = [makeBomb(1, 0, 1, 1, 1, 5), makeBomb(2, 0, 2, 1, 1, 5)];
    const { state } = tick(makeState(map, [], bombs), []);
    expect(getTile(state.map, 3, 1)).toBe("floor");
    expect(getTile(state.map, 4, 1)).toBe("crate");
  });

  it("sets off other bombs caught in the blast in the same tick", () => {
    // Mercon 1 meledak sekarang, mercon 2 (sumbu panjang) ada di jangkauannya,
    // mercon 3 hanya terjangkau oleh mercon 2.
    const bombs = [makeBomb(1, 0, 2, 4, 1), makeBomb(2, 0, 4, 4, 100), makeBomb(3, 0, 4, 6, 100)];
    const { state, events } = tick(makeState(OPEN, [], bombs), []);
    expect(state.bombs).toHaveLength(0);
    const exploded = events.filter((event) => event.type === "bombExploded");
    expect(exploded).toHaveLength(3);
  });

  it("keeps flames for half a second, then clears them", () => {
    const start = makeState(OPEN, [], [makeBomb(1, 0, 4, 4, 1)]);
    expect(run(start, FLAME_TICKS).state.flames.length).toBeGreaterThan(0);
    expect(run(start, FLAME_TICKS + 1).state.flames).toHaveLength(0);
  });

  it("frees the owner's bomb slot after the explosion", () => {
    const start = makeState(OPEN, [{ tileX: 1, tileY: 1 }], [makeBomb(1, 0, 6, 6, 1)]);
    const afterBoom = run(start, FLAME_TICKS + 1).state;
    expect(tick(afterBoom, [PRESS_BOMB]).state.bombs).toHaveLength(1);
  });
});

describe("burning", () => {
  it("burns a player standing in the blast", () => {
    const start = makeState(OPEN, [{ tileX: 5, tileY: 4 }], [makeBomb(1, 0, 4, 4, 1)]);
    const { state, events } = tick(start, []);
    expect(state.players[0]?.status).toBe("burned");
    expect(events).toContainEqual({ type: "playerBurned", playerId: 0 });
  });

  it("burns the owner too", () => {
    const start = makeState(OPEN, [{ tileX: 4, tileY: 4 }], [makeBomb(1, 0, 4, 4, 1)]);
    expect(tick(start, []).state.players[0]?.status).toBe("burned");
  });

  it("does not burn a player outside the range", () => {
    const start = makeState(OPEN, [{ tileX: 7, tileY: 4 }], [makeBomb(1, 0, 4, 4, 1)]);
    expect(tick(start, []).state.players[0]?.status).toBe("alive");
  });

  it("does not burn a player hiding diagonally", () => {
    const start = makeState(OPEN, [{ tileX: 5, tileY: 5 }], [makeBomb(1, 0, 4, 4, 1)]);
    expect(tick(start, []).state.players[0]?.status).toBe("alive");
  });

  it("burns a player who walks into lingering flames", () => {
    // Pemain di (7, 4) berjalan ke kiri menuju api di (6, 4).
    let state = tick(makeState(OPEN, [{ tileX: 7, tileY: 4 }], [makeBomb(1, 0, 4, 4, 1)]), []).state;
    expect(state.players[0]?.status).toBe("alive");
    state = run(state, 10, [{ move: "left", placeBomb: false }]).state;
    expect(state.players[0]?.status).toBe("burned");
  });

  it("stops a burned player from moving", () => {
    const start = makeState(OPEN, [{ tileX: 3, tileY: 4, status: "burned" }]);
    const { state } = run(start, 5, [{ move: "right", placeBomb: false }]);
    expect(state.players[0]?.x).toBe(tileCenterUnits(3));
  });

  it("reports each burned player only once", () => {
    const start = makeState(OPEN, [{ tileX: 5, tileY: 4 }], [makeBomb(1, 0, 4, 4, 1)]);
    const { events } = run(start, 10, [NO_INPUT]);
    expect(events.filter((event) => event.type === "playerBurned")).toHaveLength(1);
  });
});
