import {
  BoxGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { HAIR_COLOR, type HairStyle, type Headwear } from "../../character/look";
import { EYE_FORWARD, EYE_SPREAD, EYE_Y, HEAD_RADIUS, HEAD_Y } from "./proportions";

// Bagian kepala: mata, rambut, penutup kepala, dan kacamata. Dipanggil dari
// buildCharacter.ts. Semua fungsi menambahkan mesh ke `model` (Group dalam karakter).

/** Dua mata hitam kecil di sisi depan kepala. */
export function addEyes(model: Group): void {
  const material = new MeshStandardMaterial({ color: 0x1a1a1a });
  const geometry = new SphereGeometry(0.035, 10, 8);
  for (const side of [-1, 1]) {
    const eye = new Mesh(geometry, material);
    eye.position.set(side * EYE_SPREAD, EYE_Y, EYE_FORWARD);
    model.add(eye);
  }
}

/**
 * Menambahkan rambut sesuai gaya. Semua gaya dibangun dari "tudung": potongan atas bola
 * yang sedikit lebih besar dari kepala, lalu ditambah bentuk khas tiap gaya.
 *
 * `topCovered` true kalau ada peci atau topi: ikal di puncak kepala tidak digambar,
 * karena akan menembus penutup kepala.
 */
export function addHair(model: Group, style: HairStyle, topCovered: boolean): void {
  const material = new MeshStandardMaterial({ color: HAIR_COLOR, roughness: 0.9 });
  switch (style) {
    case "cepak":
      model.add(createHairCap(material, 0.85, 0.15, 0.006));
      return;
    case "pendek":
      model.add(createHairCap(material, 1.2, 0.4, 0.012));
      return;
    case "keriting":
      model.add(createHairCap(material, 1.05, 0.3, 0.012));
      addCurls(model, material, topCovered);
      return;
    case "belah-tengah":
      addParting(model, material);
      return;
    case "panjang-diikat":
      model.add(createHairCap(material, 1.2, 0.4, 0.012));
      addPonytail(model, material);
      return;
  }
}

/**
 * Tudung rambut. `coverRad` adalah seberapa jauh tudung turun dari puncak kepala (radian),
 * `tiltBackRad` memiringkannya ke belakang supaya bagian belakang tertutup lebih rendah
 * dan dahi tetap terbuka.
 * Contoh pendek: 1,2 - 0,4 = 0,8 radian di depan (di atas mata), 1,6 radian di belakang.
 */
function createHairCap(
  material: MeshStandardMaterial,
  coverRad: number,
  tiltBackRad: number,
  thickness: number,
): Mesh {
  const cap = new Mesh(
    new SphereGeometry(HEAD_RADIUS + thickness, 24, 12, 0, Math.PI * 2, 0, coverRad),
    material,
  );
  cap.position.y = HEAD_Y;
  // Rotasi x negatif memiringkan puncak tudung ke belakang (-z).
  cap.rotation.x = -tiltBackRad;
  return cap;
}

/**
 * Ikal-ikal kecil di atas dan belakang kepala. Posisi dihitung dari sudut bola:
 * theta dari puncak, phi keliling kepala (phi 0 = depan). Bagian depan dilewati supaya
 * dahi tidak tertutup.
 */
function addCurls(model: Group, material: MeshStandardMaterial, topCovered: boolean): void {
  const geometry = new SphereGeometry(0.055, 10, 8);
  const rings: { theta: number; count: number; skipFront: number }[] = [
    { theta: 0, count: 1, skipFront: 0 },
    { theta: 0.45, count: 6, skipFront: 0 },
    { theta: 0.95, count: 8, skipFront: 0.9 },
    { theta: 1.35, count: 5, skipFront: 1.9 },
  ];
  // Di bawah peci atau topi hanya ikal yang lebih rendah dari 0,8 radian yang terlihat.
  const visibleRings = topCovered ? rings.filter((ring) => ring.theta > 0.8) : rings;
  const radius = HEAD_RADIUS + 0.02;
  for (const ring of visibleRings) {
    const span = Math.PI * 2 - ring.skipFront * 2;
    for (let i = 0; i < ring.count; i++) {
      const phi = ring.skipFront + (span * (i + 0.5)) / ring.count;
      const curl = new Mesh(geometry, material);
      curl.position.set(
        radius * Math.sin(ring.theta) * Math.sin(phi),
        HEAD_Y + radius * Math.cos(ring.theta),
        radius * Math.sin(ring.theta) * Math.cos(phi),
      );
      model.add(curl);
    }
  }
}

/**
 * Rambut belah tengah: dua setengah tudung (kiri dan kanan) yang masing-masing dimiringkan
 * sedikit ke samping, sehingga ada celah tipis di tengah kepala.
 *
 * Di SphereGeometry, phi -pi/2 sampai pi/2 adalah sisi kiri (-x), pi/2 sampai 3pi/2 sisi
 * kanan (+x).
 */
function addParting(model: Group, material: MeshStandardMaterial): void {
  for (const side of [-1, 1]) {
    const half = new Mesh(
      new SphereGeometry(HEAD_RADIUS + 0.014, 16, 12, side < 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI, 0, 1.2),
      material,
    );
    half.position.y = HEAD_Y;
    half.rotation.x = -0.35;
    // Rotasi z positif memiringkan puncak ke kiri (-x), negatif ke kanan.
    half.rotation.z = side < 0 ? 0.1 : -0.1;
    model.add(half);
  }
}

/** Kuncir: ikat kecil di belakang kepala, lalu kapsul rambut yang menjuntai. */
function addPonytail(model: Group, material: MeshStandardMaterial): void {
  const tie = new Mesh(new SphereGeometry(0.045, 10, 8), material);
  tie.position.set(0, HEAD_Y + 0.02, -HEAD_RADIUS - 0.01);
  model.add(tie);

  const tail = new Mesh(new CapsuleGeometry(0.06, 0.16, 4, 10), material);
  tail.position.set(0, HEAD_Y - 0.1, -HEAD_RADIUS - 0.05);
  tail.rotation.x = 0.3;
  model.add(tail);
}

/**
 * Menempel penutup kepala sesuai pilihan. "none" tidak menambah apa pun.
 * `kerudungHex` hanya dipakai kerudung.
 */
export function addHeadwear(model: Group, headwear: Headwear, kerudungHex: number): void {
  switch (headwear) {
    case "none":
      return;
    case "peci-hitam":
    case "peci-putih": {
      const color = headwear === "peci-hitam" ? 0x15151a : 0xf2f0ea;
      const peci = new Mesh(
        new CylinderGeometry(0.15, 0.17, 0.13, 20),
        new MeshStandardMaterial({ color, roughness: 0.5 }),
      );
      peci.position.y = HEAD_Y + 0.15;
      model.add(peci);
      return;
    }
    case "kerudung":
      addKerudung(model, kerudungHex);
      return;
    case "topi": {
      const brim = new Mesh(
        new ConeGeometry(0.32, 0.12, 24),
        new MeshStandardMaterial({ color: 0xd9b26a, roughness: 0.9 }),
      );
      brim.position.y = HEAD_Y + 0.2;
      model.add(brim);
      return;
    }
  }
}

/** Lebar setengah lubang wajah kerudung, dalam radian keliling kepala (sekitar 40 derajat). */
const FACE_HALF_WIDTH_RAD = 0.7;
/** Batas atas lubang wajah, diukur dari puncak kepala. 0,95 radian = sedikit di atas mata. */
const FACE_TOP_RAD = 0.95;
/** Batas bawah lubang wajah (dagu). Di bawahnya kerudung kembali utuh menutup leher. */
const FACE_BOTTOM_RAD = 2.2;

/**
 * Kerudung, disusun dari tiga potongan bola yang sedikit lebih besar dari kepala:
 * 1. Tudung atas: utuh sekeliling kepala, dari puncak sampai di atas mata (menutup dahi).
 * 2. Sisi dan belakang: dari atas mata sampai dagu, dengan celah di depan untuk wajah.
 * 3. Bawah: utuh lagi dari dagu ke bawah, menutup leher.
 * Ditambah kain yang menjuntai menutupi leher dan bahu.
 *
 * Di SphereGeometry, titik dengan phi = pi/2 berada di +z (depan), jadi celah wajah
 * dipusatkan di pi/2.
 */
function addKerudung(model: Group, hex: number): void {
  const material = new MeshStandardMaterial({ color: hex, roughness: 0.8 });
  const radius = HEAD_RADIUS + 0.025;
  const top = new Mesh(new SphereGeometry(radius, 24, 10, 0, Math.PI * 2, 0, FACE_TOP_RAD), material);
  top.position.y = HEAD_Y;
  model.add(top);

  const sides = new Mesh(
    new SphereGeometry(
      radius,
      24,
      12,
      Math.PI / 2 + FACE_HALF_WIDTH_RAD,
      Math.PI * 2 - FACE_HALF_WIDTH_RAD * 2,
      FACE_TOP_RAD,
      FACE_BOTTOM_RAD - FACE_TOP_RAD,
    ),
    material,
  );
  sides.position.y = HEAD_Y;
  model.add(sides);

  const bottom = new Mesh(
    new SphereGeometry(radius, 24, 6, 0, Math.PI * 2, FACE_BOTTOM_RAD, Math.PI - FACE_BOTTOM_RAD),
    material,
  );
  bottom.position.y = HEAD_Y;
  model.add(bottom);

  const drape = new Mesh(new CylinderGeometry(0.17, 0.25, 0.14, 20), material);
  drape.position.y = HEAD_Y - 0.16;
  model.add(drape);
}

/** Kacamata: dua lingkar di depan mata dan batang penghubung. */
export function addGlasses(model: Group): void {
  const material = new MeshStandardMaterial({ color: 0x202024, roughness: 0.4 });
  const rimGeometry = new TorusGeometry(0.048, 0.011, 8, 18);
  for (const side of [-1, 1]) {
    const rim = new Mesh(rimGeometry, material);
    rim.position.set(side * EYE_SPREAD, EYE_Y, EYE_FORWARD + 0.02);
    model.add(rim);
  }
  const bridge = new Mesh(new BoxGeometry(0.045, 0.012, 0.012), material);
  bridge.position.set(0, EYE_Y + 0.005, EYE_FORWARD + 0.02);
  model.add(bridge);
}
