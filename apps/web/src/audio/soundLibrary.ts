import type { SoundBank } from "./SoundBank";
import { matchSoundFiles } from "./soundFiles";
import { SOUND_LABELS } from "./sounds";

// File efek suara yang menggantikan suara sintesis. Taruh file bernama sesuai nama suara
// (daftarnya di docs/design/assets.md Bagian Efek suara) di apps/web/src/assets/sounds/,
// misalnya explosion.mp3, lalu muat ulang halaman. Suara yang belum punya file tetap
// memakai sintesis (ADR-0008), jadi file bisa masuk satu per satu.

/**
 * Semua file audio di folder suara. Vite mengganti baris ini saat build dengan daftar URL
 * file yang ada, lengkap dengan hash di namanya. Folder kosong tidak membuat build gagal.
 */
const FILE_URLS = import.meta.glob<string>("../assets/sounds/*.{mp3,ogg,wav}", {
  eager: true,
  query: "?url",
  import: "default",
});

/**
 * Memuat semua file suara yang ada ke `bank`. Dipanggil sekali setelah audio dibuka
 * (AudioDirector dan sound lab), karena decode butuh AudioContext yang baru ada setelah
 * klik atau tombol pertama.
 *
 * Tidak pernah melempar Error: file yang gagal diunduh atau di-decode hanya dicatat di
 * console, dan suara itu tetap memakai sintesis.
 * Output: jumlah suara yang sekarang memakai file.
 */
export async function loadSoundFiles(bank: SoundBank): Promise<number> {
  const { found, unknown } = matchSoundFiles(Object.keys(FILE_URLS));
  for (const path of unknown) {
    console.warn(`Sound file ${path} is not used: its name is not a sound in audio/sounds.ts`);
  }
  let loaded = 0;
  await Promise.all(
    [...found].map(async ([name, path]) => {
      const url = FILE_URLS[path];
      if (url === undefined) {
        return;
      }
      try {
        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        await bank.useFile(name, await response.arrayBuffer());
        loaded++;
      } catch (error: unknown) {
        console.warn(`Sound file for "${SOUND_LABELS[name]}" could not be loaded, using the synth`, error);
      }
    }),
  );
  if (import.meta.env.DEV && found.size > 0) {
    console.info(`Sounds from files: ${loaded} of ${found.size}`);
  }
  return loaded;
}
