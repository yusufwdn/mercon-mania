import { describe, expect, it } from "vitest";
import { previewFovDeg } from "./CharacterPreview";

describe("previewFovDeg", () => {
  it("keeps the base field of view for a wide preview box", () => {
    expect(previewFovDeg(1.5)).toBe(30);
    expect(previewFovDeg(1)).toBe(30);
  });

  it("widens the field of view for a narrow, tall preview box so the stage still fits", () => {
    expect(previewFovDeg(0.5)).toBeCloseTo(42.2, 1);
  });

  it("widens more as the box gets narrower", () => {
    expect(previewFovDeg(0.3)).toBeGreaterThan(previewFovDeg(0.5));
  });
});
