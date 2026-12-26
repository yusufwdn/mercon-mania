import { describe, expect, it } from "vitest";
import { activeTicks, HAZARD_WARNING_TICKS, type HazardState } from "@mercon-mania/game";
import { blackoutDarkness, motorcadeBikeColumn, wallJumpHeight } from "./hazardTimeline";

const WIDTH = 21;

function hazard(kind: HazardState["kind"], direction: 1 | -1 = 1): HazardState {
  return { kind, seed: 1, nextTick: 9999, current: { startTick: 0, row: 3, direction }, count: 1 };
}

describe("blackoutDarkness", () => {
  const blackout = hazard("blackout");
  const active = (elapsed: number): number => blackoutDarkness(blackout, HAZARD_WARNING_TICKS + elapsed, 0, WIDTH);

  it("fades in, stays dark, and fades out at the end", () => {
    expect(active(0)).toBe(0);
    expect(active(5)).toBeCloseTo(1 / 3);
    expect(active(100)).toBe(1);
    expect(active(activeTicks("blackout", WIDTH) - 5)).toBeCloseTo(1 / 3);
  });

  it("only flickers during the warning", () => {
    const levels = new Set([0, 100, 200, 300, 400, 500].map((ms) => blackoutDarkness(blackout, 10, ms, WIDTH)));
    expect([...levels].every((level) => level === 0 || level === 0.6)).toBe(true);
  });

  it("is always light for other hazards", () => {
    expect(blackoutDarkness(hazard("tide"), HAZARD_WARNING_TICKS + 100, 0, WIDTH)).toBe(0);
    expect(blackoutDarkness(null, 100, 0, WIDTH)).toBe(0);
  });
});

describe("motorcadeBikeColumn", () => {
  it("puts the lead bike where the game puts the motorcade head", () => {
    const occurrence = { startTick: 0, row: 3, direction: 1 as const };
    expect(motorcadeBikeColumn(occurrence, WIDTH, HAZARD_WARNING_TICKS + 12, 6, 0)).toBe(3);
    expect(motorcadeBikeColumn(occurrence, WIDTH, HAZARD_WARNING_TICKS + 12, 6, 1)).toBeCloseTo(2.1);
  });

  it("shows the bikes in the street just before they enter, not during the whole warning", () => {
    const occurrence = { startTick: 0, row: 3, direction: -1 as const };
    expect(motorcadeBikeColumn(occurrence, WIDTH, 10, 6, 0)).toBeNull();
    expect(motorcadeBikeColumn(occurrence, WIDTH, HAZARD_WARNING_TICKS - 6, 6, 0)).toBe(WIDTH - 1);
  });
});

describe("wallJumpHeight", () => {
  it("lifts the bikes over the border walls only", () => {
    expect(wallJumpHeight(0, WIDTH)).toBeCloseTo(0.9);
    expect(wallJumpHeight(WIDTH - 1, WIDTH)).toBeCloseTo(0.9);
    expect(wallJumpHeight(5, WIDTH)).toBe(0);
  });
});
