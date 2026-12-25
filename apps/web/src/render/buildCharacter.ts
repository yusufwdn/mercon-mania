import {
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
} from "three";
import { PLAYER_COLORS } from "./palette";

/**
 * Pembesaran model karakter. Ukuran dasar sekitar 0,9 petak terlalu kecil dilihat dari
 * kamera yang memuat seluruh peta, dan tertutup tiang setinggi 0,85 petak.
 */
const CHARACTER_SCALE = 1.4;

/**
 * Jenis penutup kepala. Daftar lengkap yang direncanakan ada di
 * docs/design/game-design.md Bagian 6.
 */
export type Headwear = "none" | "peci-hitam" | "peci-putih" | "kerudung" | "topi";

/**
 * Pilihan kustomisasi satu karakter. Semua warna dalam format hex Three.js (0xRRGGBB).
 * Inilah keuntungan 3D: kustomisasi cukup mengganti warna material dan menempel bentuk
 * di kepala, berlaku otomatis untuk semua arah hadap.
 */
export interface CharacterLook {
  skin: number;
  top: number;
  sarung: number;
  headwear: Headwear;
}

/**
 * Membuat karakter bocah gaya "pion" dari bentuk-bentuk dasar Three.js.
 *
 * Dipanggil dari: buildMap3d.ts, satu kali untuk setiap titik muncul.
 * Output: Group yang titik asalnya di kaki karakter, tinggi total sekitar 1,3 petak
 * (1 petak = 1 unit dunia Three.js).
 *
 * Susunan dari bawah: sarung (silinder) -> badan/baju (kapsul) -> kepala (bola) ->
 * mata -> penutup kepala.
 */
export function buildCharacter(look: CharacterLook): Group {
  // Dua lapis Group: `character` digerakkan dan dianimasikan (membal) oleh pemanggil,
  // `model` berisi bentuk-bentuknya dan diperbesar sekali di sini. Kalau skala ditaruh di
  // `character`, animasi membal akan menimpanya setiap frame.
  const character = new Group();
  const model = new Group();
  model.scale.setScalar(CHARACTER_SCALE);
  character.add(model);

  const sarung = new Mesh(
    new CylinderGeometry(0.22, 0.26, 0.3, 20),
    new MeshStandardMaterial({ color: look.sarung, roughness: 0.8 }),
  );
  sarung.position.y = 0.15;
  model.add(sarung);

  const body = new Mesh(
    new CapsuleGeometry(0.2, 0.18, 6, 16),
    new MeshStandardMaterial({ color: look.top, roughness: 0.7 }),
  );
  body.position.y = 0.42;
  model.add(body);

  const head = new Mesh(
    new SphereGeometry(0.19, 24, 16),
    new MeshStandardMaterial({ color: look.skin, roughness: 0.6 }),
  );
  head.position.y = 0.7;
  model.add(head);

  addEyes(model);
  addHeadwear(model, look.headwear);

  // Semua bagian ikut menjatuhkan bayangan ke lantai.
  character.traverse((part) => {
    part.castShadow = true;
  });
  return character;
}

/** Dua mata hitam kecil di sisi depan kepala (arah +z = menghadap kamera). */
function addEyes(character: Group): void {
  const eyeMaterial = new MeshStandardMaterial({ color: 0x1a1a1a });
  const eyeGeometry = new SphereGeometry(0.035, 10, 8);
  for (const side of [-1, 1]) {
    const eye = new Mesh(eyeGeometry, eyeMaterial);
    eye.position.set(side * 0.07, 0.72, 0.17);
    character.add(eye);
  }
}

/** Menempel penutup kepala sesuai pilihan. "none" tidak menambah apa pun. */
function addHeadwear(character: Group, headwear: Headwear): void {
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
      peci.position.y = 0.85;
      character.add(peci);
      return;
    }
    case "kerudung": {
      // Bola sedikit lebih besar dari kepala, dengan celah 90 derajat untuk wajah.
      // Celah SphereGeometry berada di arah -x, jadi diputar 90 derajat ke arah +z
      // (depan, tempat mata berada).
      const kerudung = new Mesh(
        new SphereGeometry(0.215, 24, 16, Math.PI * 0.25, Math.PI * 1.5),
        new MeshStandardMaterial({ color: 0x3d8b7a, roughness: 0.8 }),
      );
      kerudung.position.y = 0.7;
      kerudung.rotation.y = Math.PI / 2;
      character.add(kerudung);
      return;
    }
    case "topi": {
      const brim = new Mesh(
        new ConeGeometry(0.32, 0.12, 24),
        new MeshStandardMaterial({ color: 0xd9b26a, roughness: 0.9 }),
      );
      brim.position.y = 0.9;
      character.add(brim);
      return;
    }
  }
}

/**
 * Tampilan contoh untuk 8 pemain sampai layar kustomisasi dibuat (v0.2). Sekaligus
 * memperlihatkan variasi warna kulit, sarung, dan penutup kepala. Warna baju diambil dari
 * warna pemain supaya mudah dibedakan.
 */
const SAMPLE_LOOKS: readonly Omit<CharacterLook, "top">[] = [
  { skin: 0xf1c9a5, sarung: 0x2e4a7d, headwear: "peci-hitam" },
  { skin: 0xc68e5e, sarung: 0x7d2e2e, headwear: "none" },
  { skin: 0x8d5a3b, sarung: 0x3d6b35, headwear: "peci-putih" },
  { skin: 0xe0ac7e, sarung: 0x5a3d7d, headwear: "kerudung" },
  { skin: 0xa8714a, sarung: 0x7d6a2e, headwear: "topi" },
  { skin: 0x6b4229, sarung: 0x2e6b6b, headwear: "peci-hitam" },
  { skin: 0xf1c9a5, sarung: 0x6b2e5a, headwear: "kerudung" },
  { skin: 0xc68e5e, sarung: 0x3a3a3a, headwear: "topi" },
];

/** Tampilan contoh untuk pemain ke-index (0 sampai 7). */
export function sampleLookForPlayer(index: number): CharacterLook {
  const sample = SAMPLE_LOOKS[index % SAMPLE_LOOKS.length];
  if (sample === undefined) {
    throw new Error(`No sample look for player ${index}`);
  }
  return { ...sample, top: PLAYER_COLORS[index] ?? 0xffffff };
}

const GOSONG_COLOR = 0x2b2522;

/**
 * Mengubah karakter menjadi versi gosong: semua bagian menghitam dan muncul rambut kribo
 * hangus di kepala. Efek kartun, bukan luka (docs/design/game-design.md Bagian 4.5).
 *
 * Dipanggil dari: GameView saat pemain berubah dari hidup menjadi gosong.
 * Aman karena setiap karakter punya material sendiri (dibuat di buildCharacter), jadi
 * mengubah warnanya tidak memengaruhi karakter lain.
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
  afro.position.y = 0.86;
  afro.castShadow = true;
  model.add(afro);
}
