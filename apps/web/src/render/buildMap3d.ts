import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import { getTile, type GameMap } from "@mercon-mania/game";
import { COLORS, PLAYER_COLORS } from "./palette";
import { buildCharacter, type CharacterLook } from "./buildCharacter";
import { createBrickTexture, createCrateTexture } from "./textures";

/**
 * Hasil pembangunan peta 3D.
 * - root: satu Group berisi semuanya, cukup dihapus dari scene untuk mengganti peta.
 * - characters: karakter di titik muncul, disimpan supaya bisa dianimasikan (membal).
 */
export interface Map3d {
  root: Group;
  characters: Group[];
}

/**
 * Tampilan contoh untuk 8 karakter sampai layar kustomisasi dibuat (v0.2). Sekaligus
 * memperlihatkan variasi warna kulit, sarung, dan penutup kepala.
 */
const SAMPLE_LOOKS: Omit<CharacterLook, "top">[] = [
  { skin: 0xf1c9a5, sarung: 0x2e4a7d, headwear: "peci-hitam" },
  { skin: 0xc68e5e, sarung: 0x7d2e2e, headwear: "none" },
  { skin: 0x8d5a3b, sarung: 0x3d6b35, headwear: "peci-putih" },
  { skin: 0xe0ac7e, sarung: 0x5a3d7d, headwear: "kerudung" },
  { skin: 0xa8714a, sarung: 0x7d6a2e, headwear: "topi" },
  { skin: 0x6b4229, sarung: 0x2e6b6b, headwear: "peci-hitam" },
  { skin: 0xf1c9a5, sarung: 0x6b2e5a, headwear: "kerudung" },
  { skin: 0xc68e5e, sarung: 0x3a3a3a, headwear: "topi" },
];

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
 * Membangun peta 3D dari GameMap hasil generateMap.
 *
 * Dipanggil dari: GameView.showMap() setiap kali peta dibuat ulang.
 * Koordinat: petak (x, y) di grid menjadi posisi (x, 0, y) di dunia 3D, lalu seluruh
 * peta digeser supaya titik tengahnya di (0, 0, 0). Sumbu y Three.js adalah "atas".
 *
 * Geometri dan material dibuat sekali lalu dipakai bersama semua petak sejenis, jadi
 * 315 petak tidak membuat 315 material.
 */
export function buildMap3d(map: GameMap): Map3d {
  const root = new Group();
  root.position.set(-(map.width - 1) / 2, 0, -(map.height - 1) / 2);

  const floorGeometry = new BoxGeometry(1, 0.1, 1);
  const floorLight = new MeshStandardMaterial({ color: COLORS.floorLight, roughness: 1 });
  const floorDark = new MeshStandardMaterial({ color: COLORS.floorDark, roughness: 1 });

  const borderGeometry = new BoxGeometry(1, BORDER_HEIGHT, 1);
  const borderMaterial = new MeshStandardMaterial({
    map: createBrickTexture(COLORS.borderBrick, COLORS.borderBrickLine),
    roughness: 0.9,
  });
  const pillarGeometry = new BoxGeometry(1, PILLAR_HEIGHT, 1);
  const pillarMaterial = new MeshStandardMaterial({
    map: createBrickTexture(COLORS.pillarBrick, COLORS.pillarBrickLine),
    roughness: 0.9,
  });
  const crateGeometry = new BoxGeometry(CRATE_WIDTH, CRATE_HEIGHT, CRATE_WIDTH);
  const crateMaterial = new MeshStandardMaterial({ map: createCrateTexture(), roughness: 0.85 });

  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const kind = getTile(map, x, y);

      if (kind === "wall") {
        const isBorder = x === 0 || y === 0 || x === map.width - 1 || y === map.height - 1;
        const height = isBorder ? BORDER_HEIGHT : PILLAR_HEIGHT;
        const block = new Mesh(
          isBorder ? borderGeometry : pillarGeometry,
          isBorder ? borderMaterial : pillarMaterial,
        );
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
        const crate = new Mesh(crateGeometry, crateMaterial);
        crate.position.set(x, CRATE_HEIGHT / 2, y);
        crate.castShadow = true;
        crate.receiveShadow = true;
        root.add(crate);
      }
    }
  }

  const characters = map.spawns.map((spawn, index) => {
    const sample = SAMPLE_LOOKS[index % SAMPLE_LOOKS.length];
    if (sample === undefined) {
      throw new Error(`No sample look for character ${index}`);
    }
    const character = buildCharacter({ ...sample, top: PLAYER_COLORS[index] ?? 0xffffff });
    character.position.set(spawn.x, 0, spawn.y);
    root.add(character);
    return character;
  });

  return { root, characters };
}
