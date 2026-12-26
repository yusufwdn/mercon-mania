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
 */
export function buildPocong(skin: number): Group {
  const pocong = new Group();
  const model = new Group();
  model.scale.setScalar(CHARACTER_SCALE);
  pocong.add(model);

  const shroud = new MeshStandardMaterial({ color: SHROUD_COLOR, roughness: 0.9 });
  const tie = new MeshStandardMaterial({ color: TIE_COLOR, roughness: 0.9 });

  // Kapsul dari kaki sampai kepala: jari-jari 0.2, bagian lurus 0.5 -> tinggi total 0.9.
  const body = new Mesh(new CapsuleGeometry(0.2, 0.5, 6, 16), shroud);
  body.position.y = 0.45;
  model.add(body);

  const face = new Mesh(
    new CircleGeometry(0.1, 20),
    new MeshStandardMaterial({ color: skinHex(skin), roughness: 0.6 }),
  );
  face.position.set(0, 0.7, 0.197);
  model.add(face);

  const eyeGeometry = new SphereGeometry(0.018, 8, 6);
  const eyeMaterial = new MeshStandardMaterial({ color: EYE_COLOR, roughness: 0.4 });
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

  pocong.traverse((part) => {
    part.castShadow = true;
  });
  return pocong;
}
