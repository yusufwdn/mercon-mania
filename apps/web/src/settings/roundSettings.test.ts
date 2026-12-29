import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  describeSettings,
  formatDuration,
  mapForRound,
  matchConfigFor,
  parseSettings,
} from "./roundSettings";
import { createMatch, GANG_KAMPUNG_CONFIG } from "@mercon-mania/game";
import { applyUrlOverrides, giveBlastType, readGivenBlastType } from "./urlOverrides";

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
    const settings = applyUrlOverrides(DEFAULT_SETTINGS, "?players=4&bots=susah&time=70&rounds=1&map=kali");
    expect(settings).toEqual({
      ...DEFAULT_SETTINGS,
      map: "pinggirKali",
      playerCount: 4,
      botDifficulty: "hard",
      roundSeconds: 70,
      totalRounds: 1,
    });
  });

  it("ignores invalid values", () => {
    expect(applyUrlOverrides(DEFAULT_SETTINGS, "?players=12&bots=dewa&time=abc")).toEqual(DEFAULT_SETTINGS);
  });

  it("switches the arena hazards with ?hazards=0 or 1", () => {
    expect(applyUrlOverrides(DEFAULT_SETTINGS, "?hazards=0").arenaHazards).toBe(false);
    expect(applyUrlOverrides({ ...DEFAULT_SETTINGS, arenaHazards: false }, "?hazards=1").arenaHazards).toBe(true);
    expect(applyUrlOverrides(DEFAULT_SETTINGS, "?hazards=yes").arenaHazards).toBe(true);
  });

  it("picks the mode with ?mode=thr or bertahan", () => {
    expect(applyUrlOverrides(DEFAULT_SETTINGS, "?mode=thr").mode).toBe("thr");
    expect(applyUrlOverrides({ ...DEFAULT_SETTINGS, mode: "thr" }, "?mode=bertahan").mode).toBe("survival");
    expect(applyUrlOverrides(DEFAULT_SETTINGS, "?mode=bola").mode).toBe("survival");
  });
});

describe("matchConfigFor", () => {
  it("turns the settings into the round config", () => {
    const config = matchConfigFor({ ...DEFAULT_SETTINGS, powerUps: "banyak", pocong: false }, 1);
    expect(config.rules).toEqual({ pocong: false, spectatorThrows: true, arenaHazards: true });
    expect(config.powerUpDropChance).toBe(0.45);
    expect(config.roundSeconds).toBe(180);
    expect(config.mode).toBe("survival");
  });

  it("passes the THR mode on, and keeps a saved mode", () => {
    expect(matchConfigFor({ ...DEFAULT_SETTINGS, mode: "thr" }, 1).mode).toBe("thr");
    expect(parseSettings({ mode: "thr" }).mode).toBe("thr");
    expect(parseSettings({ mode: "bola" }).mode).toBe("survival");
  });
});

describe("mapForRound", () => {
  it("uses the chosen map, or picks one from the seed when random", () => {
    expect(mapForRound("lapangan", 123).id).toBe("lapangan");
    expect(mapForRound("acak", 7).id).toBe(mapForRound("acak", 7).id);
    const picked = new Set([0, 1, 2, 3, 4, 5].map((seed) => mapForRound("acak", seed).id));
    expect(picked).toEqual(new Set(["gangKampung", "lapangan", "pinggirKali"]));
  });

  it("keeps a saved map choice and drops an unknown one", () => {
    expect(parseSettings({ map: "pinggirKali" }).map).toBe("pinggirKali");
    expect(parseSettings({ map: "pasar" }).map).toBe(DEFAULT_SETTINGS.map);
  });
});

describe("describeSettings", () => {
  it("summarizes the players, rounds, and twists", () => {
    expect(describeSettings(DEFAULT_SETTINGS)).toBe(
      "peta acak  |  1 pemain lawan 7 bot normal  |  3 ronde x 3 menit  |  pocong + lemparan penonton + bahaya arena",
    );
    expect(formatDuration(70)).toBe("1:10");
  });

  it("names the THR mode and leaves out the pocong it does not use", () => {
    expect(describeSettings({ ...DEFAULT_SETTINGS, mode: "thr", map: "lapangan" })).toBe(
      "THR di Lapangan  |  1 pemain lawan 7 bot normal  |  3 ronde x 3 menit  |  lemparan penonton + bahaya arena",
    );
  });
});

describe("?give= blast type", () => {
  it("reads the three blast shape names and ignores the rest", () => {
    expect(readGivenBlastType("?give=kincir")).toBe("kincir");
    expect(readGivenBlastType("?give=bazoka")).toBeNull();
    expect(readGivenBlastType("")).toBeNull();
  });

  it("gives the shape to keyboard players only", () => {
    const state = createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount: 4 }, 1);
    const given = giveBlastType(state, 2, "roket");
    expect(given.players.map((player) => player.blastType)).toEqual(["roket", "roket", "plus", "plus"]);
    expect(giveBlastType(state, 2, null)).toBe(state);
  });
});
