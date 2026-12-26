import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, describeSettings, formatDuration, matchConfigFor, parseSettings } from "./roundSettings";
import { applyUrlOverrides } from "./urlOverrides";

describe("parseSettings", () => {
  it("reads valid saved settings as they are", () => {
    const saved = { ...DEFAULT_SETTINGS, humanCount: 2, playerCount: 4, totalRounds: 5, pocong: false };
    expect(parseSettings(saved)).toEqual(saved);
  });

  it("replaces only the broken or missing fields with defaults", () => {
    const settings = parseSettings({ playerCount: 99, totalRounds: 5, powerUps: "semua" });
    expect(settings.playerCount).toBe(DEFAULT_SETTINGS.playerCount);
    expect(settings.totalRounds).toBe(5);
    expect(settings.powerUps).toBe(DEFAULT_SETTINGS.powerUps);
    expect(settings.spectatorThrows).toBe(DEFAULT_SETTINGS.spectatorThrows);
  });

  it("returns the defaults for data that is not an object", () => {
    expect(parseSettings("rusak")).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it("never has more keyboard players than players", () => {
    expect(parseSettings({ humanCount: 2, playerCount: 2 }).humanCount).toBe(2);
    expect(applyUrlOverrides({ ...DEFAULT_SETTINGS, humanCount: 2 }, "?players=1").humanCount).toBe(1);
  });
});

describe("applyUrlOverrides", () => {
  it("overrides only the values given in the URL", () => {
    const settings = applyUrlOverrides(DEFAULT_SETTINGS, "?players=4&bots=susah&time=70&rounds=1");
    expect(settings).toEqual({
      ...DEFAULT_SETTINGS,
      playerCount: 4,
      botDifficulty: "hard",
      roundSeconds: 70,
      totalRounds: 1,
    });
  });

  it("ignores invalid values", () => {
    expect(applyUrlOverrides(DEFAULT_SETTINGS, "?players=12&bots=dewa&time=abc")).toEqual(DEFAULT_SETTINGS);
  });
});

describe("matchConfigFor", () => {
  it("turns the settings into the round config", () => {
    const config = matchConfigFor({ ...DEFAULT_SETTINGS, powerUps: "banyak", pocong: false });
    expect(config.rules).toEqual({ pocong: false, spectatorThrows: true });
    expect(config.powerUpDropChance).toBe(0.45);
    expect(config.roundSeconds).toBe(180);
  });
});

describe("describeSettings", () => {
  it("summarizes the players, rounds, and twists", () => {
    expect(describeSettings(DEFAULT_SETTINGS)).toBe(
      "1 pemain lawan 7 bot normal  |  3 ronde x 3 menit  |  pocong + lemparan penonton",
    );
    expect(formatDuration(70)).toBe("1:10");
  });
});
