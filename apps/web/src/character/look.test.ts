import { describe, expect, it } from "vitest";
import {
  ACCESSORIES,
  BOTTOM_STYLES,
  CLOTH_COLORS,
  defaultLook,
  HAIR_STYLES,
  HEADWEARS,
  isHairVisible,
  parseLook,
  randomLook,
  SKIN_TONES,
  TOP_STYLES,
  type CharacterLook,
} from "./look";

/** true kalau semua pilihan di look ada di daftar dan palet. */
function isLookInCatalog(look: CharacterLook): boolean {
  const inPalette = (index: number, length: number) => Number.isInteger(index) && index >= 0 && index < length;
  return (
    inPalette(look.skin, SKIN_TONES.length) &&
    inPalette(look.headwearColor, CLOTH_COLORS.length) &&
    inPalette(look.topColor, CLOTH_COLORS.length) &&
    inPalette(look.bottomColor, CLOTH_COLORS.length) &&
    HAIR_STYLES.includes(look.hair) &&
    HEADWEARS.includes(look.headwear) &&
    TOP_STYLES.includes(look.top) &&
    BOTTOM_STYLES.includes(look.bottom) &&
    ACCESSORIES.includes(look.accessory)
  );
}

describe("randomLook", () => {
  it("gives the same outfit for the same round seed and player", () => {
    expect(randomLook(2026, 3)).toEqual(randomLook(2026, 3));
  });

  it("gives different outfits to different players in one round", () => {
    const looks = [1, 2, 3, 4, 5, 6, 7].map((id) => JSON.stringify(randomLook(2026, id)));
    expect(new Set(looks).size).toBe(7);
  });

  it("only picks options from the catalog, and over many rounds uses every option", () => {
    const looks = Array.from({ length: 400 }, (_, index) => randomLook(index, index % 8));

    expect(looks.every(isLookInCatalog)).toBe(true);
    expect(new Set(looks.map((look) => look.hair)).size).toBe(HAIR_STYLES.length);
    expect(new Set(looks.map((look) => look.headwear)).size).toBe(HEADWEARS.length);
    expect(new Set(looks.map((look) => look.top)).size).toBe(TOP_STYLES.length);
    expect(new Set(looks.map((look) => look.bottom)).size).toBe(BOTTOM_STYLES.length);
    expect(new Set(looks.map((look) => look.accessory)).size).toBe(ACCESSORIES.length);
    expect(new Set(looks.map((look) => look.topColor)).size).toBe(CLOTH_COLORS.length);
  });
});

describe("defaultLook", () => {
  it("gives P1 and P2 different, valid outfits", () => {
    expect(isLookInCatalog(defaultLook(0))).toBe(true);
    expect(isLookInCatalog(defaultLook(1))).toBe(true);
    expect(defaultLook(0)).not.toEqual(defaultLook(1));
  });

  it("returns a copy, so editing it does not change the default", () => {
    const look = defaultLook(0);
    look.topColor = 0;
    expect(defaultLook(0).topColor).not.toBe(0);
  });
});

describe("isHairVisible", () => {
  it("hides hair only under a kerudung", () => {
    expect(HEADWEARS.filter((headwear) => !isHairVisible(headwear))).toEqual(["kerudung"]);
  });
});

describe("parseLook", () => {
  it("accepts a valid look and drops unknown fields", () => {
    const look = defaultLook(0);
    expect(parseLook({ ...look, favoriteFood: "ketupat" })).toEqual(look);
  });

  it("survives a round trip through JSON, as in localStorage", () => {
    const look = randomLook(7, 2);
    expect(parseLook(JSON.parse(JSON.stringify(look)))).toEqual(look);
  });

  it("rejects data that is not a look", () => {
    expect(parseLook(null)).toBeNull();
    expect(parseLook("pendek")).toBeNull();
    expect(parseLook({})).toBeNull();
  });

  it("rejects an option or color that is not in the catalog", () => {
    const look = defaultLook(0);
    expect(parseLook({ ...look, hair: "mohawk" })).toBeNull();
    expect(parseLook({ ...look, topColor: CLOTH_COLORS.length })).toBeNull();
    expect(parseLook({ ...look, skin: 1.5 })).toBeNull();
    expect(parseLook({ ...look, bottomColor: "1" })).toBeNull();
  });
});
