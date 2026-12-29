import {
  BoxGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RingGeometry,
  SphereGeometry,
} from "three";
import type { BlastAxis, BlastType, PowerUpKind } from "@mercon-mania/game";
import { BOMB_TIER_STYLES, BOMB_TIERS, bombTier, type BombTier } from "./bombTiers";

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
const roketNoseGeometry = new ConeGeometry(0.17, 0.2, 16);
const kincirBladeGeometry = new BoxGeometry(0.2, 0.025, 0.07);
const tembusSpikeGeometry = new ConeGeometry(0.05, 0.16, 8);

/** Material tabung dan pita untuk setiap tingkat mercon (bombTiers.ts), dibuat sekali. */
const tierMaterials = new Map<BombTier, { body: MeshStandardMaterial; band: MeshStandardMaterial }>(
  BOMB_TIERS.map((tier) => {
    const style = BOMB_TIER_STYLES[tier];
    const band = new MeshStandardMaterial({
      color: style.bandColor,
      roughness: 0.4,
      emissive: style.glowingBands ? style.bandColor : 0x000000,
      emissiveIntensity: style.glowingBands ? 0.8 : 0,
    });
    return [tier, { body: new MeshStandardMaterial({ color: style.bodyColor, roughness: 0.6 }), band }];
  }),
);
const bombBodyMaterial = new MeshStandardMaterial({ color: BOMB_TIER_STYLES.biasa.bodyColor, roughness: 0.6 });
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
 * Warna penanda jenis mercon (moncong roket, baling-baling kincir, paku tembus). Sama
 * dengan warna alas power-up jenis itu, supaya pemain bisa mencocokkan mercon yang
 * tergeletak dengan power-up yang diambil pemiliknya.
 */
const ROKET_COLOR = 0xffd60a;
const KINCIR_COLOR = 0xf72585;
const TEMBUS_COLOR = 0xced4da;
const roketMaterial = new MeshStandardMaterial({ color: ROKET_COLOR, roughness: 0.4 });
const kincirMaterial = new MeshStandardMaterial({ color: KINCIR_COLOR, roughness: 0.5 });
const tembusMaterial = new MeshStandardMaterial({ color: TEMBUS_COLOR, roughness: 0.25, metalness: 0.6 });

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
 * Membuat mercon: tabung dengan pita, sumbu, dan percikan di ujungnya. Warna, ukuran,
 * dan jumlah pita mengikuti tingkat mercon dari jangkauannya (bombTiers.ts): biasa merah
 * 2 pita, kuat oranye 3 pita, dahsyat ungu 4 pita menyala.
 *
 * Bentuk ledakan terbaca dari bentuk modelnya (ADR-0021):
 * - plus: tabung berdiri biasa.
 * - roket: tabung rebah searah garis ledakannya (axis), moncong kuning di kedua ujung.
 * - kincir: tabung berdiri dengan empat baling-baling merah muda ke arah diagonal.
 * - tembus: tabung berdiri dengan empat paku perak ke empat arah lurus.
 *
 * Titik asal di dasar mercon. Dipanggil dari GameView setiap ada mercon baru di state,
 * dan dari layar Cara main.
 */
export function buildBomb(range: number, blastType: BlastType = "plus", axis: BlastAxis = "horizontal"): BombModel {
  const tier = bombTier(range);
  const style = BOMB_TIER_STYLES[tier];
  const materials = tierMaterials.get(tier);
  if (materials === undefined) {
    throw new Error(`No materials for bomb tier ${tier}`);
  }
  const group = new Group();
  const model = new Group();
  model.scale.setScalar(BOMB_SCALE * style.scale);
  group.add(model);

  if (blastType === "roket") {
    const spark = buildLyingRoket(model, materials, style.bands, axis);
    group.traverse((part) => {
      part.castShadow = true;
    });
    return { group, spark };
  }

  const body = new Mesh(bombBodyGeometry, materials.body);
  body.position.y = 0.21;
  model.add(body);

  // Pita dibagi rata di sepanjang tabung (tinggi 0,42), dari y 0,08 sampai 0,34.
  for (let i = 0; i < style.bands; i++) {
    const band = new Mesh(bombBandGeometry, materials.band);
    band.position.y = 0.08 + (0.26 * i) / Math.max(1, style.bands - 1);
    model.add(band);
  }

  const fuse = new Mesh(fuseGeometry, fuseMaterial);
  fuse.position.set(0.02, 0.49, 0);
  fuse.rotation.z = -0.3;
  model.add(fuse);

  const spark = new Mesh(sparkGeometry, sparkMaterial);
  spark.position.set(0.05, 0.57, 0);
  model.add(spark);

  if (blastType === "kincir") {
    addKincirBlades(model);
  } else if (blastType === "tembus") {
    addTembusSpikes(model);
  }

  group.traverse((part) => {
    part.castShadow = true;
  });
  return { group, spark };
}

/**
 * Isi model mercon roket: tabung rebah sepanjang sumbu x, moncong di kedua ujung (ledakan
 * roket jalan ke dua arah), sumbu tegak di tengah. Untuk sumbu vertical (atas dan bawah
 * di peta = sumbu z dunia), semuanya diputar 90 derajat.
 * Dipanggil dari buildBomb. Mengembalikan percikan supaya bisa dikedipkan GameView.
 */
function buildLyingRoket(
  model: Group,
  materials: { body: MeshStandardMaterial; band: MeshStandardMaterial },
  bands: number,
  axis: BlastAxis,
): Mesh {
  const lying = new Group();
  lying.rotation.y = axis === "vertical" ? Math.PI / 2 : 0;
  model.add(lying);

  // Tabung setinggi 0,42 direbahkan ke sumbu x, dasarnya menyentuh lantai (jari-jari 0,17).
  const body = new Mesh(bombBodyGeometry, materials.body);
  body.rotation.z = Math.PI / 2;
  body.position.y = 0.17;
  lying.add(body);
  for (let i = 0; i < bands; i++) {
    const band = new Mesh(bombBandGeometry, materials.band);
    band.rotation.z = Math.PI / 2;
    band.position.set(-0.13 + (0.26 * i) / Math.max(1, bands - 1), 0.17, 0);
    lying.add(band);
  }
  for (const side of [-1, 1]) {
    const nose = new Mesh(roketNoseGeometry, roketMaterial);
    nose.rotation.z = -side * (Math.PI / 2);
    nose.position.set(side * 0.31, 0.17, 0);
    lying.add(nose);
  }

  const fuse = new Mesh(fuseGeometry, fuseMaterial);
  fuse.position.set(0.02, 0.4, 0);
  fuse.rotation.z = -0.3;
  lying.add(fuse);
  const spark = new Mesh(sparkGeometry, sparkMaterial);
  spark.position.set(0.05, 0.48, 0);
  lying.add(spark);
  return spark;
}

/**
 * Empat baling-baling kincir di tengah tabung, mengarah ke empat diagonal (45, 135, 225,
 * dan 315 derajat), sama dengan arah ledakan kincir. Dipanggil dari buildBomb.
 */
function addKincirBlades(model: Group): void {
  for (let i = 0; i < 4; i++) {
    const angle = Math.PI / 4 + (i * Math.PI) / 2;
    const blade = new Mesh(kincirBladeGeometry, kincirMaterial);
    blade.position.set(Math.cos(angle) * 0.26, 0.3, Math.sin(angle) * 0.26);
    blade.rotation.y = -angle;
    blade.rotation.x = 0.5;
    model.add(blade);
  }
}

/**
 * Empat paku perak yang menembus keluar dari tabung ke empat arah lurus, sama dengan
 * arah ledakan tembus. Dipanggil dari buildBomb.
 */
function addTembusSpikes(model: Group): void {
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const spike = new Mesh(tembusSpikeGeometry, tembusMaterial);
    // Kerucut menunjuk ke +y; dimiringkan 90 derajat lalu diputar ke arahnya.
    const holder = new Group();
    holder.rotation.y = -angle;
    spike.rotation.z = -Math.PI / 2;
    spike.position.set(0.24, 0.21, 0);
    holder.add(spike);
    model.add(holder);
  }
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

const throwMarkerGeometry = new RingGeometry(0.28, 0.42, 28);
/**
 * Material penanda lemparan, dipakai bersama semua penanda. GameView mengubah opacity-nya
 * setiap frame, jadi semua penanda berkedip serempak.
 */
export const throwMarkerMaterial = new MeshBasicMaterial({
  color: 0xff3b3b,
  transparent: true,
  opacity: 0.8,
  depthWrite: false,
});

/**
 * Penanda petak tujuan lemparan penonton: cincin merah rata di lantai. Dipanggil GameView
 * untuk setiap lemparan yang sedang terbang.
 */
export function buildThrowMarker(): Mesh {
  const marker = new Mesh(throwMarkerGeometry, throwMarkerMaterial);
  marker.rotation.x = -Math.PI / 2;
  marker.position.y = 0.06;
  return marker;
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
// Setiap jenis punya warna alas sendiri supaya bisa dikenali dari jauh:
// oranye = Bubuk Mesiu, merah = Mercon Renteng, biru = Sepatu Lebaran, hijau = Sandal Jepit,
// kuning = Kembang Api Roket, merah muda = Kembang Api Kincir, perak = Mercon Tembus.

/** Warna alas setiap power-up. Dipakai juga layar Cara main supaya warnanya sama. */
export const POWER_UP_COLORS: Readonly<Record<PowerUpKind, number>> = {
  range: 0xff8c1a,
  bombs: 0xe63946,
  speed: 0x4cc9f0,
  kick: 0x52b788,
  roket: ROKET_COLOR,
  kincir: KINCIR_COLOR,
  tembus: TEMBUS_COLOR,
};

/**
 * Ukuran power-up. Ikon dibuat dari bentuk dasar berukuran kecil di bawah, lalu seluruhnya
 * diperbesar POWER_UP_ICON_SCALE kali supaya terbaca di layar HP dan dari kamera atas.
 * Contoh: sepatu 0,32 petak x 1,7 = sekitar 0,54 petak. Alas 0,88 petak hampir memenuhi
 * petaknya tanpa menyentuh tembok di sebelahnya.
 */
const POWER_UP_ICON_SCALE = 1.7;
const POWER_UP_BASE_RADIUS = 0.44;
/** Tinggi tengah ikon di atas lantai dan jarak naik turunnya, dipakai GameView dan layar Cara main. */
export const POWER_UP_ICON_HEIGHT = 0.55;
export const POWER_UP_ICON_BOB = 0.06;

const powerUpBaseGeometry = new CylinderGeometry(POWER_UP_BASE_RADIUS, POWER_UP_BASE_RADIUS, 0.05, 24);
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
const miniNoseGeometry = new ConeGeometry(0.05, 0.1, 10);
const miniBladeGeometry = new BoxGeometry(0.15, 0.02, 0.07);
const miniHubGeometry = new SphereGeometry(0.035, 8, 6);
const miniSpikeGeometry = new ConeGeometry(0.025, 0.09, 6);

const powerUpBaseMaterials: Record<PowerUpKind, MeshStandardMaterial> = {
  range: glowMaterial(POWER_UP_COLORS.range),
  bombs: glowMaterial(POWER_UP_COLORS.bombs),
  speed: glowMaterial(POWER_UP_COLORS.speed),
  kick: glowMaterial(POWER_UP_COLORS.kick),
  roket: glowMaterial(POWER_UP_COLORS.roket),
  kincir: glowMaterial(POWER_UP_COLORS.kincir),
  tembus: glowMaterial(POWER_UP_COLORS.tembus),
};
const bladeLightMaterial = new MeshStandardMaterial({ color: 0xfff0f6, roughness: 0.5 });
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
  icon.scale.setScalar(POWER_UP_ICON_SCALE);
  icon.position.y = POWER_UP_ICON_HEIGHT;
  icon.traverse((part) => {
    part.castShadow = true;
  });
  group.add(icon);
  return { group, icon };
}

/**
 * Ikon sesuai jenis: karung mesiu, tiga mercon terikat, sepatu, sandal jepit, roket
 * kembang api, kincir, atau mercon berpaku (tembus).
 */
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
    case "roket": {
      // Roket kembang api miring: tabung merah, moncong kuning, tongkat kayu di bawah.
      const rocket = new Group();
      rocket.rotation.z = -0.4;
      const body = new Mesh(miniBombGeometry, bombBodyMaterial);
      const nose = new Mesh(miniNoseGeometry, roketMaterial);
      nose.position.y = 0.16;
      const stick = new Mesh(stringGeometry, fuseMaterial);
      stick.position.set(0.05, -0.2, 0);
      rocket.add(body, nose, stick);
      icon.add(rocket);
      break;
    }
    case "kincir": {
      // Kincir kertas rebah sedikit, empat baling-baling berselang warna, berbentuk X.
      const wheel = new Group();
      wheel.rotation.x = 0.6;
      wheel.add(new Mesh(miniHubGeometry, kincirMaterial));
      for (let i = 0; i < 4; i++) {
        const angle = Math.PI / 4 + (i * Math.PI) / 2;
        const blade = new Mesh(miniBladeGeometry, i % 2 === 0 ? kincirMaterial : bladeLightMaterial);
        blade.position.set(Math.cos(angle) * 0.1, 0, Math.sin(angle) * 0.1);
        blade.rotation.y = -angle;
        wheel.add(blade);
      }
      icon.add(wheel);
      break;
    }
    case "tembus": {
      // Mercon kecil dengan empat paku perak ke empat arah lurus.
      icon.add(new Mesh(miniBombGeometry, bombBodyMaterial));
      for (let i = 0; i < 4; i++) {
        const holder = new Group();
        holder.rotation.y = (i * Math.PI) / 2;
        const spike = new Mesh(miniSpikeGeometry, tembusMaterial);
        spike.rotation.z = -Math.PI / 2;
        spike.position.x = 0.09;
        holder.add(spike);
        icon.add(holder);
      }
      break;
    }
  }
  return icon;
}
