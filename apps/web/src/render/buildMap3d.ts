import { BoxGeometry, Group, Mesh, MeshStandardMaterial, type Material, type Texture } from "three";
import { getTile, tileIndex, type GameMap, type MapId } from "@mercon-mania/game";
import { buildBambooFence, buildBigBedug, buildHedge, buildStone } from "./mapProps";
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
 * Gaya tampilan satu peta (keputusan v0.4 8A).
 * - floor: dua warna lantai papan catur, kalau tidak ada file tekstur.
 * - floorTextures: true kalau peta memakai file tekstur lantai gang (hanya Gang Kampung).
 * - bank: warna lantai tepian untuk `bankRows` baris paling bawah (Pinggir Kali), atau null.
 * - border: warna bata tembok pinggir (isi dan garis), untuk tekstur canvas.
 * - pillar: bentuk tiang tunggal di dalam arena.
 */
interface MapLook {
  floor: [number, number];
  floorTextures: boolean;
  bank: [number, number] | null;
  bankRows: number;
  border: [string, string];
  pillar: "brick" | "hedge" | "stone";
}

const MAP_LOOKS: Readonly<Record<MapId, MapLook>> = {
  gangKampung: {
    floor: [COLORS.floorLight, COLORS.floorDark],
    floorTextures: true,
    bank: null,
    bankRows: 0,
    border: [COLORS.borderBrick, COLORS.borderBrickLine],
    pillar: "brick",
  },
  lapangan: {
    floor: [0x5f8f3e, 0x568436],
    floorTextures: false,
    bank: null,
    bankRows: 0,
    border: ["#c9c2b0", "#9c9584"],
    pillar: "hedge",
  },
  pinggirKali: {
    floor: [0x8f7a52, 0x84704a],
    floorTextures: false,
    bank: [0x6e5a3c, 0x655235],
    bankRows: 3,
    border: ["#6f7470", "#4f5350"],
    pillar: "stone",
  },
};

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
 *
 * Gaya lantai, tembok, dan tiang mengikuti peta (MAP_LOOKS). Beberapa dinding keras di
 * dalam arena diganti properti (placeInteriorProps): deretan 3 dinding di Lapangan jadi
 * bedug besar, pasangan dinding berdampingan di Pinggir Kali jadi pagar bambu.
 */
export function buildMap3d(map: GameMap): Map3d {
  const look = MAP_LOOKS[map.id];
  const root = new Group();
  const crates = new Map<number, Mesh>();
  root.position.set(-(map.width - 1) / 2, 0, -(map.height - 1) / 2);

  const floorGeometry = new BoxGeometry(1, 0.1, 1);
  const [floorLight, floorDark] = createFloorMaterials(look.floor, look.floorTextures);
  const [bankLight, bankDark] =
    look.bank === null ? [floorLight, floorDark] : createFloorMaterials(look.bank, false);

  const borderGeometry = new BoxGeometry(1, BORDER_HEIGHT, 1);
  const borderFallback = (): Texture => createBrickTexture(look.border[0], look.border[1]);
  const borderSide = look.floorTextures
    ? texturedMaterial("tex_house_wall_1", 0.9, borderFallback)
    : new MeshStandardMaterial({ map: borderFallback(), roughness: 0.9 });
  const borderTop = (look.floorTextures ? optionalTexturedMaterial("tex_house_wall_top_1", 0.9) : null) ?? borderSide;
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

  const propTiles = placeInteriorProps(map, root);

  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const kind = getTile(map, x, y);

      if (kind === "wall") {
        const isBorder = x === 0 || y === 0 || x === map.width - 1 || y === map.height - 1;
        if (isBorder) {
          const block = new Mesh(borderGeometry, borderMaterials);
          block.position.set(x, BORDER_HEIGHT / 2, y);
          block.castShadow = true;
          block.receiveShadow = true;
          root.add(block);
        } else if (!propTiles.has(tileIndex(map.width, x, y))) {
          root.add(buildPillar(look.pillar, x, y, pillarGeometry, pillarMaterial));
        }
        continue;
      }

      // Lantai di bawah petak floor dan crate. Baris tepian (Pinggir Kali) lebih gelap.
      const isBank = y >= map.height - 1 - look.bankRows;
      const [light, dark] = isBank ? [bankLight, bankDark] : [floorLight, floorDark];
      const floor = new Mesh(floorGeometry, (x + y) % 2 === 0 ? light : dark);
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

/** Satu tiang di dalam arena sesuai gaya peta. */
function buildPillar(
  kind: MapLook["pillar"],
  x: number,
  y: number,
  brickGeometry: BoxGeometry,
  brickMaterial: Material,
): Mesh | Group {
  if (kind === "hedge") {
    return buildHedge(x, y);
  }
  if (kind === "stone") {
    return buildStone(x, y);
  }
  const block = new Mesh(brickGeometry, brickMaterial);
  block.position.set(x, PILLAR_HEIGHT / 2, y);
  block.castShadow = true;
  block.receiveShadow = true;
  return block;
}

/**
 * Mencari deretan dinding keras di dalam arena yang diganti properti, menambahkan
 * propertinya ke `root`, dan mengembalikan indeks petak yang sudah tertutup properti
 * (supaya tidak digambar tiang lagi).
 *
 * Deretan dicari per baris dari kiri ke kanan: panjang 3 di Lapangan -> bedug, panjang 2
 * di Pinggir Kali -> pagar bambu. Deretan lain digambar sebagai tiang biasa.
 */
function placeInteriorProps(map: GameMap, root: Group): Set<number> {
  const covered = new Set<number>();
  const propLength = map.id === "lapangan" ? 3 : map.id === "pinggirKali" ? 2 : 0;
  if (propLength === 0) {
    return covered;
  }
  for (let y = 1; y < map.height - 1; y++) {
    let x = 1;
    while (x < map.width - 1) {
      let length = 0;
      while (x + length < map.width - 1 && getTile(map, x + length, y) === "wall") {
        length++;
      }
      if (length === propLength) {
        root.add(propLength === 3 ? buildBigBedug(x + 1, y, 3) : buildBambooFence(x, y));
        for (let i = 0; i < length; i++) {
          covered.add(tileIndex(map.width, x + i, y));
        }
      }
      x += Math.max(1, length);
    }
  }
  return covered;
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
 * Dua material lantai untuk pola papan catur. Kalau `useTextures` dan file tekstur gang
 * ada: variasi 1 dan 2 (atau variasi 1 yang sedikit digelapkan kalau variasi 2 belum
 * ada). Selain itu dua warna polos dari `colors`.
 */
function createFloorMaterials(
  colors: [number, number],
  useTextures: boolean,
): [MeshStandardMaterial, MeshStandardMaterial] {
  const first = useTextures ? getLibraryTexture("tex_gang_floor_1") : null;
  if (first === null) {
    return [
      new MeshStandardMaterial({ color: colors[0], roughness: 1 }),
      new MeshStandardMaterial({ color: colors[1], roughness: 1 }),
    ];
  }
  const second = getLibraryTexture("tex_gang_floor_2");
  return [
    new MeshStandardMaterial({ map: first, roughness: 1 }),
    new MeshStandardMaterial({ map: second ?? first, color: second === null ? 0xd8d8d8 : 0xffffff, roughness: 1 }),
  ];
}
