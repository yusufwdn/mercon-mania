import { Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, SphereGeometry } from "three";
import { clothHex, isHairVisible, skinHex, type CharacterLook } from "../../character/look";
import { addBottom, addSashSarung, addTop } from "./clothing";
import { addEyes, addGlasses, addHair, addHeadwear } from "./headParts";
import { HEAD_RADIUS, HEAD_Y } from "./proportions";

/**
 * Pembesaran model karakter. Ukuran dasar sekitar 0,9 petak terlalu kecil dilihat dari
 * kamera yang memuat seluruh peta, dan tertutup tiang setinggi 0,85 petak.
 */
export const CHARACTER_SCALE = 1.4;

/**
 * Membuat karakter bocah gaya "pion" dari bentuk-bentuk dasar Three.js, sesuai pilihan
 * kustomisasi `look` (character/look.ts).
 *
 * Dipanggil dari: GameView.showMatch(), satu kali untuk setiap pemain.
 * Output: Group yang titik asalnya di kaki karakter, tinggi total sekitar 1,3 petak
 * (1 petak = 1 unit dunia Three.js).
 *
 * Susunan dari bawah: bawahan -> atasan -> kepala -> mata -> rambut -> penutup kepala ->
 * aksesoris. Rinciannya ada di clothing.ts dan headParts.ts. Setiap karakter punya
 * material sendiri, jadi applyGosong() bisa menghitamkan satu karakter tanpa memengaruhi
 * yang lain.
 *
 * Melempar Error kalau indeks warna di `look` di luar palet.
 */
export function buildCharacter(look: CharacterLook): Group {
  // Dua lapis Group: `character` digerakkan dan dianimasikan (membal) oleh pemanggil,
  // `model` berisi bentuk-bentuknya dan diperbesar sekali di sini. Kalau skala ditaruh di
  // `character`, animasi membal akan menimpanya setiap frame.
  const character = new Group();
  const model = new Group();
  model.scale.setScalar(CHARACTER_SCALE);
  character.add(model);

  addBottom(model, look.bottom, clothHex(look.bottomColor));
  addTop(model, look.top, clothHex(look.topColor));

  const head = new Mesh(
    new SphereGeometry(HEAD_RADIUS, 24, 16),
    new MeshStandardMaterial({ color: skinHex(look.skin), roughness: 0.6 }),
  );
  head.position.y = HEAD_Y;
  model.add(head);

  addEyes(model);
  if (isHairVisible(look.headwear)) {
    addHair(model, look.hair, look.headwear !== "none");
  }
  addHeadwear(model, look.headwear, clothHex(look.headwearColor));
  addAccessory(model, look);

  // Semua bagian ikut menjatuhkan bayangan ke lantai.
  character.traverse((part) => {
    part.castShadow = true;
  });
  return character;
}

/** Aksesoris: kacamata, atau sarung diselempangkan dengan warna bawahan. */
function addAccessory(model: Group, look: CharacterLook): void {
  switch (look.accessory) {
    case "none":
      return;
    case "kacamata":
      addGlasses(model);
      return;
    case "sarung-selempang":
      addSashSarung(model, clothHex(look.bottomColor));
      return;
  }
}

const GOSONG_COLOR = 0x2b2522;

/**
 * Mengubah karakter menjadi versi gosong: semua bagian menghitam dan muncul rambut kribo
 * hangus di kepala. Efek kartun, bukan luka (docs/design/game-design.md Bagian 4.5).
 *
 * Dipanggil dari: GameView saat pemain berubah dari hidup menjadi gosong.
 */
export function applyGosong(character: Group): void {
  character.traverse((part) => {
    if (part instanceof Mesh && part.material instanceof MeshStandardMaterial) {
      part.material.color.setHex(GOSONG_COLOR);
      part.material.roughness = 1;
    }
  });

  const model = character.children[0];
  if (!(model instanceof Group)) {
    throw new Error("Character is missing its inner model group");
  }
  const afro = new Mesh(
    new IcosahedronGeometry(0.27, 1),
    new MeshStandardMaterial({ color: 0x1a1614, roughness: 1, flatShading: true }),
  );
  afro.position.y = HEAD_Y + 0.16;
  afro.castShadow = true;
  model.add(afro);
}
