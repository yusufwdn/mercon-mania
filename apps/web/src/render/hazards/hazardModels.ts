import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  SphereGeometry,
  TorusGeometry,
} from "three";

// Model 3D untuk bahaya arena: motor rombongan takbir, obor Lapangan, air pasang, dan
// garis peringatan. Semua dari bentuk dasar, bergaya sama dengan karakter dan properti
// lain. Dipakai HazardView.

const riderShirtColors = [0xf5f5f0, 0x2e8b57, 0xf0e0a0];
const bikeColors = [0xc0392b, 0x2c3e50, 0x2980b9];

const tireMaterial = new MeshStandardMaterial({ color: 0x1e1e22, roughness: 0.9 });
const metalMaterial = new MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.4 });
const skinMaterial = new MeshStandardMaterial({ color: 0xc68a5a, roughness: 0.8 });
const peciMaterial = new MeshStandardMaterial({ color: 0x151515, roughness: 0.7 });
const poleMaterial = new MeshStandardMaterial({ color: 0x9c7a3c, roughness: 0.8 });
const flagMaterial = new MeshStandardMaterial({ color: 0x1f8a4c, roughness: 0.8, side: DoubleSide });
/** Api obor dan lampu motor: menyala sendiri, tetap terlihat saat mati lampu. */
const torchFlameMaterial = new MeshStandardMaterial({
  color: 0xffa23a,
  emissive: 0xff7a1a,
  emissiveIntensity: 1.6,
});
const headlightMaterial = new MeshBasicMaterial({ color: 0xfff4c0 });

/**
 * Satu motor rombongan takbir: motor, pengendara berpeci, dan bawaannya (bendera hijau
 * atau obor, bergantian per motor). Model menghadap +x (arah maju).
 * `index` memilih warna dan bawaan, supaya tiga motor tidak kembar.
 */
export function buildMotorcadeBike(index: number): Group {
  const bike = new Group();
  const bodyMaterial = new MeshStandardMaterial({ color: bikeColors[index % bikeColors.length], roughness: 0.4 });

  for (const x of [-0.32, 0.32]) {
    const wheel = new Mesh(new TorusGeometry(0.14, 0.05, 8, 16), tireMaterial);
    wheel.position.set(x, 0.17, 0);
    bike.add(wheel);
  }
  const body = new Mesh(new BoxGeometry(0.62, 0.18, 0.2), bodyMaterial);
  body.position.set(0, 0.33, 0);
  bike.add(body);
  const handle = new Mesh(new CylinderGeometry(0.02, 0.02, 0.36, 6), metalMaterial);
  handle.position.set(0.3, 0.55, 0);
  handle.rotation.x = Math.PI / 2;
  bike.add(handle);
  const headlight = new Mesh(new SphereGeometry(0.05, 8, 6), headlightMaterial);
  headlight.position.set(0.36, 0.45, 0);
  bike.add(headlight);

  const shirt = new MeshStandardMaterial({ color: riderShirtColors[index % riderShirtColors.length], roughness: 0.9 });
  const torso = new Mesh(new CylinderGeometry(0.1, 0.13, 0.34, 10), shirt);
  torso.position.set(-0.05, 0.6, 0);
  bike.add(torso);
  const head = new Mesh(new SphereGeometry(0.1, 12, 10), skinMaterial);
  head.position.set(-0.03, 0.86, 0);
  bike.add(head);
  const peci = new Mesh(new CylinderGeometry(0.085, 0.09, 0.07, 12), peciMaterial);
  peci.position.set(-0.03, 0.95, 0);
  bike.add(peci);

  if (index % 2 === 0) {
    bike.add(buildFlag());
  } else {
    bike.add(buildHandTorch());
  }
  return bike;
}

/** Bendera hijau di tiang bambu, dipegang pengendara. */
function buildFlag(): Group {
  const flag = new Group();
  flag.position.set(-0.12, 0.6, 0.12);
  const pole = new Mesh(new CylinderGeometry(0.015, 0.015, 0.9, 6), poleMaterial);
  pole.position.y = 0.45;
  flag.add(pole);
  const cloth = new Mesh(new PlaneGeometry(0.32, 0.2), flagMaterial);
  cloth.position.set(-0.16, 0.8, 0);
  flag.add(cloth);
  return flag;
}

/** Obor kecil yang diangkat pengendara. */
function buildHandTorch(): Group {
  const torch = new Group();
  torch.position.set(-0.08, 0.62, 0.13);
  const stick = new Mesh(new CylinderGeometry(0.02, 0.025, 0.5, 6), poleMaterial);
  stick.position.y = 0.25;
  torch.add(stick);
  const flame = new Mesh(new ConeGeometry(0.06, 0.16, 8), torchFlameMaterial);
  flame.position.y = 0.56;
  torch.add(flame);
  return torch;
}

/** Obor bambu besar di pojok Lapangan, dengan lampu titik yang menerangi sekitarnya. */
export interface TorchModel {
  root: Group;
  flame: Mesh;
  light: PointLight;
}

/**
 * Membuat obor bambu setinggi 1,4 dengan api di puncaknya. Lampunya redup saat lampu
 * arena menyala dan diterangkan HazardView saat mati lampu.
 */
export function buildTorch(): TorchModel {
  const root = new Group();
  const pole = new Mesh(new CylinderGeometry(0.05, 0.07, 1.4, 8), poleMaterial);
  pole.position.y = 0.7;
  root.add(pole);
  const flame = new Mesh(new ConeGeometry(0.13, 0.32, 8), torchFlameMaterial);
  flame.position.y = 1.55;
  root.add(flame);
  const light = new PointLight(0xffa04a, 0, 7, 1.5);
  light.position.y = 1.6;
  root.add(light);
  return { root, flame, light };
}

/** Lampu titik kecil yang mengikuti pemain saat mati lampu. */
export function buildPlayerGlow(): PointLight {
  return new PointLight(0xffe0b0, 0, 3.4, 1.4);
}

/** Air pasang: permukaan air dan buih di tepi atasnya. Skalanya diatur HazardView. */
export interface WaterModel {
  root: Group;
  surface: Mesh;
  foam: Mesh;
  surfaceMaterial: MeshStandardMaterial;
}

/** Membuat air pasang selebar `width` petak. Tingginya (ke arah z) diatur saat update. */
export function buildTideWater(width: number): WaterModel {
  const root = new Group();
  const surfaceMaterial = new MeshStandardMaterial({
    color: 0x3b6f8f,
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: 0.72,
  });
  const surface = new Mesh(new PlaneGeometry(width, 1), surfaceMaterial);
  surface.rotation.x = -Math.PI / 2;
  root.add(surface);
  const foam = new Mesh(
    new PlaneGeometry(width, 0.12),
    new MeshBasicMaterial({ color: 0xd8eef5, transparent: true, opacity: 0.6 }),
  );
  foam.rotation.x = -Math.PI / 2;
  foam.position.y = 0.005;
  root.add(foam);
  return { root, surface, foam, surfaceMaterial };
}

/** Garis peringatan merah di sepanjang baris yang akan dilewati motor. */
export function buildWarningStripe(width: number): Mesh {
  const stripe = new Mesh(
    new PlaneGeometry(width, 0.86),
    new MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  stripe.rotation.x = -Math.PI / 2;
  stripe.position.y = 0.02;
  return stripe;
}

/** Kepulan asap kecil saat mercon melempem di air. Materialnya milik kepulan ini sendiri. */
export function buildFizzlePuff(): Mesh {
  return new Mesh(
    new SphereGeometry(0.22, 10, 8),
    new MeshStandardMaterial({ color: 0xcfd4d8, roughness: 1, transparent: true, opacity: 0.7, depthWrite: false }),
  );
}
