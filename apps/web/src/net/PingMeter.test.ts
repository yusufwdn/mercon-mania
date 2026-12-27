import { describe, expect, it } from "vitest";
import { PingMeter, pingLevel } from "./PingMeter";

describe("PingMeter", () => {
  it("has no ping before the first pong", () => {
    expect(new PingMeter().pingMs).toBeNull();
  });

  it("takes the first pong as is and smooths later spikes", () => {
    const meter = new PingMeter();
    meter.record(5000, 5050);
    expect(meter.pingMs).toBe(50);
    meter.record(7000, 7150);
    expect(meter.pingMs).toBe(80);
  });

  it("ignores a pong that seems to arrive before it was sent", () => {
    const meter = new PingMeter();
    meter.record(5000, 5040);
    meter.record(9000, 8000);
    expect(meter.pingMs).toBe(40);
  });

  it("colors the ping by how playable it is", () => {
    expect(pingLevel(48)).toBe("good");
    expect(pingLevel(80)).toBe("fair");
    expect(pingLevel(149)).toBe("fair");
    expect(pingLevel(300)).toBe("poor");
  });
});
