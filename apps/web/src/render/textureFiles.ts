// Daftar tekstur dari Google Flow yang dikenal game, dan aturan mencocokkan nama file di
// apps/web/src/assets/textures/ dengan daftar itu. Dipisah dari textureLibrary.ts supaya
// bisa dites tanpa browser. Nama mengikuti docs/design/assets.md Bagian 8.

export const TEXTURE_NAMES = [
  "tex_gang_floor_1",
  "tex_gang_floor_2",
  "tex_house_wall_1",
  "tex_house_wall_top_1",
  "tex_pillar_1",
  "tex_crate_side_1",
  "tex_crate_side_2",
  "tex_crate_top_1",
  "tex_fabric_sarung",
  "tex_fabric_batik",
  "tex_roof_1",
] as const;

export type TextureName = (typeof TEXTURE_NAMES)[number];

/** Ekstensi yang dimuat. Harus sama dengan pola import.meta.glob di textureLibrary.ts. */
const EXTENSIONS = [".png", ".webp", ".jpg"];

/** Hasil pencocokan: file per nama tekstur, dan file yang namanya tidak dikenal. */
export interface TextureFileMatch {
  found: Map<TextureName, string>;
  unknown: string[];
}

/**
 * Mencocokkan path file (kunci dari import.meta.glob, misalnya
 * "../assets/textures/tex_crate_side_1.webp") dengan TEXTURE_NAMES.
 *
 * Dipanggil textureLibrary.ts saat game dimuat. File yang namanya tidak ada di daftar
 * masuk `unknown`, supaya salah ketik (misalnya "tex_crate_sides_1.webp") langsung
 * terlihat di console, bukan diam-diam tidak dipakai.
 */
export function matchTextureFiles(paths: readonly string[]): TextureFileMatch {
  const found = new Map<TextureName, string>();
  const unknown: string[] = [];
  for (const path of paths) {
    const name = textureNameOf(path);
    if (name === null) {
      unknown.push(path);
      continue;
    }
    found.set(name, path);
  }
  return { found, unknown };
}

/** Nama tekstur dari path file, atau null kalau ekstensi atau namanya tidak dikenal. */
function textureNameOf(path: string): TextureName | null {
  const fileName = path.slice(path.lastIndexOf("/") + 1);
  const extension = EXTENSIONS.find((candidate) => fileName.endsWith(candidate));
  if (extension === undefined) {
    return null;
  }
  const baseName = fileName.slice(0, -extension.length);
  return TEXTURE_NAMES.find((name) => name === baseName) ?? null;
}
