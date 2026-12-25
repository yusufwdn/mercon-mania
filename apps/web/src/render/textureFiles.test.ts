import { describe, expect, it } from "vitest";
import { matchTextureFiles } from "./textureFiles";

describe("matchTextureFiles", () => {
  it("finds known textures by file name, whatever the folder and extension", () => {
    const match = matchTextureFiles([
      "../assets/textures/tex_crate_side_1.webp",
      "../assets/textures/tex_gang_floor_1.png",
      "/somewhere/else/tex_fabric_batik.jpg",
    ]);

    expect([...match.found.keys()].sort()).toEqual([
      "tex_crate_side_1",
      "tex_fabric_batik",
      "tex_gang_floor_1",
    ]);
    expect(match.found.get("tex_crate_side_1")).toBe("../assets/textures/tex_crate_side_1.webp");
    expect(match.unknown).toEqual([]);
  });

  it("reports misspelled names and unsupported extensions instead of ignoring them", () => {
    const match = matchTextureFiles([
      "../assets/textures/tex_crate_sides_1.webp",
      "../assets/textures/tex_crate_side_1.gif",
      "../assets/textures/Tex_Crate_Side_1.webp",
    ]);

    expect(match.found.size).toBe(0);
    expect(match.unknown).toHaveLength(3);
  });

  it("does not match a name that only starts like a known one", () => {
    const match = matchTextureFiles(["../assets/textures/tex_crate_side_10.webp"]);
    expect(match.found.size).toBe(0);
  });
});
