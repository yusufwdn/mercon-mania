import { describe, expect, it } from "vitest";
import { inviteLink, type PageLocation, serverUrl } from "./serverUrl";

describe("serverUrl", () => {
  /** Lokasi halaman tanpa port, seperti window.location di http://<hostname>/. */
  function page(protocol: string, hostname: string, host = hostname): PageLocation {
    return { protocol, hostname, host };
  }

  it("uses the page host with the server port during development", () => {
    expect(serverUrl(page("http:", "localhost", "localhost:5173"), undefined, false)).toBe("ws://localhost:8787");
    expect(serverUrl(page("http:", "192.168.1.5", "192.168.1.5:5173"), "", false)).toBe("ws://192.168.1.5:8787");
    expect(serverUrl(page("https:", "mercon.example"), undefined, false)).toBe("wss://mercon.example:8787");
    expect(serverUrl(page("http:", "::1", "[::1]:5173"), undefined, false)).toBe("ws://[::1]:8787");
  });

  it("uses the page origin in a production build", () => {
    expect(serverUrl(page("https:", "mercon-mania.onrender.com"), undefined, true)).toBe("wss://mercon-mania.onrender.com");
    expect(serverUrl(page("http:", "localhost", "localhost:8790"), undefined, true)).toBe("ws://localhost:8790");
  });

  it("prefers a configured address", () => {
    expect(serverUrl(page("http:", "localhost"), "wss://room.example", true)).toBe("wss://room.example");
  });

  it("builds an invite link from the current page", () => {
    expect(inviteLink({ origin: "http://localhost:5173", pathname: "/" }, "KTPB")).toBe("http://localhost:5173/?room=KTPB");
  });
});
