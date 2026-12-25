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

/** Kunci localStorage untuk pilihan mute, supaya tidak perlu diulang setiap buka game. */
const MUTED_STORAGE_KEY = "mercon-mania:muted";

/** Volume utama. Di bawah 1 supaya ada ruang sebelum compressor bekerja. */
const MASTER_VOLUME = 0.8;

/** Panjang buffer noise putih yang dipakai ulang semua suara berbasis noise. */
const NOISE_BUFFER_SECONDS = 2;

/** Jarak sumber suara dari pendengar di mode HRTF, dalam satuan Web Audio. */
const HRTF_SPREAD = 3;

/**
 * Pemilik satu AudioContext untuk seluruh aplikasi, beserta volume utama dan mute.
 *
 * Dibuat sekali (dari main.ts atau soundLab.ts). Browser hanya mengizinkan suara setelah
 * ada interaksi pengguna, jadi AudioContext baru dibuat di unlock(), yang dipanggil dari
 * listener tombol atau klik pertama. Sebelum itu openVoice() mengembalikan null dan
 * suara dilewati diam-diam: tidak ada error, game tetap jalan.
 *
 * Rantai node: suara -> panner -> masterGain -> compressor -> speaker.
 * Compressor menahan puncak saat banyak suara keras bertumpuk (ledakan berantai), supaya
 * tidak pecah.
 */
export class AudioEngine {
  /** Dipakai openVoice(). Bisa diubah kapan saja, berlaku untuk suara berikutnya. */
  spatialMode: SpatialMode = "stereo";

  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private muted: boolean;

  constructor() {
    this.muted = readMutedPreference();
  }

  /** true kalau audio sudah dibuka dan siap berbunyi. */
  get isRunning(): boolean {
    return this.context !== null && this.context.state === "running";
  }

  get isMuted(): boolean {
    return this.muted;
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

  /**
   * Membalik mute, menyimpannya ke localStorage, dan mengembalikan keadaan baru.
   * Dipanggil dari tombol M.
   */
  toggleMute(): boolean {
    this.muted = !this.muted;
    writeMutedPreference(this.muted);
    if (this.context !== null && this.masterGain !== null) {
      // Diturunkan dalam 30 ms, bukan langsung 0, supaya tidak terdengar "klik".
      this.masterGain.gain.setTargetAtTime(this.currentVolume(), this.context.currentTime, 0.01);
    }
    return this.muted;
  }

  /**
   * Menyiapkan tujuan untuk satu suara dengan arah `pan` (-1 kiri, 0 tengah, 1 kanan).
   * Dipanggil SoundBank setiap kali satu suara dimainkan.
   * Mengembalikan null kalau audio belum dibuka atau sedang mute, artinya suara dilewati.
   */
  openVoice(pan: number): SoundTarget | null {
    const context = this.context;
    const masterGain = this.masterGain;
    const noise = this.noise;
    if (context === null || masterGain === null || noise === null || this.muted) {
      return null;
    }
    // Sengaja tidak menunggu state "running": AudioContext yang baru dibuat di dalam klik
    // bisa masih "suspended" beberapa milidetik. Suara yang dijadwalkan saat itu tetap
    // berbunyi begitu context jalan, jadi klik pertama tidak hilang.
    if (context.state === "closed") {
      return null;
    }
    const output = this.createPanner(context, clampPan(pan));
    output.connect(masterGain);
    return { context, output, noise };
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
    masterGain.gain.value = this.muted ? 0 : MASTER_VOLUME;
    masterGain.connect(compressor);

    this.context = context;
    this.masterGain = masterGain;
    this.noise = createNoiseBuffer(context, NOISE_BUFFER_SECONDS);
  }

  private currentVolume(): number {
    return this.muted ? 0 : MASTER_VOLUME;
  }

  /** Node pemberi arah sesuai spatialMode. Satu node per suara, dibuang browser setelah selesai. */
  private createPanner(context: AudioContext, pan: number): AudioNode {
    if (this.spatialMode === "stereo") {
      const panner = context.createStereoPanner();
      panner.pan.value = pan;
      return panner;
    }
    if (this.spatialMode === "hrtf") {
      const panner = context.createPanner();
      panner.panningModel = "HRTF";
      // Pendengar ada di titik (0, 0, 0) menghadap -z. Sumber ditaruh di depannya,
      // digeser ke kiri atau kanan sejauh pan.
      panner.positionX.value = pan * HRTF_SPREAD;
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

/** Membaca pilihan mute. localStorage bisa diblokir browser, jadi gagal dianggap tidak mute. */
function readMutedPreference(): boolean {
  try {
    return window.localStorage.getItem(MUTED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeMutedPreference(muted: boolean): void {
  try {
    window.localStorage.setItem(MUTED_STORAGE_KEY, muted ? "1" : "0");
  } catch (error: unknown) {
    console.warn("Mute preference could not be saved", error);
  }
}
