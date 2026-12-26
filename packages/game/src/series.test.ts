import { describe, expect, it } from "vitest";
import {
  createSeries,
  isDecidingRound,
  recordRound,
  roundWinner,
  seriesChampion,
  winsNeeded,
  type SeriesState,
} from "./series";
import type { RoundResult } from "./state";

const win = (winnerId: number): RoundResult => ({ reason: "lastStanding", winnerId });
const draw: RoundResult = { reason: "allBurned" };

/** Mencatat beberapa hasil ronde berurutan. */
function play(series: SeriesState, results: RoundResult[]): SeriesState {
  return results.reduce(recordRound, series);
}

describe("winsNeeded", () => {
  it("needs more than half of the rounds", () => {
    expect([1, 3, 5].map(winsNeeded)).toEqual([1, 2, 3]);
  });
});

describe("roundWinner", () => {
  it("gives the point to the last player standing or a lone survivor at time up", () => {
    expect(roundWinner(win(2))).toBe(2);
    expect(roundWinner({ reason: "timeUp", survivorIds: [4] })).toBe(4);
  });

  it("gives no point for a draw", () => {
    expect(roundWinner(draw)).toBeNull();
    expect(roundWinner({ reason: "timeUp", survivorIds: [1, 3] })).toBeNull();
  });
});

describe("series", () => {
  it("crowns the first player to reach a majority, without playing the rest", () => {
    const series = play(createSeries(3, 4), [win(1), win(1)]);
    expect(series.wins).toEqual([0, 2, 0, 0]);
    expect(seriesChampion(series)).toBe(1);
  });

  it("keeps going while nobody has a majority and rounds are left", () => {
    const series = play(createSeries(3, 4), [win(0), win(2)]);
    expect(seriesChampion(series)).toBeNull();
    expect(isDecidingRound(series)).toBe(false);
  });

  it("plays a deciding round when the top score is tied after all rounds", () => {
    const tied = play(createSeries(3, 4), [win(0), win(2), draw]);
    expect(seriesChampion(tied)).toBeNull();
    expect(isDecidingRound(tied)).toBe(true);

    expect(seriesChampion(recordRound(tied, win(2)))).toBe(2);
  });

  it("crowns the only leader after all rounds even without a majority", () => {
    const series = play(createSeries(3, 4), [win(3), draw, draw]);
    expect(seriesChampion(series)).toBe(3);
  });

  it("keeps playing deciding rounds while every round is a draw", () => {
    const series = play(createSeries(1, 2), [draw, draw]);
    expect(seriesChampion(series)).toBeNull();
    expect(isDecidingRound(series)).toBe(true);
  });

  it("rejects invalid settings", () => {
    expect(() => createSeries(0, 4)).toThrow();
    expect(() => createSeries(3, 0)).toThrow();
  });
});
