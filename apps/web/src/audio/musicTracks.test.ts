import { createMatch, GANG_KAMPUNG_CONFIG, TICKS_PER_SECOND } from "@mercon-mania/game";
import { describe, expect, it } from "vitest";
import { FINAL_STRETCH_SECONDS, isFinalStretch, trackForRound } from "./musicTracks";

describe("trackForRound", () => {
  it("alternates the two songs round by round", () => {
    expect([0, 1, 2, 3].map((round) => trackForRound("bergantian", round))).toEqual([
      "pawaiTakbiran",
      "koploJenaka",
      "pawaiTakbiran",
      "koploJenaka",
    ]);
  });

  it("always plays the chosen song when one is picked", () => {
    expect([0, 1, 2].map((round) => trackForRound("koploJenaka", round))).toEqual([
      "koploJenaka",
      "koploJenaka",
      "koploJenaka",
    ]);
  });
});

describe("isFinalStretch", () => {
  const round = createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount: 2, roundSeconds: 120 }, 1);
  const stretchStart = round.timeLimitTicks - FINAL_STRETCH_SECONDS * TICKS_PER_SECOND;

  it("turns on for the last 30 seconds of a running round", () => {
    expect(isFinalStretch({ ...round, tick: stretchStart - 1 })).toBe(false);
    expect(isFinalStretch({ ...round, tick: stretchStart })).toBe(true);
    expect(isFinalStretch({ ...round, tick: round.timeLimitTicks - 1 })).toBe(true);
  });

  it("stays off once the round has ended", () => {
    expect(isFinalStretch({ ...round, tick: round.timeLimitTicks, phase: "ended" })).toBe(false);
  });
});
