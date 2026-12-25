import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
} from "three";

// Model mercon dan api. Keduanya sering dibuat dan dihapus selama ronde, jadi geometri dan
// materialnya dibuat sekali dan dipakai bersama oleh semua mercon dan api. Karena dipakai
// bersama, objek ini TIDAK boleh di-dispose saat satu mercon atau api hilang.

/** Pembesaran model mercon supaya terbaca jelas dari kamera yang memuat seluruh peta. */
const BOMB_SCALE = 1.6;

const bombBodyGeometry = new CylinderGeometry(0.17, 0.17, 0.42, 16);
const bombBandGeometry = new CylinderGeometry(0.176, 0.176, 0.05, 16);
const fuseGeometry = new CylinderGeometry(0.018, 0.018, 0.16, 6);
const sparkGeometry = new SphereGeometry(0.055, 8, 6);
const flameGeometry = new BoxGeometry(0.92, 0.4, 0.92);

const bombBodyMaterial = new MeshStandardMaterial({ color: 0xd62828, roughness: 0.6 });
const bombBandMaterial = new MeshStandardMaterial({ color: 0xf4d35e, roughness: 0.4 });
const fuseMaterial = new MeshStandardMaterial({ color: 0x3a2e25, roughness: 1 });
const sparkMaterial = new MeshStandardMaterial({
  color: 0xfff3b0,
  emissive: 0xffc300,
  emissiveIntensity: 2,
});
const flameMaterial = new MeshStandardMaterial({
  color: 0xff9f1c,
  emissive: 0xff5400,
  emissiveIntensity: 1.6,
  transparent: true,
  opacity: 0.85,
});

/**
 * Model satu mercon.
 * - group: seluruh mercon, digeser dan dianimasikan berdenyut oleh GameView.
 * - spark: percikan di ujung sumbu, dikedipkan terpisah.
 */
export interface BombModel {
  group: Group;
  spark: Mesh;
}

/**
 * Membuat mercon: tabung merah dengan dua pita kuning, sumbu, dan percikan di ujungnya.
 * Titik asal di dasar mercon. Dipanggil dari GameView setiap ada mercon baru di state.
 */
export function buildBomb(): BombModel {
  const group = new Group();
  const model = new Group();
  model.scale.setScalar(BOMB_SCALE);
  group.add(model);

  const body = new Mesh(bombBodyGeometry, bombBodyMaterial);
  body.position.y = 0.21;
  model.add(body);

  for (const bandY of [0.1, 0.32]) {
    const band = new Mesh(bombBandGeometry, bombBandMaterial);
    band.position.y = bandY;
    model.add(band);
  }

  const fuse = new Mesh(fuseGeometry, fuseMaterial);
  fuse.position.set(0.02, 0.49, 0);
  fuse.rotation.z = -0.3;
  model.add(fuse);

  const spark = new Mesh(sparkGeometry, sparkMaterial);
  spark.position.set(0.05, 0.57, 0);
  model.add(spark);

  group.traverse((part) => {
    part.castShadow = true;
  });
  return { group, spark };
}

/**
 * Membuat api untuk satu petak: kotak oranye yang menyala (emissive) dan sedikit
 * transparan. Placeholder sampai partikel api dari Google Flow masuk (v0.2).
 */
export function buildFlame(): Mesh {
  const flame = new Mesh(flameGeometry, flameMaterial);
  flame.position.y = 0.2;
  return flame;
}
