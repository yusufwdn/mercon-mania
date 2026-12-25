import { defaultLook, parseLook, type CharacterLook } from "./look";

// Menyimpan pilihan baju pemain keyboard di localStorage, satu kunci per pemain, supaya
// tidak perlu memilih ulang setiap membuka game.

/** Kunci localStorage untuk pemain ke-index. Contoh: index 0 -> "mercon-mania:look:p1". */
function storageKey(index: number): string {
  return `mercon-mania:look:p${index + 1}`;
}

/**
 * Baju tersimpan untuk pemain keyboard ke-index, atau baju bawaan kalau belum pernah
 * disimpan, datanya rusak, atau localStorage diblokir browser.
 * Dipanggil dari main.ts saat ronde dibuat dan dari layar kustomisasi saat dibuka.
 */
export function loadLook(index: number): CharacterLook {
  try {
    const raw = window.localStorage.getItem(storageKey(index));
    if (raw === null) {
      return defaultLook(index);
    }
    const look = parseLook(JSON.parse(raw));
    if (look === null) {
      console.warn(`Saved look for P${index + 1} is invalid, using the default look`);
      return defaultLook(index);
    }
    return look;
  } catch (error: unknown) {
    console.warn(`Saved look for P${index + 1} could not be read`, error);
    return defaultLook(index);
  }
}

/** Menyimpan baju pemain keyboard ke-index. Gagal simpan hanya dicatat di console. */
export function saveLook(index: number, look: CharacterLook): void {
  try {
    window.localStorage.setItem(storageKey(index), JSON.stringify(look));
  } catch (error: unknown) {
    console.warn(`Look for P${index + 1} could not be saved`, error);
  }
}
