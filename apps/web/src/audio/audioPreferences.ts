import { MUSIC_CHOICES, type MusicChoice } from "./musicTracks";

/**
 * Pengaturan suara milik pemain, bukan milik ronde: tidak ikut dikirim host di lobby online,
 * jadi setiap pemain bebas mematikan musik atau memilih lagunya sendiri.
 *
 * - effectsOn: efek suara (ledakan, peringatan bahaya arena, suasana malam). Tombol M.
 * - musicOn: musik latar selama ronde. Tombol N.
 * - music: lagu yang diputar, atau "bergantian" setiap ronde.
 */
export interface AudioPreferences {
  effectsOn: boolean;
  musicOn: boolean;
  music: MusicChoice;
}

export const DEFAULT_AUDIO_PREFERENCES: Readonly<AudioPreferences> = {
  effectsOn: true,
  musicOn: true,
  music: "bergantian",
};

/** Kunci localStorage pengaturan suara (JSON). */
const STORAGE_KEY = "mercon-mania:audio";

/** Kunci lama sebelum ada musik: "1" berarti semua suara dimatikan dengan tombol M. */
const LEGACY_MUTED_KEY = "mercon-mania:muted";

/**
 * Membaca pengaturan suara dari isi localStorage. Fungsi murni supaya bisa dites tanpa browser.
 *
 * Input: isi kunci baru (`raw`) dan kunci lama (`legacyMuted`), masing-masing null kalau
 * tidak ada. Isian yang rusak atau tidak dikenal diganti nilai bawaan satu per satu, jadi
 * satu isian salah tidak menghapus pilihan lain. Kalau kunci baru belum ada, pemain yang
 * dulu menekan M tetap mendapati efek suara mati.
 */
export function parseAudioPreferences(raw: string | null, legacyMuted: string | null): AudioPreferences {
  const defaults: AudioPreferences = {
    ...DEFAULT_AUDIO_PREFERENCES,
    effectsOn: legacyMuted !== "1",
  };
  if (raw === null) {
    return defaults;
  }
  let stored: unknown;
  try {
    stored = JSON.parse(raw);
  } catch {
    return defaults;
  }
  if (typeof stored !== "object" || stored === null) {
    return defaults;
  }
  const record = stored as Record<string, unknown>;
  return {
    effectsOn: typeof record.effectsOn === "boolean" ? record.effectsOn : defaults.effectsOn,
    musicOn: typeof record.musicOn === "boolean" ? record.musicOn : defaults.musicOn,
    music: isMusicChoice(record.music) ? record.music : defaults.music,
  };
}

/** Memuat pengaturan suara. localStorage bisa diblokir browser, jadi gagal berarti nilai bawaan. */
export function loadAudioPreferences(): AudioPreferences {
  try {
    return parseAudioPreferences(
      window.localStorage.getItem(STORAGE_KEY),
      window.localStorage.getItem(LEGACY_MUTED_KEY),
    );
  } catch {
    return { ...DEFAULT_AUDIO_PREFERENCES };
  }
}

/** Menyimpan pengaturan suara. Gagal simpan hanya dicatat: pilihannya tetap berlaku sampai halaman ditutup. */
export function saveAudioPreferences(preferences: AudioPreferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch (error: unknown) {
    console.warn("Audio preferences could not be saved", error);
  }
}

function isMusicChoice(value: unknown): value is MusicChoice {
  return typeof value === "string" && (MUSIC_CHOICES as readonly string[]).includes(value);
}
