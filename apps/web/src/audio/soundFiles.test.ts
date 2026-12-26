import { describe, expect, it } from "vitest";
import { matchSoundFiles, SOUND_NAMES } from "./soundFiles";

describe("matchSoundFiles", () => {
  it("finds known sounds by file name, whatever the folder and extension", () => {
    const match = matchSoundFiles([
      "../assets/sounds/explosion.mp3",
      "../assets/sounds/crateBreak.ogg",
      "/somewhere/else/envelopeCollected.wav",
    ]);

    expect([...match.found.keys()].sort()).toEqual(["crateBreak", "envelopeCollected", "explosion"]);
    expect(match.found.get("explosion")).toBe("../assets/sounds/explosion.mp3");
    expect(match.unknown).toEqual([]);
  });

  it("reports misspelled names and unsupported extensions instead of ignoring them", () => {
    const match = matchSoundFiles([
      "../assets/sounds/Explosion.mp3",
      "../assets/sounds/explosions.mp3",
      "../assets/sounds/explosion.flac",
    ]);

    expect(match.found.size).toBe(0);
    expect(match.unknown).toHaveLength(3);
  });

  it("knows every sound that has a synth recipe", () => {
    expect(SOUND_NAMES).toContain("cricket");
    expect(SOUND_NAMES).toContain("playerRespawned");
  });
});
