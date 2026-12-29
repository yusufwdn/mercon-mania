import type { GameEvent, GameState } from "@mercon-mania/game";
import { AmbientScheduler } from "./AmbientScheduler";
import { loadAudioPreferences, saveAudioPreferences, type AudioPreferences } from "./audioPreferences";
import { AudioEngine } from "./AudioEngine";
import { isFinalStretch, trackForRound, type MusicTrack } from "./musicTracks";
import { MusicPlayer } from "./MusicPlayer";
import { eventsToCues } from "./soundCues";
import { SoundBank } from "./SoundBank";
import { loadSoundFiles } from "./soundLibrary";
import { isTypingInField } from "../input/typing";

/**
 * Semua urusan suara di dalam game, dirangkai jadi satu supaya main.ts cukup memanggil
 * setRoundActive() dan handleEvents() setiap frame.
 *
 * - Membuka audio di tombol atau klik pertama (aturan autoplay browser), memuat file
 *   efek suara (soundLibrary.ts) dan lagu (MusicPlayer), lalu menyalakan suasana malam.
 * - Tombol M: efek suara nyala/mati. Tombol N: musik nyala/mati. Pilihan lagu dari layar
 *   Pengaturan lewat setPreferences(). Setiap perubahan disimpan (audioPreferences.ts) dan
 *   dikirim ke `onPreferencesChange` (HUD, tombol ikon, layar Pengaturan).
 * - handleEvents(): event game -> eventsToCues() -> SoundBank, lalu musik diatur dari
 *   keadaan ronde: diputar selama ronde berjalan, dipercepat di 30 detik terakhir, dan
 *   di-fade out saat ronde selesai supaya bedug akhir ronde terdengar.
 *
 * Dibuat sekali dari main.ts. Logic game tidak tahu apa-apa soal suara: kelas ini hanya
 * mendengarkan event yang juga dipakai GameView.
 */
export class AudioDirector {
  private preferences: AudioPreferences = loadAudioPreferences();
  private readonly engine = new AudioEngine(this.preferences.effectsOn, this.preferences.musicOn);
  private readonly bank = new SoundBank(this.engine);
  private readonly music = new MusicPlayer(this.engine);
  private readonly ambient = new AmbientScheduler((sound, pan) => this.bank.play(sound, { pan }));
  private filesRequested = false;

  /** true kalau layar sedang menampilkan ronde yang dimainkan, bukan arena bot di belakang menu. */
  private roundActive = false;
  /** Keadaan frame sebelumnya, untuk mengenali ronde baru. */
  private wasPlaying = false;
  private lastTick = 0;
  /** Jumlah ronde yang sudah mulai sejak halaman dibuka, untuk pilihan lagu "bergantian". */
  private roundsStarted = 0;
  /** Lagu ronde yang sedang berjalan. */
  private roundTrack: MusicTrack | null = null;

  /**
   * Input: window untuk listener keyboard dan mouse, dan callback yang dipanggil setiap
   * kali pengaturan suara berubah (langsung dipanggil sekali dengan keadaan awal).
   */
  constructor(
    target: Window,
    private readonly onPreferencesChange: (preferences: AudioPreferences) => void,
  ) {
    // Fase capture: unlock() jalan sebelum listener lain, termasuk KeyboardInput.
    target.addEventListener("keydown", (event) => this.handleKeyDown(event), { capture: true });
    target.addEventListener("pointerdown", () => this.unlock(), { capture: true });
    onPreferencesChange({ ...this.preferences });
  }

  /** Pengaturan suara yang sedang berlaku. Dipakai layar Pengaturan saat dibuka. */
  get currentPreferences(): AudioPreferences {
    return { ...this.preferences };
  }

  /**
   * Memberi tahu apakah layar sedang menampilkan ronde yang dimainkan (lokal atau online).
   * Dipanggil main.ts setiap frame, sebelum ronde online sempat mengembalikan frame lebih
   * awal. Begitu keluar dari ronde (ke menu atau lobby), musik langsung di-fade out.
   */
  setRoundActive(active: boolean): void {
    this.roundActive = active;
    if (!active) {
      this.wasPlaying = false;
      this.music.stop();
    }
  }

  /**
   * Memainkan suara untuk event satu frame lalu mengatur musik dari keadaan ronde.
   * Dipanggil main.ts dan OnlineRoundController setelah event frame itu diambil.
   */
  handleEvents(events: readonly GameEvent[], state: GameState): void {
    for (const cue of eventsToCues(events, state)) {
      const options = { pan: cue.pan, intensity: cue.intensity, sweep: cue.sweep };
      this.bank.play(cue.sound, options);
      if (cue.repeatAfterSeconds !== undefined) {
        window.setTimeout(() => this.bank.play(cue.sound, options), cue.repeatAfterSeconds * 1000);
      }
    }
    this.updateMusic(state);
  }

  /** Efek suara nyala/mati. Dipanggil dari tombol M dan tombol ikon speaker. */
  toggleEffects(): void {
    this.setPreferences({ ...this.preferences, effectsOn: !this.preferences.effectsOn });
  }

  /** Musik nyala/mati. Dipanggil dari tombol N dan tombol ikon musik. */
  toggleMusic(): void {
    this.setPreferences({ ...this.preferences, musicOn: !this.preferences.musicOn });
  }

  /**
   * Mengganti pengaturan suara: menerapkannya ke AudioEngine, menyimpannya, dan
   * memberitahu `onPreferencesChange`. Dipanggil layar Pengaturan dan kedua toggle di atas.
   * Lagu yang dipilih berlaku mulai ronde berikutnya.
   */
  setPreferences(next: AudioPreferences): void {
    this.preferences = { ...next };
    this.engine.setEffectsOn(next.effectsOn);
    this.engine.setMusicOn(next.musicOn);
    saveAudioPreferences(this.preferences);
    this.onPreferencesChange({ ...this.preferences });
  }

  /**
   * Memutar, mempercepat, atau menghentikan musik sesuai keadaan ronde.
   * Ronde baru dikenali dari peralihan "tidak sedang main" -> "main", atau tick yang
   * mundur (ronde berikutnya langsung mulai dari tick 0). Saat itu lagu ronde dipilih.
   * Musik yang dimatikan tetap mengikuti hitungan ronde, jadi giliran lagu tidak bergeser.
   */
  private updateMusic(state: GameState): void {
    const playing = this.roundActive && state.phase === "playing";
    if (playing && (!this.wasPlaying || state.tick < this.lastTick)) {
      this.roundTrack = trackForRound(this.preferences.music, this.roundsStarted);
      this.roundsStarted++;
    }
    this.wasPlaying = playing;
    this.lastTick = state.tick;

    if (playing && this.preferences.musicOn && this.roundTrack !== null) {
      // setFast dulu: lagu ronde baru harus mulai dengan kecepatan normal, bukan sisa
      // kecepatan 30 detik terakhir ronde sebelumnya.
      this.music.setFast(isFinalStretch(state));
      this.music.play(this.roundTrack);
    } else {
      this.music.stop();
    }
  }

  private handleKeyDown(event: KeyboardEvent): void {
    this.unlock();
    if (event.repeat || isTypingInField(event)) {
      return;
    }
    if (event.code === "KeyM") {
      this.toggleEffects();
    } else if (event.code === "KeyN") {
      this.toggleMusic();
    }
  }

  private unlock(): void {
    this.engine.unlock();
    if (!this.filesRequested) {
      // Sekali saja. Keduanya tidak pernah melempar Error, jadi hasilnya boleh tidak ditunggu:
      // suara yang filenya belum selesai dimuat berbunyi dengan sintesis dulu, dan lagu
      // menyusul begitu siap.
      this.filesRequested = true;
      void loadSoundFiles(this.bank);
      void this.music.load();
    }
    this.ambient.start();
  }
}
