import { describe, expect, it } from "vitest";
import { Rng } from "./rng";

/** Mengambil `count` angka pertama dari RNG dengan seed tertentu. */
function firstFloats(seed: number, count: number): number[] {
  const rng = new Rng(seed);
  const values: number[] = [];
  for (let i = 0; i < count; i++) {
    values.push(rng.nextFloat());
  }
  return values;
}

describe("Rng", () => {
  it("produces the same sequence for the same seed", () => {
    expect(firstFloats(42, 10)).toEqual(firstFloats(42, 10));
  });

  it("produces a different sequence for a different seed", () => {
    expect(firstFloats(42, 10)).not.toEqual(firstFloats(43, 10));
  });

  it("keeps nextFloat within [0, 1)", () => {
    for (const value of firstFloats(7, 1000)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("keeps nextInt within [0, max) and hits every value", () => {
    const rng = new Rng(123);
    const seen = new Set<number>();
    for (let i = 0; i < 600; i++) {
      const value = rng.nextInt(6);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(6);
      seen.add(value);
    }
    expect(seen.size).toBe(6);
  });

  it("returns true from chance() at roughly the given rate", () => {
    const rng = new Rng(99);
    let hits = 0;
    const trials = 10000;
    for (let i = 0; i < trials; i++) {
      if (rng.chance(0.3)) {
        hits++;
      }
    }
    // Toleransi lebar supaya test tidak rapuh, tetapi tetap menangkap bug besar.
    expect(hits / trials).toBeGreaterThan(0.27);
    expect(hits / trials).toBeLessThan(0.33);
  });

  it("rejects invalid arguments", () => {
    expect(() => new Rng(1.5)).toThrow();
    expect(() => new Rng(1).nextInt(0)).toThrow();
    expect(() => new Rng(1).chance(1.5)).toThrow();
  });
});
