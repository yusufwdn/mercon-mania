import { describe, expect, it } from "vitest";
import { inviteLink, serverUrl } from "./serverUrl";

describe("serverUrl", () => {
  it("uses the page host with the server port", () => {
    expect(serverUrl({ protocol: "http:", hostname: "localhost" }, undefined)).toBe("ws://localhost:8787");
    expect(serverUrl({ protocol: "http:", hostname: "192.168.1.5" }, "")).toBe("ws://192.168.1.5:8787");
    expect(serverUrl({ protocol: "https:", hostname: "mercon.example" }, undefined)).toBe("wss://mercon.example:8787");
    expect(serverUrl({ protocol: "http:", hostname: "::1" }, undefined)).toBe("ws://[::1]:8787");
  });

  it("prefers a configured address", () => {
    expect(serverUrl({ protocol: "http:", hostname: "localhost" }, "wss://room.example")).toBe("wss://room.example");
  });

  it("builds an invite link from the current page", () => {
    expect(inviteLink({ origin: "http://localhost:5173", pathname: "/" }, "KTPB")).toBe("http://localhost:5173/?room=KTPB");
  });
});
