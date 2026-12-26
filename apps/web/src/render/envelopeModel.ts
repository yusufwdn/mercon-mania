import {
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  RingGeometry,
  type Object3D,
} from "three";

// Model amplop THR di lantai arena (mode THR). Amplop hijau dengan pita emas, seperti
// amplop lebaran pada umumnya. Satu model mewakili satu tumpukan di satu petak: makin
// banyak isinya, makin tinggi tumpukannya. Alasnya cincin emas, bukan cakram seperti
// power-up, supaya dari kamera atas keduanya mudah dibedakan.

/** Paling banyak amplop yang digambar bertumpuk. Tumpukan lebih besar tetap 4 lembar, tapi cincinnya lebih terang. */
export const MAX_DRAWN_ENVELOPES = 4;

const envelopeGeometry = new BoxGeometry(0.46, 0.03, 0.3);
const bandGeometry = new BoxGeometry(0.08, 0.036, 0.305);
const sealGeometry = new CylinderGeometry(0.045, 0.045, 0.04, 12);
const baseGeometry = new RingGeometry(0.3, 0.4, 32);

// Sedikit bercahaya supaya tetap terlihat saat mati lampu di Lapangan.
const envelopeMaterial = new MeshStandardMaterial({
  color: 0x3cc46f,
  emissive: 0x1f7a43,
  emissiveIntensity: 0.35,
  roughness: 0.5,
});
const bandMaterial = new MeshStandardMaterial({
  color: 0xf4c542,
  emissive: 0xf4c542,
  emissiveIntensity: 0.25,
  roughness: 0.35,
  metalness: 0.4,
});
const sealMaterial = new MeshStandardMaterial({ color: 0xc1121f, roughness: 0.5 });
const baseMaterial = new MeshStandardMaterial({
  color: 0xf4c542,
  emissive: 0xf4c542,
  emissiveIntensity: 0.5,
  transparent: true,
  opacity: 0.6,
  side: DoubleSide,
});
const bigBaseMaterial = baseMaterial.clone();
bigBaseMaterial.opacity = 0.9;
bigBaseMaterial.emissiveIntensity = 0.9;

/**
 * Satu tumpukan amplop di tampilan.
 * - group: ditaruh di petaknya.
 * - stack: bagian yang dianimasikan (naik turun dan berputar pelan).
 * - amount: isi tumpukan saat model dibuat. Kalau isinya berubah, model dibuat ulang.
 */
export interface EnvelopePileModel {
  group: Group;
  stack: Group;
  amount: number;
}

/**
 * Membuat model tumpukan berisi `amount` amplop. Dipanggil GameView.syncEnvelopes() saat
 * ada tumpukan baru atau isinya berubah. Geometri dan material dipakai bersama semua
 * tumpukan, jadi membuat dan membuang model tidak perlu dispose.
 */
export function buildEnvelopePile(amount: number): EnvelopePileModel {
  const group = new Group();
  const base = new Mesh(baseGeometry, amount > MAX_DRAWN_ENVELOPES ? bigBaseMaterial : baseMaterial);
  base.rotation.x = -Math.PI / 2;
  base.position.y = 0.03;
  group.add(base);

  const stack = new Group();
  const drawn = Math.min(amount, MAX_DRAWN_ENVELOPES);
  for (let index = 0; index < drawn; index++) {
    const envelope = buildEnvelope();
    envelope.position.y = index * 0.04;
    // Tiap lembar sedikit diputar supaya tumpukan terlihat diletakkan asal, bukan rapi.
    envelope.rotation.y = (index % 2 === 0 ? 1 : -1) * 0.25 * index;
    stack.add(envelope);
  }
  stack.position.y = 0.3;
  // Dimiringkan ke arah kamera supaya muka amplop terlihat dari sudut kamera 65 derajat.
  stack.rotation.x = 0.5;
  stack.traverse((part) => {
    part.castShadow = true;
  });
  group.add(stack);
  return { group, stack, amount };
}

/** Satu lembar amplop: badan hijau, pita emas melintang, dan segel merah di tengah. */
function buildEnvelope(): Object3D {
  const envelope = new Group();
  const body = new Mesh(envelopeGeometry, envelopeMaterial);
  const band = new Mesh(bandGeometry, bandMaterial);
  const seal = new Mesh(sealGeometry, sealMaterial);
  seal.position.y = 0.01;
  envelope.add(body, band, seal);
  return envelope;
}
