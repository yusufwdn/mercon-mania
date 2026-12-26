import {
  BoxGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
} from "three";
import type { PowerUpKind } from "@mercon-mania/game";

// Model mercon, api, dan power-up. Keduanya sering dibuat dan dihapus selama ronde, jadi geometri dan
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

const chiliBodyGeometry = new CapsuleGeometry(0.07, 0.3, 4, 10);
const chiliStemGeometry = new CylinderGeometry(0.02, 0.035, 0.08, 6);
const chiliBodyMaterial = new MeshStandardMaterial({ color: 0xe63946, roughness: 0.35 });
const chiliStemMaterial = new MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.8 });

/**
 * Membuat cabe rawit milik pocong: cabe merah yang tergeletak miring, tangkai hijau di
 * pangkal, sumbu dan percikan di ujung. Bentuknya sengaja beda dari mercon (lebih kecil,
 * tidur) supaya pemain langsung tahu jangkauannya cuma 1 petak.
 * Dipanggil dari GameView untuk mercon berjenis "cabeRawit". Bentuk keluarannya sama
 * dengan buildBomb(), jadi animasi berdenyutnya dipakai ulang.
 */
export function buildCabeRawit(): BombModel {
  const group = new Group();
  const model = new Group();
  model.scale.setScalar(BOMB_SCALE);
  group.add(model);

  const chili = new Group();
  chili.position.y = 0.08;
  chili.rotation.z = Math.PI / 2 - 0.25;
  model.add(chili);

  const body = new Mesh(chiliBodyGeometry, chiliBodyMaterial);
  chili.add(body);
  const stem = new Mesh(chiliStemGeometry, chiliStemMaterial);
  stem.position.y = 0.25;
  chili.add(stem);

  const fuse = new Mesh(fuseGeometry, fuseMaterial);
  fuse.position.set(0.24, 0.12, 0);
  fuse.rotation.z = -0.9;
  model.add(fuse);

  const spark = new Mesh(sparkGeometry, sparkMaterial);
  spark.position.set(0.31, 0.17, 0);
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

// ---------------------------------------------------------------------------------------
// Power-up. Placeholder dari bentuk dasar sampai ikon dari Google Flow masuk (v0.2).
// Setiap jenis punya warna alas sendiri supaya bisa dikenali dari jauh walau ikonnya kecil:
// oranye = Bubuk Mesiu, merah = Mercon Renteng, biru = Sepatu Lebaran, hijau = Sandal Jepit.

const POWER_UP_COLORS: Record<PowerUpKind, number> = {
  range: 0xff8c1a,
  bombs: 0xe63946,
  speed: 0x4cc9f0,
  kick: 0x52b788,
};

const powerUpBaseGeometry = new CylinderGeometry(0.36, 0.36, 0.05, 24);
const sackGeometry = new SphereGeometry(0.15, 12, 10);
const sackTieGeometry = new ConeGeometry(0.06, 0.1, 8);
const smallFlameGeometry = new ConeGeometry(0.06, 0.14, 8);
const miniBombGeometry = new CylinderGeometry(0.045, 0.045, 0.22, 10);
const stringGeometry = new CylinderGeometry(0.01, 0.01, 0.26, 4);
const shoeSoleGeometry = new BoxGeometry(0.32, 0.05, 0.15);
const shoeBodyGeometry = new BoxGeometry(0.3, 0.08, 0.14);
const shoeAnkleGeometry = new BoxGeometry(0.12, 0.12, 0.14);
const sandalSoleGeometry = new BoxGeometry(0.34, 0.04, 0.16);
const sandalStrapGeometry = new BoxGeometry(0.16, 0.025, 0.025);

const powerUpBaseMaterials: Record<PowerUpKind, MeshStandardMaterial> = {
  range: glowMaterial(POWER_UP_COLORS.range),
  bombs: glowMaterial(POWER_UP_COLORS.bombs),
  speed: glowMaterial(POWER_UP_COLORS.speed),
  kick: glowMaterial(POWER_UP_COLORS.kick),
};
const sackMaterial = new MeshStandardMaterial({ color: 0x8d5a2b, roughness: 0.9 });
const shoeMaterial = new MeshStandardMaterial({ color: 0xf5f0e6, roughness: 0.6 });
const shoeSoleMaterial = new MeshStandardMaterial({ color: 0x1d3557, roughness: 0.8 });
const sandalSoleMaterial = new MeshStandardMaterial({ color: 0x2a9d8f, roughness: 0.7 });
const sandalStrapMaterial = new MeshStandardMaterial({ color: 0xf1faee, roughness: 0.6 });

/** Material alas yang sedikit menyala, supaya power-up menonjol di lantai yang gelap. */
function glowMaterial(color: number): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6 });
}

/**
 * Model satu power-up.
 * - group: seluruh power-up, diletakkan di tengah petak.
 * - icon: bagian yang melayang dan berputar, dianimasikan oleh GameView.
 */
export interface PowerUpModel {
  group: Group;
  icon: Group;
}

/**
 * Membuat power-up: alas bulat berwarna di lantai dan ikon kecil di atasnya.
 * Dipanggil dari GameView setiap ada power-up baru di state.
 */
export function buildPowerUp(kind: PowerUpKind): PowerUpModel {
  const group = new Group();
  const base = new Mesh(powerUpBaseGeometry, powerUpBaseMaterials[kind]);
  base.position.y = 0.03;
  group.add(base);

  const icon = buildPowerUpIcon(kind);
  icon.position.y = 0.4;
  icon.traverse((part) => {
    part.castShadow = true;
  });
  group.add(icon);
  return { group, icon };
}

/** Ikon sesuai jenis: karung mesiu, tiga mercon terikat, sepatu, atau sandal jepit. */
function buildPowerUpIcon(kind: PowerUpKind): Group {
  const icon = new Group();
  switch (kind) {
    case "range": {
      const sack = new Mesh(sackGeometry, sackMaterial);
      sack.scale.y = 1.1;
      const tie = new Mesh(sackTieGeometry, sackMaterial);
      tie.position.y = 0.17;
      const flame = new Mesh(smallFlameGeometry, flameMaterial);
      flame.position.y = 0.28;
      icon.add(sack, tie, flame);
      break;
    }
    case "bombs": {
      for (const offset of [-0.1, 0, 0.1]) {
        const bomb = new Mesh(miniBombGeometry, bombBodyMaterial);
        bomb.position.x = offset;
        icon.add(bomb);
      }
      const string = new Mesh(stringGeometry, fuseMaterial);
      string.rotation.z = Math.PI / 2;
      string.position.y = 0.12;
      icon.add(string);
      break;
    }
    case "speed": {
      const sole = new Mesh(shoeSoleGeometry, shoeSoleMaterial);
      sole.position.y = -0.08;
      const body = new Mesh(shoeBodyGeometry, shoeMaterial);
      body.position.y = -0.02;
      const ankle = new Mesh(shoeAnkleGeometry, shoeMaterial);
      ankle.position.set(-0.09, 0.07, 0);
      icon.add(sole, body, ankle);
      break;
    }
    case "kick": {
      // Sandal jepit dimiringkan supaya tali berbentuk V-nya terlihat dari kamera atas.
      const sandal = new Group();
      sandal.rotation.x = 0.7;
      const sole = new Mesh(sandalSoleGeometry, sandalSoleMaterial);
      sandal.add(sole);
      for (const side of [-1, 1]) {
        const strap = new Mesh(sandalStrapGeometry, sandalStrapMaterial);
        strap.position.set(0.02, 0.03, side * 0.04);
        strap.rotation.y = side * 0.5;
        sandal.add(strap);
      }
      icon.add(sandal);
      break;
    }
  }
  return icon;
}
