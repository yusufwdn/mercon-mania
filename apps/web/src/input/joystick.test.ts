import { describe, expect, it } from "vitest";
import { clampToRadius, DEAD_ZONE_PX, joystickDirection, JOYSTICK_RADIUS_PX } from "./joystick";

describe("joystickDirection", () => {
  it("returns null inside the dead zone", () => {
    expect(joystickDirection(0, 0, null)).toBeNull();
    expect(joystickDirection(DEAD_ZONE_PX - 1, 0, null)).toBeNull();
    expect(joystickDirection(10, 10, "right")).toBeNull();
  });

  it("maps screen axes to game directions", () => {
    expect(joystickDirection(40, 0, null)).toBe("right");
    expect(joystickDirection(-40, 0, null)).toBe("left");
    expect(joystickDirection(0, -40, null)).toBe("up");
    expect(joystickDirection(0, 40, null)).toBe("down");
  });

  it("picks the larger axis when there is no previous direction", () => {
    expect(joystickDirection(40, 45, null)).toBe("down");
    expect(joystickDirection(45, 40, null)).toBe("right");
  });

  it("keeps the previous direction near the diagonal", () => {
    expect(joystickDirection(40, 45, "right")).toBe("right");
    expect(joystickDirection(45, 40, "down")).toBe("down");
  });

  it("switches once the other axis is clearly larger", () => {
    expect(joystickDirection(40, 55, "right")).toBe("down");
    expect(joystickDirection(55, -40, "up")).toBe("right");
  });

  it("ignores the previous direction when the thumb flips to the opposite side", () => {
    expect(joystickDirection(-40, 5, "right")).toBe("left");
    expect(joystickDirection(5, 40, "up")).toBe("down");
  });
});

describe("clampToRadius", () => {
  it("leaves offsets inside the radius unchanged", () => {
    expect(clampToRadius(10, -20)).toEqual({ x: 10, y: -20 });
  });

  it("scales longer offsets back onto the circle", () => {
    expect(clampToRadius(JOYSTICK_RADIUS_PX * 2, 0)).toEqual({ x: JOYSTICK_RADIUS_PX, y: 0 });
    const point = clampToRadius(300, 400, 50);
    expect(point.x).toBeCloseTo(30);
    expect(point.y).toBeCloseTo(40);
  });
});
