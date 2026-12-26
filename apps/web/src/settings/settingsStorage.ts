import { DEFAULT_SETTINGS, parseSettings, type RoundSettings } from "./roundSettings";

// Menyimpan pengaturan ronde di localStorage supaya tidak perlu diatur ulang setiap
// membuka game. Polanya sama dengan character/lookStorage.ts.

const STORAGE_KEY = "mercon-mania:settings";

/**
 * Pengaturan tersimpan, atau bawaan kalau belum pernah disimpan, rusak, atau localStorage
 * diblokir browser. Isian yang rusak saja yang diganti bawaan (parseSettings).
 * Dipanggil sekali dari main.ts saat halaman dibuka.
 */
export function loadSettings(): RoundSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return { ...DEFAULT_SETTINGS };
    }
    return parseSettings(JSON.parse(raw));
  } catch (error: unknown) {
    console.warn("Saved round settings could not be read, using the defaults", error);
    return { ...DEFAULT_SETTINGS };
  }
}

/** Menyimpan pengaturan. Gagal simpan hanya dicatat di console. Dipanggil layar Atur ronde. */
export function saveSettings(settings: RoundSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (error: unknown) {
    console.warn("Round settings could not be saved", error);
  }
}
