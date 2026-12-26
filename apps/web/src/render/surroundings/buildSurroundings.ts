import {
  BufferGeometry,
  Color,
  ExtrudeGeometry,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  Vector3,
  BoxGeometry,
} from "three";
import { getLibraryTexture } from "../textureLibrary";
import { createRoofTexture } from "../textures";
import {
  SIDE_ROTATION,
  type HousePlan,
  type LightStrand,
  type Rect,
  type SurroundingsPlan,
} from "./surroundingsPlan";

/** Warna tembok rumah kampung: cat pastel. Panjangnya harus WALL_COLOR_COUNT. */
const WALL_COLORS = [0xe8d8b0, 0xa8d5ba, 0x9cc3e0, 0xf0b9a8, 0xe6e0d0, 0xd9c56e];
/** Warna atap: terakota, merah tua, cokelat, seng. Panjangnya harus ROOF_COLOR_COUNT. */
const ROOF_COLORS = [0xb5523b, 0x8e3b2e, 0x7a5a45, 0x6a6f76];
/** Warna bohlam lampu hias. */
const BULB_COLORS = [0xff4d4d, 0xffd84d, 0x4dff88, 0x4db8ff, 0xff66d9];
const BULB_SPACING = 0.45;
/** Tinggi tali lampu di ujungnya, dan seberapa dalam melengkung di tengah. */
const STRAND_HEIGHT = 1.9;
const STRAND_SAG = 0.35;
const STREET_COLOR = 0x3d3036;

/** Hasil pembangunan kampung: Group untuk scene, dan fungsi animasi kedip lampu. */
export interface Surroundings {
  root: Group;
  /** Dipanggil GameView.draw() setiap frame. */
  animate(timeMs: number): void;
}

/**
 * Menggambar kampung di luar arena dari rencana planSurroundings(): lantai gang, rumah
 * beratap genteng dengan jendela menyala, dan tali lampu hias.
 *
 * `streetColor` mengganti warna lantai gang (Lapangan dan Pinggir Kali memakai tanah).
 *
 * Dipanggil GameView.showMatch() dan buildThemedSurroundings(). Group hasilnya
 * dimasukkan ke Group peta, jadi ikut dilepas dari memori saat ronde diganti.
 *
 * Rumah dan lampu tidak menjatuhkan bayangan: area bayangan lampu utama hanya menutupi
 * arena, dan ratusan benda tambahan di pass bayangan hanya memberatkan GPU.
 */
export function buildSurroundings(plan: SurroundingsPlan, street: Rect, streetColor = STREET_COLOR): Surroundings {
  const root = new Group();
  root.add(buildStreetGround(street, streetColor));

  const materials = createHouseMaterials();
  for (const house of plan.houses) {
    root.add(buildHouse(house, materials));
  }

  const bulbMaterials = BULB_COLORS.map((color) => new MeshBasicMaterial({ color }));
  const bulbGeometry = new SphereGeometry(0.05, 8, 6);
  const wireMaterial = new LineBasicMaterial({ color: 0x1a1418 });
  for (const strand of plan.strands) {
    root.add(buildStrand(strand, bulbGeometry, bulbMaterials, wireMaterial));
  }

  return {
    root,
    animate(timeMs: number): void {
      // Setiap warna berdenyut dengan fase sendiri, jadi deretan lampu terlihat berkedip
      // bergantian tanpa perlu animasi per bohlam.
      bulbMaterials.forEach((material, index) => {
        const base = new Color(BULB_COLORS[index] ?? 0xffffff);
        const glow = 0.55 + 0.45 * Math.abs(Math.sin(timeMs * 0.002 + index * 1.3));
        material.color.copy(base).multiplyScalar(glow);
      });
    },
  };
}

/** Lantai gang di antara tembok arena dan rumah. Ditaruh sedikit di bawah lantai arena. */
function buildStreetGround(street: Rect, color: number): Mesh {
  const width = street.maxX - street.minX;
  const depth = street.maxZ - street.minZ;
  const ground = new Mesh(
    new PlaneGeometry(width, depth),
    new MeshStandardMaterial({ color, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(street.minX + width / 2, -0.105, street.minZ + depth / 2);
  ground.receiveShadow = true;
  return ground;
}

interface HouseMaterials {
  walls: MeshStandardMaterial[];
  roofs: MeshStandardMaterial[];
  window: MeshBasicMaterial;
  door: MeshStandardMaterial;
}

/**
 * Material dipakai bersama semua rumah: satu per warna, bukan satu per rumah.
 * Kalau file tekstur ada, warnanya dicampur putih supaya gambar aslinya tidak terlalu gelap.
 */
function createHouseMaterials(): HouseMaterials {
  const wallTexture = getLibraryTexture("tex_house_wall_1");
  const roofTexture = getLibraryTexture("tex_roof_1") ?? createRoofTexture();
  const roofFromFile = getLibraryTexture("tex_roof_1") !== null;
  const soften = (hex: number, amount: number) => new Color(hex).lerp(new Color(0xffffff), amount);
  return {
    walls: WALL_COLORS.map(
      (hex) =>
        new MeshStandardMaterial({
          color: wallTexture === null ? new Color(hex) : soften(hex, 0.6),
          map: wallTexture,
          roughness: 0.95,
        }),
    ),
    roofs: ROOF_COLORS.map(
      (hex) =>
        new MeshStandardMaterial({ color: roofFromFile ? soften(hex, 0.7) : new Color(hex), map: roofTexture, roughness: 0.8 }),
    ),
    window: new MeshBasicMaterial({ color: 0xffcf6b }),
    door: new MeshStandardMaterial({ color: 0x5a3a24, roughness: 0.9 }),
  };
}

/**
 * Satu rumah: badan kotak, atap pelana (segitiga yang diperpanjang), dua jendela menyala
 * dan pintu di sisi depan. Dibangun menghadap +z, lalu diputar menghadap arena.
 */
function buildHouse(plan: HousePlan, materials: HouseMaterials): Group {
  const house = new Group();
  house.position.set(plan.x, 0, plan.z);
  house.rotation.y = SIDE_ROTATION[plan.side];

  const wallMaterial = materials.walls[plan.wallColor] ?? materials.walls[0];
  const body = new Mesh(new BoxGeometry(plan.width, plan.wallHeight, plan.depth), wallMaterial);
  body.position.y = plan.wallHeight / 2;
  house.add(body);

  const roof = new Mesh(createGableRoof(plan.width + 0.2, plan.depth + 0.25, plan.roofHeight), materials.roofs[plan.roofColor]);
  roof.position.y = plan.wallHeight;
  house.add(roof);

  const front = plan.depth / 2 + 0.01;
  const windowGeometry = new PlaneGeometry(0.32, 0.26);
  for (const side of [-1, 1]) {
    const pane = new Mesh(windowGeometry, materials.window);
    pane.position.set(side * plan.width * 0.28, plan.wallHeight * 0.58, front);
    house.add(pane);
  }
  const door = new Mesh(new PlaneGeometry(0.3, plan.wallHeight * 0.62), materials.door);
  door.position.set(0, plan.wallHeight * 0.31, front);
  house.add(door);
  return house;
}

/**
 * Atap pelana: segitiga (lebar `depth`, tinggi `height`) yang diperpanjang sepanjang
 * `width`, dengan bubungan sejajar sisi depan rumah.
 *
 * ExtrudeGeometry memperpanjang bentuk 2D di bidang XY ke arah +z, dan koordinat UV-nya
 * dalam satuan dunia, jadi motif genteng berulang per satuan tanpa melar di atap lebar.
 * Hasilnya digeser ke tengah lalu diputar 90 derajat supaya bubungan sejajar sumbu x.
 */
function createGableRoof(width: number, depth: number, height: number): BufferGeometry {
  const triangle = new Shape();
  triangle.moveTo(-depth / 2, 0);
  triangle.lineTo(depth / 2, 0);
  triangle.lineTo(0, height);
  triangle.closePath();
  const geometry = new ExtrudeGeometry(triangle, { depth: width, bevelEnabled: false });
  geometry.translate(0, 0, -width / 2);
  geometry.rotateY(Math.PI / 2);
  return geometry;
}

/**
 * Satu tali lampu: kabel melengkung (parabola) dan bohlam warna-warni setiap BULB_SPACING.
 * Tinggi di titik t (0 sampai 1): STRAND_HEIGHT - STRAND_SAG x (1 - (2t - 1)^2), jadi
 * paling rendah di tengah.
 */
function buildStrand(
  strand: LightStrand,
  bulbGeometry: SphereGeometry,
  bulbMaterials: MeshBasicMaterial[],
  wireMaterial: LineBasicMaterial,
): Group {
  const group = new Group();
  const length = Math.hypot(strand.toX - strand.fromX, strand.toZ - strand.fromZ);
  const steps = Math.max(2, Math.round(length / BULB_SPACING));
  const points: Vector3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const sag = STRAND_SAG * (1 - (2 * t - 1) ** 2);
    points.push(
      new Vector3(
        strand.fromX + (strand.toX - strand.fromX) * t,
        STRAND_HEIGHT - sag,
        strand.fromZ + (strand.toZ - strand.fromZ) * t,
      ),
    );
  }
  group.add(new Line(new BufferGeometry().setFromPoints(points), wireMaterial));
  points.slice(1, -1).forEach((point, index) => {
    const bulb = new Mesh(bulbGeometry, bulbMaterials[index % bulbMaterials.length]);
    bulb.position.copy(point);
    bulb.position.y -= 0.05;
    group.add(bulb);
  });
  return group;
}
