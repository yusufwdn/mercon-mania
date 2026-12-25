import { BoxGeometry, Group, Mesh, MeshStandardMaterial, type Material, type Texture } from "three";
import { getTile, tileIndex, type GameMap } from "@mercon-mania/game";
import { COLORS } from "./palette";
import type { TextureName } from "./textureFiles";
import { getLibraryTexture } from "./textureLibrary";
import { createBrickTexture, createCrateTexture } from "./textures";

/**
 * Ukuran blok dalam unit dunia (1 unit = 1 petak).
 *
 * Blok sengaja lebih pendek dari karakter (sekitar 1,3 unit). Kamera menghadap dari
 * selatan, jadi blok yang tinggi menutupi pemain dan mercon yang berada tepat di utaranya.
 */
const BORDER_HEIGHT = 0.8;
const PILLAR_HEIGHT = 0.6;
const CRATE_WIDTH = 0.82;
const CRATE_HEIGHT = 0.6;

/**
 * Hasil pembangunan peta 3D.
 * - root: Group berisi semua petak.
 * - crates: mesh kardus per indeks petak (y * width + x), supaya kardus yang hancur bisa
 *   langsung dicari dan dihapus dari tampilan.
 */
export interface Map3d {
  root: Group;
  crates: Map<number, Mesh>;
}

/**
 * Membangun peta 3D dari GameMap hasil generateMap.
 *
 * Dipanggil dari: GameView.showMatch() setiap kali ronde baru dimulai.
 * Output: Map3d. GameView menambahkan karakter ke Group yang sama supaya ikut tergeser
 * ke tengah dan bisa dihapus sekaligus.
 * Koordinat: petak (x, y) di grid menjadi posisi (x, 0, y) di dunia 3D, lalu seluruh
 * peta digeser supaya titik tengahnya di (0, 0, 0). Sumbu y Three.js adalah "atas".
 *
 * Geometri dan material dibuat sekali lalu dipakai bersama semua petak sejenis, jadi
 * 315 petak tidak membuat 315 material.
 */
export function buildMap3d(map: GameMap): Map3d {
  const root = new Group();
  const crates = new Map<number, Mesh>();
  root.position.set(-(map.width - 1) / 2, 0, -(map.height - 1) / 2);

  const floorGeometry = new BoxGeometry(1, 0.1, 1);
  const [floorLight, floorDark] = createFloorMaterials();

  const borderGeometry = new BoxGeometry(1, BORDER_HEIGHT, 1);
  const borderSide = texturedMaterial("tex_house_wall_1", 0.9, () =>
    createBrickTexture(COLORS.borderBrick, COLORS.borderBrickLine),
  );
  const borderTop = optionalTexturedMaterial("tex_house_wall_top_1", 0.9) ?? borderSide;
  const borderMaterials = boxFaces(borderSide, borderTop);

  const pillarGeometry = new BoxGeometry(1, PILLAR_HEIGHT, 1);
  const pillarMaterial = texturedMaterial("tex_pillar_1", 0.9, () =>
    createBrickTexture(COLORS.pillarBrick, COLORS.pillarBrickLine),
  );

  const crateGeometry = new BoxGeometry(CRATE_WIDTH, CRATE_HEIGHT, CRATE_WIDTH);
  const crateSide = texturedMaterial("tex_crate_side_1", 0.85, createCrateTexture);
  const crateSideAlt = optionalTexturedMaterial("tex_crate_side_2", 0.85) ?? crateSide;
  const crateTop = optionalTexturedMaterial("tex_crate_top_1", 0.85) ?? crateSide;
  // Dua variasi sisi kardus dipakai berselang-seling supaya deretan kardus tidak seragam.
  const crateFaces = boxFaces(crateSide, crateTop);
  const crateFacesAlt = boxFaces(crateSideAlt, crateTop);

  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const kind = getTile(map, x, y);

      if (kind === "wall") {
        const isBorder = x === 0 || y === 0 || x === map.width - 1 || y === map.height - 1;
        const height = isBorder ? BORDER_HEIGHT : PILLAR_HEIGHT;
        const block = isBorder
          ? new Mesh(borderGeometry, borderMaterials)
          : new Mesh(pillarGeometry, pillarMaterial);
        block.position.set(x, height / 2, y);
        block.castShadow = true;
        block.receiveShadow = true;
        root.add(block);
        continue;
      }

      // Lantai di bawah petak floor dan crate.
      const floor = new Mesh(floorGeometry, (x + y) % 2 === 0 ? floorLight : floorDark);
      floor.position.set(x, -0.05, y);
      floor.receiveShadow = true;
      root.add(floor);

      if (kind === "crate") {
        const crate = new Mesh(crateGeometry, (x + y) % 2 === 0 ? crateFaces : crateFacesAlt);
        crate.position.set(x, CRATE_HEIGHT / 2, y);
        crate.castShadow = true;
        crate.receiveShadow = true;
        root.add(crate);
        crates.set(tileIndex(map.width, x, y), crate);
      }
    }
  }

  return { root, crates };
}

/**
 * Material bertekstur: file dari Google Flow kalau ada, selain itu tekstur canvas dari
 * `fallback`. Tekstur file berwarna asli, jadi warna material dibiarkan putih.
 */
function texturedMaterial(name: TextureName, roughness: number, fallback: () => Texture): MeshStandardMaterial {
  return new MeshStandardMaterial({ map: getLibraryTexture(name) ?? fallback(), roughness });
}

/** Material dari file tekstur, atau null kalau filenya belum ada (pemanggil memakai material lain). */
function optionalTexturedMaterial(name: TextureName, roughness: number): MeshStandardMaterial | null {
  const texture = getLibraryTexture(name);
  return texture === null ? null : new MeshStandardMaterial({ map: texture, roughness });
}

/**
 * Daftar material per sisi untuk BoxGeometry, urutannya ketentuan Three.js:
 * +x, -x, +y (atas), -y (bawah), +z, -z. Atas memakai `top`, sisanya `side`.
 */
function boxFaces(side: Material, top: Material): Material[] {
  return [side, side, top, side, side, side];
}

/**
 * Dua material lantai untuk pola papan catur. Dengan file tekstur: variasi 1 dan 2
 * (atau variasi 1 yang sedikit digelapkan kalau variasi 2 belum ada). Tanpa file: dua
 * warna polos seperti v0.1.
 */
function createFloorMaterials(): [MeshStandardMaterial, MeshStandardMaterial] {
  const first = getLibraryTexture("tex_gang_floor_1");
  if (first === null) {
    return [
      new MeshStandardMaterial({ color: COLORS.floorLight, roughness: 1 }),
      new MeshStandardMaterial({ color: COLORS.floorDark, roughness: 1 }),
    ];
  }
  const second = getLibraryTexture("tex_gang_floor_2");
  return [
    new MeshStandardMaterial({ map: first, roughness: 1 }),
    new MeshStandardMaterial({ map: second ?? first, color: second === null ? 0xd8d8d8 : 0xffffff, roughness: 1 }),
  ];
}
