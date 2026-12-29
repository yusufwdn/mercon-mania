/**
 * Cara suara diberi arah:
 * - "mono": semua suara terdengar dari tengah.
 * - "stereo": digeser kiri-kanan dengan StereoPannerNode. Ini yang dipakai game.
 * - "hrtf": PannerNode model HRTF, meniru cara telinga menangkap arah (paling terasa
 *   dengan headphone). Three.js PositionalAudio memakai node yang sama di baliknya.
 */
export type SpatialMode = "mono" | "stereo" | "hrtf";

/**
 * Semua yang dibutuhkan resep suara untuk berbunyi: context untuk membuat node, node
 * tujuan (sudah diberi arah), dan buffer noise yang dipakai bersama.
 */
export interface SoundTarget {
  context: AudioContext;
  output: AudioNode;
  noise: AudioBuffer;
}

/** Tujuan untuk musik latar: context untuk membuat node, dan node volume musik. */
export interface MusicTarget {
  context: AudioContext;
  output: AudioNode;
}

/**
 * Arah suara yang bergeser selama berbunyi, misalnya rombongan motor yang lewat dari kiri
 * ke kanan: dari pan awal ke `to` dalam `seconds` detik.
 */
export interface PanSweep {
  to: number;
  seconds: number;
}

/** Volume utama. Di bawah 1 supaya ada ruang sebelum compressor bekerja. */
const MASTER_VOLUME = 0.8;

/**
 * Volume musik dibanding efek suara. Musik hanya latar: ledakan dan peringatan bahaya
 * harus tetap terdengar paling jelas.
 */
const MUSIC_VOLUME = 0.35;

/** Konstanta waktu saat volume dinyalakan atau dimatikan (sekitar 30 ms), supaya tidak terdengar "klik". */
const SWITCH_TIME_CONSTANT = 0.01;

/** Panjang buffer noise putih yang dipakai ulang semua suara berbasis noise. */
const NOISE_BUFFER_SECONDS = 2;

/** Jarak sumber suara dari pendengar di mode HRTF, dalam satuan Web Audio. */
const HRTF_SPREAD = 3;

/**
 * Pemilik satu AudioContext untuk seluruh aplikasi, beserta volume dan saklar efek suara
 * dan musik.
 *
 * Dibuat sekali (dari main.ts atau soundLab.ts). Browser hanya mengizinkan suara setelah
 * ada interaksi pengguna, jadi AudioContext baru dibuat di unlock(), yang dipanggil dari
 * listener tombol atau klik pertama. Sebelum itu openVoice() mengembalikan null dan
 * suara dilewati diam-diam: tidak ada error, game tetap jalan.
 *
 * Rantai node:
 *   efek suara -> panner -> effectsGain -+
 *                                        +-> masterGain -> compressor -> speaker
 *   musik --------------->  musicGain ---+
 * Compressor menahan puncak saat banyak suara keras bertumpuk (ledakan berantai), supaya
 * tidak pecah. Efek dan musik punya gain sendiri supaya bisa dimatikan terpisah.
 *
 * Kelas ini tidak menyimpan pilihan nyala/mati: itu urusan AudioDirector lewat
 * audioPreferences.ts. Sound lab memakai kelas ini tanpa menyimpan apa-apa.
 */
export class AudioEngine {
  /** Dipakai openVoice(). Bisa diubah kapan saja, berlaku untuk suara berikutnya. */
  spatialMode: SpatialMode = "stereo";

  private context: AudioContext | null = null;
  private effectsGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private effects: boolean;
  private music: boolean;

  /** Input: keadaan awal efek suara dan musik (dari pengaturan suara pemain). */
  constructor(effectsOn = true, musicOn = true) {
    this.effects = effectsOn;
    this.music = musicOn;
  }

  /** true kalau audio sudah dibuka dan siap berbunyi. */
  get isRunning(): boolean {
    return this.context !== null && this.context.state === "running";
  }

  get effectsOn(): boolean {
    return this.effects;
  }

  get musicOn(): boolean {
    return this.music;
  }

  /** AudioContext, atau null kalau audio belum dibuka. Dipakai MusicPlayer untuk menjadwalkan fade. */
  get audioContext(): AudioContext | null {
    return this.context;
  }

  /**
   * Membuat AudioContext (sekali) dan membangunkannya kalau sedang ditahan browser.
   * Wajib dipanggil dari dalam listener interaksi pengguna (keydown, click). Aman
   * dipanggil berkali-kali.
   */
  unlock(): void {
    if (this.context === null) {
      this.buildGraph();
    }
    if (this.context !== null && this.context.state === "suspended") {
      this.context.resume().catch((error: unknown) => {
        console.warn("Audio could not be resumed", error);
      });
    }
  }

  /** Menyalakan atau mematikan efek suara. Dipanggil AudioDirector (tombol M) dan sound lab. */
  setEffectsOn(on: boolean): void {
    this.effects = on;
    this.rampGain(this.effectsGain, on ? 1 : 0);
  }

  /** Menyalakan atau mematikan musik. Dipanggil AudioDirector (tombol N). */
  setMusicOn(on: boolean): void {
    this.music = on;
    this.rampGain(this.musicGain, on ? MUSIC_VOLUME : 0);
  }

  /**
   * Menyiapkan tujuan untuk satu suara dengan arah `pan` (-1 kiri, 0 tengah, 1 kanan),
   * dan kalau `sweep` diisi, arah itu bergeser ke `sweep.to` selama `sweep.seconds`.
   * Dipanggil SoundBank setiap kali satu suara dimainkan.
   * Mengembalikan null kalau audio belum dibuka atau efek suara dimatikan, artinya suara dilewati.
   */
  openVoice(pan: number, sweep?: PanSweep): SoundTarget | null {
    const context = this.context;
    const effectsGain = this.effectsGain;
    const noise = this.noise;
    if (context === null || effectsGain === null || noise === null || !this.effects) {
      return null;
    }
    // Sengaja tidak menunggu state "running": AudioContext yang baru dibuat di dalam klik
    // bisa masih "suspended" beberapa milidetik. Suara yang dijadwalkan saat itu tetap
    // berbunyi begitu context jalan, jadi klik pertama tidak hilang.
    if (context.state === "closed") {
      return null;
    }
    const output = this.createPanner(context, clampPan(pan), sweep);
    output.connect(effectsGain);
    return { context, output, noise };
  }

  /**
   * Tujuan untuk musik latar, atau null kalau audio belum dibuka. Dipanggil MusicPlayer.
   * Tetap mengembalikan tujuan walau musik dimatikan: musicGain yang membuatnya senyap.
   */
  openMusic(): MusicTarget | null {
    if (this.context === null || this.musicGain === null || this.context.state === "closed") {
      return null;
    }
    return { context: this.context, output: this.musicGain };
  }

  /**
   * Mengubah isi file audio (mp3, wav, ogg) menjadi AudioBuffer yang bisa dimainkan.
   * Dipakai SoundBank saat suara sintesis diganti file. Melempar Error kalau audio belum
   * dibuka atau file tidak bisa dibaca browser.
   */
  async decode(data: ArrayBuffer): Promise<AudioBuffer> {
    if (this.context === null) {
      throw new Error("AudioEngine.unlock() must run before decoding audio files");
    }
    return this.context.decodeAudioData(data);
  }

  private buildGraph(): void {
    const context = new AudioContext();
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -12;
    compressor.ratio.value = 6;
    compressor.connect(context.destination);

    const masterGain = context.createGain();
    masterGain.gain.value = MASTER_VOLUME;
    masterGain.connect(compressor);

    const effectsGain = context.createGain();
    effectsGain.gain.value = this.effects ? 1 : 0;
    effectsGain.connect(masterGain);

    const musicGain = context.createGain();
    musicGain.gain.value = this.music ? MUSIC_VOLUME : 0;
    musicGain.connect(masterGain);

    this.context = context;
    this.effectsGain = effectsGain;
    this.musicGain = musicGain;
    this.noise = createNoiseBuffer(context, NOISE_BUFFER_SECONDS);
  }

  /** Mengubah volume `gain` ke `value` dalam sekitar 30 ms. Tidak melakukan apa-apa sebelum audio dibuka. */
  private rampGain(gain: GainNode | null, value: number): void {
    if (this.context !== null && gain !== null) {
      gain.gain.setTargetAtTime(value, this.context.currentTime, SWITCH_TIME_CONSTANT);
    }
  }

  /**
   * Node pemberi arah sesuai spatialMode. Satu node per suara, dibuang browser setelah selesai.
   * `sweep` menggeser arahnya secara linear; di mode mono tidak berpengaruh.
   */
  private createPanner(context: AudioContext, pan: number, sweep?: PanSweep): AudioNode {
    const now = context.currentTime;
    if (this.spatialMode === "stereo") {
      const panner = context.createStereoPanner();
      panner.pan.setValueAtTime(pan, now);
      if (sweep !== undefined) {
        panner.pan.linearRampToValueAtTime(clampPan(sweep.to), now + sweep.seconds);
      }
      return panner;
    }
    if (this.spatialMode === "hrtf") {
      const panner = context.createPanner();
      panner.panningModel = "HRTF";
      // Pendengar ada di titik (0, 0, 0) menghadap -z. Sumber ditaruh di depannya,
      // digeser ke kiri atau kanan sejauh pan.
      panner.positionX.setValueAtTime(pan * HRTF_SPREAD, now);
      if (sweep !== undefined) {
        panner.positionX.linearRampToValueAtTime(clampPan(sweep.to) * HRTF_SPREAD, now + sweep.seconds);
      }
      panner.positionY.value = 0;
      panner.positionZ.value = -1;
      return panner;
    }
    return context.createGain();
  }
}

/**
 * Buffer noise putih (angka acak -1 sampai 1). Bahan dasar ledakan, desis, dan pecahan
 * kayu. Math.random boleh di sini: suara hanya tampilan, tidak memengaruhi state game.
 */
function createNoiseBuffer(context: AudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    samples[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function clampPan(pan: number): number {
  return Math.max(-1, Math.min(1, pan));
}
