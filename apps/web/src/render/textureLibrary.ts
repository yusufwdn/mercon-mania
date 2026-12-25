import { RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from "three";
import { matchTextureFiles, TEXTURE_NAMES, type TextureName } from "./textureFiles";

// Tekstur gambar dari Google Flow, dimuat sekali saat game dibuka dan dipakai bersama
// oleh semua ronde. Kalau file sebuah tekstur belum ada, getLibraryTexture() mengembalikan
// null dan pemanggil memakai tekstur canvas cadangan (textures.ts). Dengan begitu aset bisa
// masuk satu per satu tanpa ada yang rusak.

/**
 * Semua gambar di folder tekstur. Vite mengganti baris ini saat build dengan daftar URL
 * file yang ada, lengkap dengan hash di namanya, jadi browser tidak memakai versi lama dari
 * cache setelah file diganti. File yang belum ada tidak membuat build gagal.
 */
const FILE_URLS = import.meta.glob<string>("../assets/textures/*.{png,webp,jpg}", {
  eager: true,
  query: "?url",
  import: "default",
});

/**
 * Berapa kali tekstur diulang di permukaannya. Bawaan 1 x 1 (satu gambar per sisi kotak).
 * Kain melingkari silinder, jadi diulang beberapa kali supaya motifnya tidak melebar.
 */
const TEXTURE_REPEAT: Partial<Record<TextureName, [number, number]>> = {
  tex_fabric_sarung: [3, 1],
  tex_fabric_batik: [2, 1],
};

const loaded = new Map<TextureName, Texture>();

/**
 * Memuat semua tekstur yang filenya ada. Dipanggil sekali dari main.ts sebelum ronde
 * pertama dibangun. Tidak pernah melempar Error: file yang gagal dimuat hanya dicatat di
 * console, lalu game memakai tekstur canvas untuk permukaan itu.
 */
export async function loadTextureLibrary(): Promise<void> {
  const { found, unknown } = matchTextureFiles(Object.keys(FILE_URLS));
  for (const path of unknown) {
    console.warn(`Texture file ${path} is not used: its name is not in TEXTURE_NAMES (render/textureFiles.ts)`);
  }

  const loader = new TextureLoader();
  await Promise.all(
    [...found].map(async ([name, path]) => {
      const url = FILE_URLS[path];
      if (url === undefined) {
        return;
      }
      try {
        const texture = await loader.loadAsync(url);
        loaded.set(name, prepareTexture(name, texture));
      } catch (error: unknown) {
        console.warn(`Texture ${name} could not be loaded, using the canvas fallback`, error);
      }
    }),
  );

  if (import.meta.env.DEV) {
    const missing = TEXTURE_NAMES.filter((name) => !loaded.has(name));
    console.info(`Textures from files: ${loaded.size}, canvas fallback: ${missing.length} (${missing.join(", ")})`);
  }
}

/** Tekstur untuk `name`, atau null kalau filenya belum ada (pakai cadangan canvas). */
export function getLibraryTexture(name: TextureName): Texture | null {
  return loaded.get(name) ?? null;
}

/**
 * true untuk tekstur dari pustaka ini. Tekstur ini dipakai bersama semua ronde, jadi
 * disposeObjectTree tidak boleh melepasnya saat ronde diganti.
 */
export function isSharedTexture(texture: Texture): boolean {
  return texture.userData["shared"] === true;
}

/** Menyiapkan tekstur hasil muat: warna sRGB, boleh diulang, dan ditandai milik bersama. */
function prepareTexture(name: TextureName, texture: Texture): Texture {
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  const [repeatX, repeatY] = TEXTURE_REPEAT[name] ?? [1, 1];
  texture.repeat.set(repeatX, repeatY);
  texture.userData["shared"] = true;
  return texture;
}
