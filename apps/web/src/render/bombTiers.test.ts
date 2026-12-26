import { BASE_BOMB_RANGE, MAX_BOMB_RANGE } from "@mercon-mania/game";
import { describe, expect, it } from "vitest";
import { BOMB_TIER_STYLES, bombTier } from "./bombTiers";

describe("bombTier", () => {
  it("maps every possible range to a tier, starting at biasa and ending at dahsyat", () => {
    expect(bombTier(BASE_BOMB_RANGE)).toBe("biasa");
    expect(bombTier(3)).toBe("kuat");
    expect(bombTier(4)).toBe("kuat");
    expect(bombTier(5)).toBe("dahsyat");
    expect(bombTier(MAX_BOMB_RANGE)).toBe("dahsyat");
  });

  it("makes stronger tiers bigger and give them more bands", () => {
    const [biasa, kuat, dahsyat] = [BOMB_TIER_STYLES.biasa, BOMB_TIER_STYLES.kuat, BOMB_TIER_STYLES.dahsyat];
    expect(biasa.scale).toBeLessThan(kuat.scale);
    expect(kuat.scale).toBeLessThan(dahsyat.scale);
    expect(biasa.bands).toBeLessThan(kuat.bands);
    expect(kuat.bands).toBeLessThan(dahsyat.bands);
  });
});
