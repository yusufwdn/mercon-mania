import {
  BoxGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  TorusGeometry,
} from "three";

// Properti 3D khas peta (keputusan v0.4 8A): bedug besar di tengah Lapangan, batu dan
// pagar bambu di Pinggir Kali, dan aliran kali di gang selatannya. Semuanya hanya
// tampilan. Petak yang diganti properti tetap dinding keras di logic game.
//
// Koordinat sama dengan buildMap3d: petak (x, y) -> posisi (x, 0, y), 1 petak = 1 unit.
// Geometri dan material yang sering dipakai dibuat sekali di tingkat modul dan dipakai
// bersama. Ikut di-dispose saat ronde diganti (disposeObjectTree) tetap aman: Three.js
// mengunggahnya ulang ke GPU saat dipakai lagi di ronde berikutnya.

const woodMaterial = new MeshStandardMaterial({ color: 0x6b3f22, roughness: 0.8 });
const bedugBodyMaterial = new MeshStandardMaterial({ color: 0x8b3a1e, roughness: 0.6 });
const bedugSkinMaterial = new MeshStandardMaterial({ color: 0xe8d6b0, roughness: 0.9 });
const goldMaterial = new MeshStandardMaterial({ color: 0xd4a72c, roughness: 0.4, metalness: 0.3 });
const stoneMaterial = new MeshStandardMaterial({ color: 0x8a8d90, roughness: 1, flatShading: true });
const bambooMaterial = new MeshStandardMaterial({ color: 0xc8b36a, roughness: 0.7 });
const hedgeMaterial = new MeshStandardMaterial({ color: 0x2f6b2f, roughness: 1 });
const hedgeTopMaterial = new MeshStandardMaterial({ color: 0x3d8a3a, roughness: 1 });
const waterMaterial = new MeshStandardMaterial({
  color: 0x2f6f8f,
  roughness: 0.2,
  metalness: 0.1,
  transparent: true,
  opacity: 0.9,
});

const stoneGeometry = new DodecahedronGeometry(0.42, 0);
const hedgeGeometry = new BoxGeometry(0.92, 0.55, 0.92);
const hedgeTopGeometry = new BoxGeometry(0.8, 0.12, 0.8);
const bambooPostGeometry = new CylinderGeometry(0.05, 0.05, 0.7, 8);
const bambooRailGeometry = new CylinderGeometry(0.035, 0.035, 2, 8);

/**
 * Bedug besar rebah di atas penyangga kayu, selebar `length` petak, berpusat di (x, y).
 * Dipanggil buildMap3d untuk deretan 3 dinding keras di Lapangan.
 */
export function buildBigBedug(centerX: number, centerY: number, length: number): Group {
  const group = new Group();
  group.position.set(centerX, 0, centerY);

  const radius = 0.42;
  const height = 0.62;
  const body = new Mesh(new CylinderGeometry(radius, radius, length * 0.85, 24), bedugBodyMaterial);
  body.rotation.z = Math.PI / 2;
  body.position.y = height;
  body.castShadow = true;
  group.add(body);

  // Kulit bedug di kedua ujung, dan dua cincin emas di dekat ujung.
  for (const side of [-1, 1]) {
    const skin = new Mesh(new CylinderGeometry(radius * 0.97, radius * 0.97, 0.03, 24), bedugSkinMaterial);
    skin.rotation.z = Math.PI / 2;
    skin.position.set((side * length * 0.85) / 2, height, 0);
    group.add(skin);

    const ring = new Mesh(new TorusGeometry(radius + 0.01, 0.025, 6, 24), goldMaterial);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(side * length * 0.3, height, 0);
    group.add(ring);
  }

  // Penyangga: dua kaki kayu miring di setiap ujung, ditambah balok bawah.
  for (const side of [-1, 1]) {
    for (const lean of [-1, 1]) {
      const leg = new Mesh(new BoxGeometry(0.08, 0.75, 0.08), woodMaterial);
      leg.position.set(side * length * 0.32, 0.35, lean * 0.22);
      leg.rotation.x = lean * 0.45;
      leg.castShadow = true;
      group.add(leg);
    }
  }
  const beam = new Mesh(new BoxGeometry(length * 0.75, 0.08, 0.1), woodMaterial);
  beam.position.y = 0.08;
  group.add(beam);
  return group;
}

/** Pagar tanaman satu petak untuk tiang Lapangan. */
export function buildHedge(x: number, y: number): Group {
  const group = new Group();
  group.position.set(x, 0, y);
  const body = new Mesh(hedgeGeometry, hedgeMaterial);
  body.position.y = 0.275;
  body.castShadow = true;
  body.receiveShadow = true;
  const top = new Mesh(hedgeTopGeometry, hedgeTopMaterial);
  top.position.y = 0.6;
  group.add(body, top);
  return group;
}

/**
 * Batu kali untuk tiang tunggal Pinggir Kali. Putaran dan ukurannya diambil dari posisi
 * petak, supaya setiap batu terlihat beda tapi selalu sama untuk petak yang sama.
 */
export function buildStone(x: number, y: number): Mesh {
  const stone = new Mesh(stoneGeometry, stoneMaterial);
  const variation = ((x * 7 + y * 13) % 5) / 5;
  stone.position.set(x, 0.28, y);
  stone.scale.set(1 + variation * 0.15, 0.75, 1 - variation * 0.1);
  stone.rotation.y = variation * Math.PI;
  stone.castShadow = true;
  stone.receiveShadow = true;
  return stone;
}

/**
 * Pagar bambu sepanjang 2 petak, dari petak (x, y) ke (x + 1, y). Dipanggil buildMap3d
 * untuk pasangan dinding keras berdampingan di Pinggir Kali.
 */
export function buildBambooFence(x: number, y: number): Group {
  const group = new Group();
  group.position.set(x + 0.5, 0, y);
  for (let i = 0; i < 5; i++) {
    const post = new Mesh(bambooPostGeometry, bambooMaterial);
    post.position.set(-0.85 + i * 0.425, 0.35, 0);
    post.castShadow = true;
    group.add(post);
  }
  for (const railY of [0.22, 0.5]) {
    const rail = new Mesh(bambooRailGeometry, bambooMaterial);
    rail.rotation.z = Math.PI / 2;
    rail.position.y = railY;
    group.add(rail);
  }
  return group;
}

/**
 * Aliran kali di gang selatan Pinggir Kali, dengan jembatan bambu di tengahnya.
 * minX, maxX: rentang x gang. minZ, maxZ: rentang z gang selatan.
 * Dipanggil GameView saat membangun kampung untuk Pinggir Kali.
 */
export function buildRiver(minX: number, maxX: number, minZ: number, maxZ: number): Group {
  const group = new Group();
  const width = maxX - minX;
  const depth = maxZ - minZ;
  const water = new Mesh(new PlaneGeometry(width, depth), waterMaterial);
  water.rotation.x = -Math.PI / 2;
  water.position.set(minX + width / 2, -0.08, minZ + depth / 2);
  water.receiveShadow = true;
  group.add(water);

  // Jembatan: papan bambu melintang di atas air, di tengah sisi selatan.
  const middleX = minX + width / 2;
  for (let i = 0; i < 5; i++) {
    const plank = new Mesh(new BoxGeometry(0.16, 0.05, depth + 0.2), bambooMaterial);
    plank.position.set(middleX - 0.4 + i * 0.2, -0.02, minZ + depth / 2);
    group.add(plank);
  }
  return group;
}

/**
 * Membuat air beriak pelan dengan menggeser kecerahan warnanya. Dipanggil setiap frame
 * dari GameView kalau peta punya kali.
 */
export function animateRiver(timeMs: number): void {
  const shimmer = 0.9 + Math.sin(timeMs * 0.002) * 0.1;
  waterMaterial.color.setRGB(0.18 * shimmer, 0.44 * shimmer, 0.56 * shimmer);
}
