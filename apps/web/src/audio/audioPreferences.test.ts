import { describe, expect, it } from "vitest";
import { DEFAULT_AUDIO_PREFERENCES, parseAudioPreferences } from "./audioPreferences";

describe("parseAudioPreferences", () => {
  it("starts with everything on and alternating songs when nothing is stored", () => {
    expect(parseAudioPreferences(null, null)).toEqual(DEFAULT_AUDIO_PREFERENCES);
  });

  it("keeps sound effects off for a player who muted with M before music existed", () => {
    expect(parseAudioPreferences(null, "1")).toEqual({ effectsOn: false, musicOn: true, music: "bergantian" });
    expect(parseAudioPreferences(null, "0").effectsOn).toBe(true);
  });

  it("reads stored choices and ignores the old key once the new one exists", () => {
    const raw = JSON.stringify({ effectsOn: true, musicOn: false, music: "koploJenaka" });

    expect(parseAudioPreferences(raw, "1")).toEqual({ effectsOn: true, musicOn: false, music: "koploJenaka" });
  });

  it("replaces only the broken fields with defaults", () => {
    const raw = JSON.stringify({ effectsOn: "yes", musicOn: false, music: "dangdutRemix" });

    expect(parseAudioPreferences(raw, null)).toEqual({ effectsOn: true, musicOn: false, music: "bergantian" });
  });

  it("falls back to defaults for text that is not a JSON object", () => {
    expect(parseAudioPreferences("{oops", null)).toEqual(DEFAULT_AUDIO_PREFERENCES);
    expect(parseAudioPreferences("42", null)).toEqual(DEFAULT_AUDIO_PREFERENCES);
    expect(parseAudioPreferences("null", null)).toEqual(DEFAULT_AUDIO_PREFERENCES);
  });
});
