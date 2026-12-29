import { TICKS_PER_SECOND, type GameState } from "@mercon-mania/game";

/**
 * Lagu latar yang ada. Nama lagu = nama file di apps/web/src/assets/music/, misalnya
 * pawaiTakbiran.mp3. Urutan daftar ini juga urutan giliran untuk pilihan "bergantian".
 */
export const MUSIC_TRACKS = ["pawaiTakbiran", "koploJenaka"] as const;
export type MusicTrack = (typeof MUSIC_TRACKS)[number];

/** Pilihan lagu di layar Pengaturan: satu lagu tetap, atau bergantian setiap ronde. */
export const MUSIC_CHOICES = ["bergantian", ...MUSIC_TRACKS] as const;
export type MusicChoice = (typeof MUSIC_CHOICES)[number];

export const MUSIC_CHOICE_LABELS: Readonly<Record<MusicChoice, string>> = {
  bergantian: "Bergantian",
  pawaiTakbiran: "Pawai Takbiran",
  koploJenaka: "Koplo Jenaka",
};

/** Sisa waktu ronde (detik) saat musik mulai diputar lebih cepat. */
export const FINAL_STRETCH_SECONDS = 30;

/**
 * Lagu untuk ronde ke-`roundIndex` (0 = ronde pertama sejak halaman dibuka).
 * Dipanggil AudioDirector setiap kali ronde baru mulai.
 * Contoh "bergantian": ronde 0 -> pawaiTakbiran, 1 -> koploJenaka, 2 -> pawaiTakbiran.
 */
export function trackForRound(choice: MusicChoice, roundIndex: number): MusicTrack {
  if (choice !== "bergantian") {
    return choice;
  }
  const index = ((roundIndex % MUSIC_TRACKS.length) + MUSIC_TRACKS.length) % MUSIC_TRACKS.length;
  return MUSIC_TRACKS[index] ?? MUSIC_TRACKS[0];
}

/**
 * true kalau ronde masih berjalan dan sisa waktunya FINAL_STRETCH_SECONDS atau kurang.
 * Dipakai AudioDirector untuk mempercepat musik supaya akhir ronde terasa tegang.
 * Contoh ronde 120 detik: false sampai detik ke-90, true dari detik ke-90 sampai habis.
 */
export function isFinalStretch(state: GameState): boolean {
  if (state.phase !== "playing" || state.timeLimitTicks <= 0) {
    return false;
  }
  return state.timeLimitTicks - state.tick <= FINAL_STRETCH_SECONDS * TICKS_PER_SECOND;
}
