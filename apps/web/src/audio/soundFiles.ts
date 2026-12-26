import { SYNTH_RECIPES, type SoundName } from "./sounds";

// Aturan mencocokkan file audio di apps/web/src/assets/sounds/ dengan nama suara di
// sounds.ts. Nama file = nama suara, misalnya explosion.mp3 menggantikan suara "explosion".
// Dipisah dari soundLibrary.ts supaya bisa dites tanpa browser, sama seperti
// render/textureFiles.ts untuk tekstur.

/** Semua nama suara yang dikenal, diambil dari daftar resep sintesis. */
export const SOUND_NAMES = Object.keys(SYNTH_RECIPES) as SoundName[];

/** Ekstensi yang dimuat. Harus sama dengan pola import.meta.glob di soundLibrary.ts. */
const EXTENSIONS = [".mp3", ".ogg", ".wav"];

/** Hasil pencocokan: file per nama suara, dan file yang namanya tidak dikenal. */
export interface SoundFileMatch {
  found: Map<SoundName, string>;
  unknown: string[];
}

/**
 * Mencocokkan path file (kunci dari import.meta.glob, misalnya
 * "../assets/sounds/explosion.mp3") dengan SOUND_NAMES.
 *
 * Dipanggil soundLibrary.ts saat audio dibuka. File yang namanya tidak dikenal masuk
 * `unknown`, supaya salah ketik (misalnya "Explosion.mp3") langsung terlihat di console.
 * Kalau satu nama punya beberapa file (explosion.mp3 dan explosion.wav), yang dipakai
 * yang terakhir di daftar; urutan dari Vite mengikuti abjad.
 */
export function matchSoundFiles(paths: readonly string[]): SoundFileMatch {
  const found = new Map<SoundName, string>();
  const unknown: string[] = [];
  for (const path of paths) {
    const name = soundNameOf(path);
    if (name === null) {
      unknown.push(path);
      continue;
    }
    found.set(name, path);
  }
  return { found, unknown };
}

/** Nama suara dari path file, atau null kalau ekstensi atau namanya tidak dikenal. */
function soundNameOf(path: string): SoundName | null {
  const fileName = path.slice(path.lastIndexOf("/") + 1);
  const extension = EXTENSIONS.find((candidate) => fileName.endsWith(candidate));
  if (extension === undefined) {
    return null;
  }
  const baseName = fileName.slice(0, -extension.length);
  return SOUND_NAMES.find((name) => name === baseName) ?? null;
}
