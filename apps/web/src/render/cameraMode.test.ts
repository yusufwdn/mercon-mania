import { describe, expect, it } from "vitest";
import { advanceCameraBlend, cameraAngleDeg, cameraBlendTarget, CAMERA_SWITCH_MS, nextCameraMode } from "./cameraMode";

describe("camera mode", () => {
  it("toggles between tilted and top", () => {
    expect(nextCameraMode("tilted")).toBe("top");
    expect(nextCameraMode("top")).toBe("tilted");
  });

  it("moves the blend at a fixed speed and stops at the target", () => {
    expect(advanceCameraBlend(0, 1, CAMERA_SWITCH_MS / 4)).toBeCloseTo(0.25);
    expect(advanceCameraBlend(0.9, 1, CAMERA_SWITCH_MS)).toBe(1);
    expect(advanceCameraBlend(1, 0, CAMERA_SWITCH_MS / 2)).toBeCloseTo(0.5);
    expect(advanceCameraBlend(0.1, 0, CAMERA_SWITCH_MS)).toBe(0);
  });

  it("ignores negative frame times", () => {
    expect(advanceCameraBlend(0.5, 1, -100)).toBe(0.5);
  });

  it("maps the blend to the angle with eased ends", () => {
    expect(cameraAngleDeg(cameraBlendTarget("tilted"))).toBe(65);
    expect(cameraAngleDeg(cameraBlendTarget("top"))).toBe(90);
    expect(cameraAngleDeg(0.5)).toBeCloseTo(77.5);
    // Pelan di awal: seperempat jalan baru menggeser kurang dari seperempat sudut.
    expect(cameraAngleDeg(0.25) - 65).toBeLessThan((90 - 65) / 4);
  });
});
