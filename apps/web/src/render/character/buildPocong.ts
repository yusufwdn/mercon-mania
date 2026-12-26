import {
  CapsuleGeometry,
  CircleGeometry,
  ConeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { skinHex } from "../../character/look";
import { CHARACTER_SCALE } from "./buildCharacter";

const SHROUD_COLOR = 0xf2efe6;
const TIE_COLOR = 0xd9d3c4;
const EYE_COLOR = 0x1d1a18;
/** Tingkat tembus pandang kain kafan: 0 tak terlihat, 1 padat. Wajah dan mata sedikit lebih padat supaya tetap terbaca. */
const SHROUD_OPACITY = 0.5;
const FACE_OPACITY = 0.75;

/**
 * Membangun pocong: badan terbungkus kain kafan putih (kapsul tinggi), wajah bulat
 * terbuka dengan warna kulit pemain, ikatan di atas kepala, leher, dan kaki. Kartun dan
 * lucu, bukan seram (docs/design/game-design.md Bagian 4.5).
 *
 * Dipanggil dari: GameView saat pemain bangkit jadi pocong (event pocongRose atau status
 * "pocong" pertama kali terlihat). Input: indeks warna kulit dari CharacterLook pemain,
 * supaya pocong masih bisa dikenali sebagai pemain yang sama.
 *
 * Seperti buildCharacter(), dua lapis Group: lapis luar digerakkan dan dianimasikan
 * (lompat) oleh GameView, lapis dalam diperbesar sekali dengan CHARACTER_SCALE.
 *
 * Pocong digambar tembus pandang, seperti hantu. Material transparan tidak menulis ke
 * depth buffer (depthWrite false), supaya wajah dan ikatan di permukaan kain tidak
 * hilang tertutup badannya sendiri, dan urutan gambar dipaksa: badan dulu, baru wajah,
 * mata, dan ikatan (renderOrder). Pocong juga tidak menjatuhkan bayangan, karena
 * bayangan pekat di bawah benda tembus pandang terlihat janggal.
 */
export function buildPocong(skin: number): Group {
  const pocong = new Group();
  const model = new Group();
  model.scale.setScalar(CHARACTER_SCALE);
  pocong.add(model);

  const shroud = ghostMaterial(SHROUD_COLOR, SHROUD_OPACITY);
  const tie = ghostMaterial(TIE_COLOR, SHROUD_OPACITY);

  // Kapsul dari kaki sampai kepala: jari-jari 0.2, bagian lurus 0.5 -> tinggi total 0.9.
  const body = new Mesh(new CapsuleGeometry(0.2, 0.5, 6, 16), shroud);
  body.position.y = 0.45;
  model.add(body);

  const face = new Mesh(new CircleGeometry(0.1, 20), ghostMaterial(skinHex(skin), FACE_OPACITY));
  face.position.set(0, 0.7, 0.197);
  model.add(face);

  const eyeGeometry = new SphereGeometry(0.018, 8, 6);
  const eyeMaterial = ghostMaterial(EYE_COLOR, FACE_OPACITY);
  for (const side of [-1, 1]) {
    const eye = new Mesh(eyeGeometry, eyeMaterial);
    eye.position.set(side * 0.035, 0.72, 0.2);
    model.add(eye);
  }

  // Ikatan: simpul dan dua ujung kain di atas kepala, lalu tali di leher dan pergelangan kaki.
  const knot = new Mesh(new SphereGeometry(0.05, 10, 8), tie);
  knot.position.y = 0.92;
  model.add(knot);
  for (const side of [-1, 1]) {
    const end = new Mesh(new ConeGeometry(0.035, 0.12, 8), tie);
    end.position.set(side * 0.05, 0.98, 0);
    end.rotation.z = -side * 0.6;
    model.add(end);
  }
  for (const y of [0.58, 0.1]) {
    const band = new Mesh(new TorusGeometry(y > 0.3 ? 0.17 : 0.16, 0.018, 6, 20), tie);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    model.add(band);
  }

  // Badan digambar pertama (renderOrder 0), semua bagian di permukaannya sesudahnya.
  model.children.forEach((part) => {
    part.renderOrder = part === body ? 0 : 1;
  });
  return pocong;
}

/** Material tembus pandang untuk bagian pocong (lihat komentar buildPocong). */
function ghostMaterial(color: number, opacity: number): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: 0.9, transparent: true, opacity, depthWrite: false });
}
