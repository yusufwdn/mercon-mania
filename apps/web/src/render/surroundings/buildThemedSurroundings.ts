import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
} from "three";
import { animateRiver, buildRiver } from "../mapProps";
import { buildSurroundings, type Surroundings } from "./buildSurroundings";
import { buildEdgeProps } from "./edgeProps";
import { planEdgeProps, type EdgeTheme } from "./edgePlan";
import type { Rect, SurroundingsPlan } from "./surroundingsPlan";

// Lingkungan sendiri untuk Lapangan dan Pinggir Kali (keputusan v0.4 8B). Gang Kampung
// tetap memakai buildSurroundings (rumah kampung).
//
//   Lapangan      rumput, jalan tanah di sekeliling arena, masjid di utara, dan properti
//                 pinggir bervariasi (pohon, tenda, gerobak, motor, umbul-umbul, ...)
//   Pinggir Kali  jalan tanah, deretan rumah kampung di utara, kali lebar dengan perahu
//                 di selatan, dan properti pinggir (pisang, bambu, gubuk, jemuran, ...)
//
// Tali lampu hias dan penonton tetap ada di kedua tema, jadi suasana takbirannya sama.

const DIRT_PATH = 0x6b5638;
const GROUND_COLORS: Readonly<Record<EdgeTheme, number>> = { lapangan: 0x3f6b2c, pinggirKali: 0x4d6630 };
/** Seberapa jauh kali melebar ke selatan dari tembok arena. */
const RIVER_DEPTH = 5;

const mosqueWallMaterial = new MeshStandardMaterial({ color: 0xf0ead8, roughness: 0.9 });
const domeMaterial = new MeshStandardMaterial({ color: 0x2e8b57, roughness: 0.5 });
const windowMaterial = new MeshBasicMaterial({ color: 0xffd98a });
const boatMaterial = new MeshStandardMaterial({ color: 0x7a4a26, roughness: 0.8 });

/**
 * Membangun lingkungan bertema untuk satu ronde.
 * Input: tema, rencana kampung (untuk tali lampu dan rumah utara Pinggir Kali), batas
 * gang, lebar peta, dan seed ronde (untuk properti pinggir).
 * Dipanggil GameView.addSurroundings().
 */
export function buildThemedSurroundings(
  theme: EdgeTheme,
  plan: SurroundingsPlan,
  street: Rect,
  mapHeight: number,
  seed: number,
): Surroundings {
  const root = new Group();
  root.add(buildGround(GROUND_COLORS[theme], street));

  // Jalan tanah dan tali lampu dari kampung biasa. Rumah hanya di utara Pinggir Kali.
  const houses = theme === "pinggirKali" ? plan.houses.filter((house) => house.side === "north") : [];
  const base = buildSurroundings({ ...plan, houses }, street, DIRT_PATH);
  root.add(base.root);

  const edge = buildEdgeProps(planEdgeProps(theme, street, seed));
  root.add(edge.root);

  if (theme === "lapangan") {
    root.add(buildMosque((street.minX + street.maxX) / 2, street.minZ - 2));
  } else {
    const riverTop = mapHeight - 0.5;
    root.add(buildRiver(street.minX - 6, street.maxX + 6, riverTop, street.maxZ + RIVER_DEPTH));
    root.add(buildBoat(street.minX + 3, street.maxZ + 1.5, 0.3));
    root.add(buildBoat(street.maxX - 4, street.maxZ + 2.8, -0.2));
  }

  return {
    root,
    animate(timeMs: number): void {
      base.animate(timeMs);
      edge.animate(timeMs);
      if (theme === "pinggirKali") {
        animateRiver(timeMs);
      }
    },
  };
}

/** Tanah luas di bawah semua properti, sedikit di bawah lantai gang. */
function buildGround(color: number, street: Rect): Mesh {
  const ground = new Mesh(new PlaneGeometry(70, 60), new MeshStandardMaterial({ color, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((street.minX + street.maxX) / 2, -0.11, (street.minZ + street.maxZ) / 2);
  ground.receiveShadow = true;
  return ground;
}

/** Masjid: badan putih, kubah hijau, dua menara, jendela menyala. */
function buildMosque(x: number, z: number): Group {
  const mosque = new Group();
  mosque.position.set(x, 0, z);
  const body = new Mesh(new BoxGeometry(5, 1.8, 3), mosqueWallMaterial);
  body.position.y = 0.9;
  mosque.add(body);
  const dome = new Mesh(new SphereGeometry(1.3, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), domeMaterial);
  dome.position.y = 1.8;
  mosque.add(dome);
  for (const side of [-1, 1]) {
    const tower = new Mesh(new CylinderGeometry(0.25, 0.3, 3.4, 10), mosqueWallMaterial);
    tower.position.set(side * 3, 1.7, 0.6);
    mosque.add(tower);
    const cap = new Mesh(new SphereGeometry(0.32, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), domeMaterial);
    cap.position.set(side * 3, 3.4, 0.6);
    mosque.add(cap);
  }
  for (let i = 0; i < 4; i++) {
    const window = new Mesh(new PlaneGeometry(0.4, 0.6), windowMaterial);
    window.position.set(-1.5 + i, 1, 1.51);
    mosque.add(window);
  }
  return mosque;
}

/** Perahu kayu kecil mengapung di kali. */
function buildBoat(x: number, z: number, rotation: number): Group {
  const boat = new Group();
  boat.position.set(x, -0.05, z);
  boat.rotation.y = rotation;
  const hull = new Mesh(new BoxGeometry(1.6, 0.18, 0.5), boatMaterial);
  hull.position.y = 0.05;
  boat.add(hull);
  for (const side of [-1, 1]) {
    const tip = new Mesh(new BoxGeometry(0.3, 0.22, 0.3), boatMaterial);
    tip.position.set(side * 0.85, 0.1, 0);
    tip.rotation.y = Math.PI / 4;
    boat.add(tip);
  }
  return boat;
}
