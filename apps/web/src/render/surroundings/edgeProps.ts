import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Material,
} from "three";
import type { EdgeProp, EdgePropKind } from "./edgePlan";

// Model 3D properti pinggir dari edgePlan.ts. Semua dari bentuk dasar, bergaya sama
// dengan rumah dan penonton. Hanya tampilan, tidak menjatuhkan bayangan (sama seperti
// rumah kampung: area bayangan hanya menutupi arena).
//
// Satu builder per jenis. Builder yang punya animasi (umbul-umbul berkibar, lampu
// berdenyut) mendaftarkan fungsi animasinya ke `animations`.

/** Fungsi animasi satu properti, dipanggil setiap frame dengan waktu dalam milidetik. */
type Animation = (timeMs: number) => void;

const mat = (color: number, roughness = 0.9): MeshStandardMaterial => new MeshStandardMaterial({ color, roughness });

const MATERIALS = {
  trunk: mat(0x5a3a22),
  pine: [0x2f6b34, 0x285c2c, 0x37733a].map((color) => new MeshStandardMaterial({ color, flatShading: true })),
  leaf: [0x3a7d3a, 0x4a8c3a, 0x2f6b34].map((color) => new MeshStandardMaterial({ color, flatShading: true })),
  wood: mat(0x8b5a2b),
  darkWood: mat(0x5c3b1e),
  canvas: [0xd94f3d, 0x3d7fd9, 0xe0b23a, 0x3dae7a].map((color) => mat(color, 0.8)),
  metal: mat(0x6f7378, 0.5),
  tire: mat(0x1e1e22),
  bikeBody: [0xc0392b, 0x2c3e50, 0x2980b9, 0xf5f5f5].map((color) => mat(color, 0.4)),
  banner: [0xe63946, 0xffd166, 0x06d6a0, 0x118ab2].map(
    (color) => new MeshStandardMaterial({ color, roughness: 0.8, side: DoubleSide }),
  ),
  lamp: new MeshBasicMaterial({ color: 0xfff0b0 }),
  cartGlass: new MeshStandardMaterial({ color: 0xbfe6ff, roughness: 0.1, transparent: true, opacity: 0.6 }),
  banana: [0x5a9e3a, 0x6aab3f].map((color) => new MeshStandardMaterial({ color, side: DoubleSide, flatShading: true })),
  bananaTrunk: mat(0x7a8a4a),
  bamboo: [0x7fa64a, 0x93b050, 0x6e9440].map((color) => mat(color, 0.7)),
  thatch: mat(0xb89a5a),
  rope: mat(0xd8cfc0),
  cloth: [0xe76f51, 0xf4a261, 0x2a9d8f, 0xe9c46a, 0x8ecae6].map(
    (color) => new MeshStandardMaterial({ color, side: DoubleSide, roughness: 0.9 }),
  ),
  rock: new MeshStandardMaterial({ color: 0x80848a, roughness: 1, flatShading: true }),
  bush: [0x2f6b2f, 0x3d7a34].map((color) => new MeshStandardMaterial({ color, flatShading: true })),
};

/** Builder setiap jenis: menerima pemilih variasi (0 sampai 1) dan daftar animasi. */
const BUILDERS: Readonly<Record<EdgePropKind, (variant: number, animations: Animation[]) => Group>> = {
  pineTree: buildPineTree,
  roundTree: buildRoundTree,
  bush: buildBush,
  stall: buildStall,
  baksoCart: buildBaksoCart,
  motorbike: buildMotorbike,
  banner: buildBanner,
  lampPost: buildLampPost,
  bench: buildBench,
  bananaTree: buildBananaTree,
  bambooClump: buildBambooClump,
  hut: buildHut,
  clothesline: buildClothesline,
  rock: buildRock,
};

/** Hasil pembangunan semua properti pinggir. */
export interface EdgePropsView {
  root: Group;
  animate(timeMs: number): void;
}

/**
 * Membangun semua properti dari rencana. Dipanggil buildThemedSurroundings.
 * Variasi (warna, bentuk kecil) diambil dari posisi properti, jadi selalu sama untuk
 * rencana yang sama tanpa Rng tambahan.
 */
export function buildEdgeProps(props: readonly EdgeProp[]): EdgePropsView {
  const root = new Group();
  const animations: Animation[] = [];
  for (const prop of props) {
    const variant = fract(Math.abs(prop.x * 12.9898 + prop.z * 78.233) * 0.137);
    const object = BUILDERS[prop.kind](variant, animations);
    object.position.set(prop.x, 0, prop.z);
    object.rotation.y = prop.facing;
    object.scale.multiplyScalar(prop.scale);
    root.add(object);
  }
  return {
    root,
    animate(timeMs: number): void {
      for (const animation of animations) {
        animation(timeMs);
      }
    },
  };
}

function fract(value: number): number {
  return value - Math.floor(value);
}

/** Memilih satu elemen daftar dengan `variant` (0 sampai 1). */
function pick<T>(items: readonly T[], variant: number): T {
  const item = items[Math.floor(variant * items.length) % items.length];
  if (item === undefined) {
    throw new Error("pick() needs a non-empty list");
  }
  return item;
}

/** Mesh di posisi (x, y, z). Pendek supaya builder di bawah mudah dibaca. */
function mesh(geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0): Mesh {
  const object = new Mesh(geometry, material);
  object.position.set(x, y, z);
  return object;
}

// ---- Lapangan ----

/** Cemara: batang dan tiga kerucut daun bertumpuk. */
function buildPineTree(variant: number): Group {
  const tree = new Group();
  tree.add(mesh(new CylinderGeometry(0.08, 0.12, 0.7, 6), MATERIALS.trunk, 0, 0.35));
  const leaves = pick(MATERIALS.pine, variant);
  [
    [0.9, 0.65],
    [1.4, 0.5],
    [1.85, 0.32],
  ].forEach(([y, radius]) => tree.add(mesh(new ConeGeometry(radius ?? 0.5, 0.8, 7), leaves, 0, y)));
  tree.scale.setScalar(1 + variant * 0.4);
  return tree;
}

/** Pohon rindang: batang dan gumpalan daun dari beberapa bola. */
function buildRoundTree(variant: number): Group {
  const tree = new Group();
  tree.add(mesh(new CylinderGeometry(0.09, 0.13, 1, 6), MATERIALS.trunk, 0, 0.5));
  const leaves = pick(MATERIALS.leaf, variant);
  tree.add(mesh(new DodecahedronGeometry(0.62, 0), leaves, 0, 1.35));
  tree.add(mesh(new DodecahedronGeometry(0.42, 0), leaves, 0.4, 1.15, 0.1));
  tree.add(mesh(new DodecahedronGeometry(0.4, 0), leaves, -0.35, 1.2, -0.15));
  return tree;
}

/** Semak: tiga gumpalan rendah. */
function buildBush(variant: number): Group {
  const bush = new Group();
  const leaves = pick(MATERIALS.bush, variant);
  bush.add(mesh(new DodecahedronGeometry(0.32, 0), leaves, 0, 0.22));
  bush.add(mesh(new DodecahedronGeometry(0.24, 0), leaves, 0.28, 0.16, 0.05));
  bush.add(mesh(new DodecahedronGeometry(0.22, 0), leaves, -0.26, 0.15, -0.04));
  return bush;
}

/** Tenda jualan: meja, empat tiang, atap kain, dan lampu petromaks yang berdenyut. */
function buildStall(variant: number, animations: Animation[]): Group {
  const stall = new Group();
  stall.add(mesh(new BoxGeometry(1.3, 0.5, 0.55), MATERIALS.wood, 0, 0.25));
  for (const px of [-0.65, 0.65]) {
    for (const pz of [-0.35, 0.35]) {
      stall.add(mesh(new CylinderGeometry(0.03, 0.03, 1.4, 6), MATERIALS.darkWood, px, 0.7, pz));
    }
  }
  const roof = mesh(new BoxGeometry(1.5, 0.07, 1), pick(MATERIALS.canvas, variant), 0, 1.42);
  roof.rotation.x = -0.15;
  stall.add(roof);
  // Dagangan di meja: beberapa kotak kecil warna-warni.
  for (let i = 0; i < 4; i++) {
    stall.add(mesh(new BoxGeometry(0.2, 0.14, 0.2), pick(MATERIALS.canvas, fract(variant + i * 0.27)), -0.45 + i * 0.3, 0.57));
  }
  stall.add(glowingLamp(0, 1.2, 0.25, animations, variant));
  return stall;
}

/** Gerobak bakso: kotak kaca di atas roda, atap kecil, dan lampu. */
function buildBaksoCart(variant: number, animations: Animation[]): Group {
  const cart = new Group();
  cart.add(mesh(new BoxGeometry(1, 0.45, 0.5), MATERIALS.wood, 0, 0.45));
  cart.add(mesh(new BoxGeometry(0.9, 0.35, 0.45), MATERIALS.cartGlass, 0, 0.85));
  cart.add(mesh(new BoxGeometry(1.1, 0.05, 0.6), pick(MATERIALS.canvas, variant), 0, 1.25));
  for (const px of [-0.45, 0.45]) {
    cart.add(mesh(new CylinderGeometry(0.025, 0.025, 0.25, 6), MATERIALS.darkWood, px, 1.12, 0.25));
  }
  for (const pz of [-0.27, 0.27]) {
    const wheel = mesh(new TorusGeometry(0.16, 0.04, 6, 14), MATERIALS.tire, -0.3, 0.18, pz);
    cart.add(wheel);
  }
  cart.add(glowingLamp(0.35, 1.1, 0.25, animations, variant));
  return cart;
}

/** Motor parkir: dua roda, badan, jok, dan setang. */
function buildMotorbike(variant: number): Group {
  const bike = new Group();
  const body = pick(MATERIALS.bikeBody, variant);
  for (const px of [-0.42, 0.42]) {
    const wheel = mesh(new TorusGeometry(0.17, 0.06, 8, 16), MATERIALS.tire, px, 0.2);
    bike.add(wheel);
  }
  bike.add(mesh(new BoxGeometry(0.7, 0.22, 0.2), body, 0, 0.38));
  bike.add(mesh(new BoxGeometry(0.4, 0.08, 0.22), MATERIALS.tire, -0.12, 0.52));
  bike.add(mesh(new CylinderGeometry(0.02, 0.02, 0.4, 6), MATERIALS.metal, 0.38, 0.55));
  const handle = mesh(new CylinderGeometry(0.02, 0.02, 0.45, 6), MATERIALS.metal, 0.38, 0.75);
  handle.rotation.x = Math.PI / 2;
  bike.add(handle);
  // Motor diparkir sejajar gang, jadi diputar seperempat lingkaran dari arah hadapnya.
  bike.rotation.y = Math.PI / 2;
  const holder = new Group();
  holder.add(bike);
  return holder;
}

/** Umbul-umbul: tiang bambu tinggi melengkung di ujung, kain panjang yang berkibar. */
function buildBanner(variant: number, animations: Animation[]): Group {
  const banner = new Group();
  banner.add(mesh(new CylinderGeometry(0.03, 0.04, 2.8, 6), pick(MATERIALS.bamboo, variant), 0, 1.4));
  const cloth = new Group();
  cloth.position.set(0.12, 2.6, 0);
  const stripeColors = [pick(MATERIALS.banner, variant), pick(MATERIALS.banner, fract(variant + 0.5))];
  for (let i = 0; i < 4; i++) {
    const stripe = mesh(new PlaneGeometry(0.22, 0.4), stripeColors[i % 2] ?? MATERIALS.wood, 0.11, -0.2 - i * 0.4);
    cloth.add(stripe);
  }
  banner.add(cloth);
  const phase = variant * Math.PI * 2;
  animations.push((timeMs) => {
    cloth.rotation.y = Math.sin(timeMs * 0.0025 + phase) * 0.5;
    cloth.rotation.z = Math.sin(timeMs * 0.0017 + phase) * 0.06;
  });
  return banner;
}

/** Tiang lampu jalan dengan bohlam yang berdenyut pelan. */
function buildLampPost(variant: number, animations: Animation[]): Group {
  const post = new Group();
  post.add(mesh(new CylinderGeometry(0.04, 0.06, 2.2, 8), MATERIALS.metal, 0, 1.1));
  const arm = mesh(new CylinderGeometry(0.025, 0.025, 0.4, 6), MATERIALS.metal, 0, 2.15, 0.18);
  arm.rotation.x = Math.PI / 2;
  post.add(arm);
  post.add(glowingLamp(0, 2.05, 0.36, animations, variant, 0.12));
  return post;
}

/** Bangku kayu panjang. */
function buildBench(): Group {
  const bench = new Group();
  bench.add(mesh(new BoxGeometry(1.1, 0.06, 0.3), MATERIALS.wood, 0, 0.35));
  for (const px of [-0.45, 0.45]) {
    bench.add(mesh(new BoxGeometry(0.06, 0.35, 0.26), MATERIALS.darkWood, px, 0.17));
  }
  return bench;
}

// ---- Pinggir Kali ----

/** Pohon pisang: batang hijau keabuan dan daun lebar yang menjuntai ke segala arah. */
function buildBananaTree(variant: number, animations: Animation[]): Group {
  const tree = new Group();
  tree.add(mesh(new CylinderGeometry(0.09, 0.13, 1.4, 7), MATERIALS.bananaTrunk, 0, 0.7));
  const crown = new Group();
  crown.position.y = 1.4;
  const leafMaterial = pick(MATERIALS.banana, variant);
  for (let i = 0; i < 6; i++) {
    const leaf = mesh(new PlaneGeometry(0.28, 1), leafMaterial, 0, 0, 0);
    const holder = new Group();
    holder.rotation.y = (i / 6) * Math.PI * 2 + variant;
    leaf.position.set(0, 0.15, 0.4);
    leaf.rotation.x = -0.9 - (i % 2) * 0.3;
    holder.add(leaf);
    crown.add(holder);
  }
  tree.add(crown);
  const phase = variant * 5;
  animations.push((timeMs) => {
    crown.rotation.z = Math.sin(timeMs * 0.0012 + phase) * 0.05;
  });
  return tree;
}

/** Rumpun bambu: beberapa batang tinggi yang sedikit condong ke luar, dengan daun di atas. */
function buildBambooClump(variant: number): Group {
  const clump = new Group();
  const stalks = 5 + Math.floor(variant * 3);
  for (let i = 0; i < stalks; i++) {
    const angle = (i / stalks) * Math.PI * 2;
    const height = 1.8 + fract(variant * 7 + i * 0.37) * 0.9;
    const stalk = mesh(new CylinderGeometry(0.035, 0.045, height, 6), pick(MATERIALS.bamboo, fract(variant + i * 0.3)));
    stalk.position.set(Math.cos(angle) * 0.15, height / 2, Math.sin(angle) * 0.15);
    stalk.rotation.set(Math.sin(angle) * 0.12, 0, -Math.cos(angle) * 0.12);
    clump.add(stalk);
  }
  clump.add(mesh(new DodecahedronGeometry(0.45, 0), pick(MATERIALS.leaf, variant), 0, 2.4));
  return clump;
}

/** Gubuk panggung: lantai di atas tiang, atap rumbia, tangga kecil. */
function buildHut(variant: number): Group {
  const hut = new Group();
  for (const px of [-0.5, 0.5]) {
    for (const pz of [-0.4, 0.4]) {
      hut.add(mesh(new CylinderGeometry(0.04, 0.04, 0.5, 6), MATERIALS.darkWood, px, 0.25, pz));
    }
  }
  hut.add(mesh(new BoxGeometry(1.2, 0.08, 1), MATERIALS.wood, 0, 0.52));
  hut.add(mesh(new BoxGeometry(1.1, 0.5, 0.05), MATERIALS.wood, 0, 0.8, -0.45));
  const roof = mesh(new ConeGeometry(0.95, 0.7, 4), MATERIALS.thatch, 0, 1.4);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.15, 1, 1);
  hut.add(roof);
  for (const px of [-0.5, 0.5]) {
    hut.add(mesh(new CylinderGeometry(0.03, 0.03, 0.6, 6), MATERIALS.darkWood, px, 0.85, 0.45));
  }
  const step = mesh(new BoxGeometry(0.4, 0.05, 0.25), MATERIALS.wood, 0.1 + variant * 0.2, 0.25, 0.65);
  hut.add(step);
  return hut;
}

/** Jemuran: dua tiang, tali, dan beberapa baju berwarna yang bergoyang. */
function buildClothesline(variant: number, animations: Animation[]): Group {
  const line = new Group();
  for (const px of [-0.6, 0.6]) {
    line.add(mesh(new CylinderGeometry(0.03, 0.03, 1.3, 6), pick(MATERIALS.bamboo, variant), px, 0.65));
  }
  const rope = mesh(new CylinderGeometry(0.01, 0.01, 1.2, 4), MATERIALS.rope, 0, 1.25);
  rope.rotation.z = Math.PI / 2;
  line.add(rope);
  const clothes: Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const cloth = mesh(new PlaneGeometry(0.22, 0.32), pick(MATERIALS.cloth, fract(variant + i * 0.21)), -0.42 + i * 0.28, 1.08);
    clothes.push(cloth);
    line.add(cloth);
  }
  animations.push((timeMs) => {
    clothes.forEach((cloth, index) => {
      cloth.rotation.x = Math.sin(timeMs * 0.002 + index + variant * 4) * 0.25;
    });
  });
  return line;
}

/** Batu kali besar dan satu batu kecil di sampingnya. */
function buildRock(variant: number): Group {
  const rocks = new Group();
  const big = mesh(new DodecahedronGeometry(0.35, 0), MATERIALS.rock, 0, 0.2);
  big.scale.set(1.2, 0.7, 1);
  big.rotation.y = variant * Math.PI;
  rocks.add(big);
  rocks.add(mesh(new DodecahedronGeometry(0.16, 0), MATERIALS.rock, 0.38, 0.1, 0.12));
  return rocks;
}

/**
 * Bohlam menyala yang berdenyut pelan. Setiap lampu memakai materialnya sendiri supaya
 * denyutnya tidak serempak.
 */
function glowingLamp(x: number, y: number, z: number, animations: Animation[], variant: number, radius = 0.08): Mesh {
  const material = MATERIALS.lamp.clone();
  const lamp = mesh(new SphereGeometry(radius, 8, 6), material, x, y, z);
  const phase = variant * 6;
  animations.push((timeMs) => {
    const glow = 0.8 + Math.sin(timeMs * 0.003 + phase) * 0.2;
    material.color.setRGB(glow, glow * 0.94, glow * 0.7);
  });
  return lamp;
}
