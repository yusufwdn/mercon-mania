import type { SoundTarget } from "./AudioEngine";
import { playNoise, playTone } from "./synth";

/** Suara yang dipicu kejadian di game. */
export type EffectSoundName =
  | "bombPlaced"
  | "cabePlaced"
  | "bombKicked"
  | "throwIncoming"
  | "explosion"
  | "crateBreak"
  | "playerBurned"
  | "pocongRose"
  | "powerUpCollected"
  | "roundEnded"
  | "bombFizzled"
  | "motorHorn"
  | "motorcadePass"
  | "lightsFlicker"
  | "powerDown"
  | "powerOn"
  | "waterRising"
  | "envelopeCollected"
  | "envelopesSpilled"
  | "playerRespawned";

/** Suara latar suasana malam takbiran, dimainkan AmbientScheduler. */
export type AmbientSoundName = "cricket" | "crowdMurmur" | "crowdChatter" | "distantBedug" | "distantFirecrackers";

export type SoundName = EffectSoundName | AmbientSoundName;

/**
 * Resep satu suara sintesis. `intensity` 1 untuk satu kejadian; lebih besar kalau
 * beberapa kejadian sejenis digabung jadi satu bunyi (misalnya 4 ledakan berantai di
 * tick yang sama -> satu ledakan intensity 4 yang lebih panjang dan tebal).
 */
export type SoundRecipe = (target: SoundTarget, intensity: number) => void;

/**
 * Mengalikan `value` dengan faktor acak di sekitar 1, selisih paling banyak `amount`
 * (0.1 = plus minus 10 persen). Supaya suara yang sering muncul tidak terdengar seperti
 * rekaman yang diputar ulang.
 */
function vary(value: number, amount: number): number {
  return value * (1 + (Math.random() * 2 - 1) * amount);
}

/** Mercon ditaruh: "tuk" di tanah, lalu sumbu mulai mendesis. */
function bombPlaced(target: SoundTarget): void {
  playTone(target, { wave: "sine", startHz: vary(190, 0.05), endHz: 90, durationSec: 0.08, volume: 0.5 });
  playNoise(target, {
    filter: "highpass",
    startHz: 3500,
    endHz: 6500,
    durationSec: 0.7,
    volume: 0.1,
    attackSec: 0.05,
    delaySec: 0.04,
  });
}

/**
 * DOR: tiga lapis yang dibunyikan bersamaan.
 * 1. Letusan: noise tinggi yang sangat pendek, memberi kesan "tajam".
 * 2. Badan ledakan: noise yang filternya turun dari terang ke gelap, terdengar menggelegar.
 * 3. Dentum: nada sangat rendah yang turun, terasa di dada (dan subwoofer).
 */
function explosion(target: SoundTarget, intensity: number): void {
  const extra = Math.min(intensity - 1, 4);
  const length = 0.55 + extra * 0.12;
  const pitch = vary(1, 0.1);
  const loudness = 1 + extra * 0.08;
  playNoise(target, { filter: "highpass", startHz: 1800, endHz: 1200, durationSec: 0.06, volume: 0.35 * loudness });
  playNoise(target, {
    filter: "lowpass",
    startHz: 3500 * pitch,
    endHz: 160,
    durationSec: length,
    volume: 0.45 * loudness,
    attackSec: 0.003,
  });
  playTone(target, {
    wave: "sine",
    startHz: 130 * pitch,
    endHz: 38,
    durationSec: length * 0.7,
    volume: 0.45 * loudness,
    attackSec: 0.003,
  });
}

/** Kardus atau peti kayu pecah: beberapa "krak" pendek beruntun, ditambah ketukan kayu. */
function crateBreak(target: SoundTarget): void {
  const cracks = [0, 0.03, 0.075];
  cracks.forEach((delaySec) => {
    playNoise(target, {
      filter: "bandpass",
      startHz: vary(1400, 0.25),
      endHz: 700,
      durationSec: 0.06,
      volume: 0.8,
      q: 3,
      delaySec,
    });
  });
  playTone(target, { wave: "square", startHz: vary(240, 0.1), endHz: 110, durationSec: 0.07, volume: 0.15 });
}

/** Cabe rawit ditaruh pocong: "tik" kecil yang lebih tinggi dari mercon, desis pendek dan tipis. */
function cabePlaced(target: SoundTarget): void {
  playTone(target, { wave: "sine", startHz: vary(420, 0.05), endHz: 260, durationSec: 0.05, volume: 0.35 });
  playNoise(target, {
    filter: "highpass",
    startHz: 6000,
    endHz: 8000,
    durationSec: 0.35,
    volume: 0.07,
    attackSec: 0.02,
    delaySec: 0.03,
  });
}

/** Mercon ditendang: "plak" sandal jepit (noise pendek dan kering) lalu mercon menggelinding. */
function bombKicked(target: SoundTarget): void {
  playNoise(target, { filter: "bandpass", startHz: 1400, endHz: 900, durationSec: 0.05, volume: 0.5, q: 3 });
  playTone(target, { wave: "triangle", startHz: vary(160, 0.08), endHz: 120, durationSec: 0.06, volume: 0.25 });
  playNoise(target, {
    filter: "lowpass",
    startHz: 700,
    endHz: 400,
    durationSec: 0.4,
    volume: 0.12,
    attackSec: 0.05,
    delaySec: 0.05,
  });
}

/**
 * Penonton melempar mercon: siulan "siuuut" yang naik lalu turun selama mercon terbang
 * (1 detik), ditambah desis sumbu tipis. Nadanya turun di akhir supaya terasa "jatuh".
 */
function throwIncoming(target: SoundTarget): void {
  const top = vary(1500, 0.08);
  playTone(target, { wave: "sine", startHz: top * 0.6, endHz: top, durationSec: 0.35, volume: 0.12, attackSec: 0.05 });
  playTone(target, { wave: "sine", startHz: top, endHz: top * 0.45, durationSec: 0.6, volume: 0.12, delaySec: 0.35 });
  playNoise(target, { filter: "highpass", startHz: 5000, endHz: 7000, durationSec: 0.9, volume: 0.04, attackSec: 0.1 });
}

/**
 * Pocong bangkit: "huuu" seram ala kartun. Nada sinus yang naik lalu turun pelan, dengan
 * nada kedua sedikit fals supaya terdengar bergetar, ditambah hembusan angin.
 */
function pocongRose(target: SoundTarget): void {
  const base = vary(330, 0.05);
  playTone(target, { wave: "sine", startHz: base * 0.8, endHz: base * 1.25, durationSec: 0.35, volume: 0.22, attackSec: 0.08 });
  playTone(target, { wave: "sine", startHz: base * 1.25, endHz: base * 0.7, durationSec: 0.6, volume: 0.22, delaySec: 0.3 });
  playTone(target, { wave: "triangle", startHz: base * 1.27, endHz: base * 0.72, durationSec: 0.6, volume: 0.1, delaySec: 0.3 });
  playNoise(target, { filter: "bandpass", startHz: 500, endHz: 900, durationSec: 0.9, volume: 0.12, attackSec: 0.3, q: 1.5 });
}

/** Pemain gosong: desis terbakar ditambah nada "uwaa" yang melorot, nadanya kartun. */
function playerBurned(target: SoundTarget): void {
  playNoise(target, {
    filter: "bandpass",
    startHz: 2500,
    endHz: 1200,
    durationSec: 0.45,
    volume: 0.5,
    q: 2,
  });
  playTone(target, {
    wave: "sawtooth",
    startHz: vary(620, 0.08),
    endHz: 110,
    durationSec: 0.6,
    volume: 0.3,
    attackSec: 0.02,
    delaySec: 0.05,
  });
}

/** Ambil power-up: tiga nada naik (do-mi-sol oktaf tinggi). */
function powerUpCollected(target: SoundTarget): void {
  const notes = [1047, 1319, 1568];
  notes.forEach((hz, index) => {
    playTone(target, {
      wave: "triangle",
      startHz: hz,
      endHz: hz,
      durationSec: 0.18,
      volume: 0.3,
      delaySec: index * 0.07,
    });
  });
}

/**
 * Ambil amplop THR: kertas disambar (desis pendek berpita tinggi) lalu "cring" dua nada
 * seperti uang receh. Lebih pendek dari suara power-up, karena amplop jauh lebih sering
 * diambil.
 */
function envelopeCollected(target: SoundTarget, intensity: number): void {
  playNoise(target, { filter: "bandpass", startHz: 4200, endHz: 2600, durationSec: 0.07, volume: 0.18, q: 1.2 });
  const base = vary(1760, 0.03);
  playTone(target, { wave: "sine", startHz: base, endHz: base, durationSec: 0.12, volume: 0.22, delaySec: 0.04 });
  playTone(target, {
    wave: "sine",
    startHz: base * 1.5,
    endHz: base * 1.5,
    durationSec: 0.22,
    volume: Math.min(0.2 + intensity * 0.03, 0.32),
    delaySec: 0.1,
  });
}

/**
 * Amplop tumpah: beberapa kibasan kertas berhamburan lalu nada receh yang turun, tanda
 * ada yang hilang. Jumlah kibasan ikut intensity (pemain yang gosong bersamaan).
 */
function envelopesSpilled(target: SoundTarget, intensity: number): void {
  const flutters = Math.min(4 + intensity * 2, 10);
  for (let i = 0; i < flutters; i++) {
    playNoise(target, {
      filter: "bandpass",
      startHz: vary(3000, 0.25),
      endHz: vary(1800, 0.25),
      durationSec: 0.06,
      volume: vary(0.12, 0.3),
      q: 1.5,
      delaySec: 0.05 + i * vary(0.045, 0.4),
    });
  }
  [1568, 1319, 1047].forEach((hz, index) => {
    playTone(target, { wave: "triangle", startHz: hz, endHz: hz * 0.97, durationSec: 0.14, volume: 0.16, delaySec: 0.12 + index * 0.08 });
  });
}

/** Muncul kembali di mode THR: sapuan naik yang berkilau, seperti "plung" keluar dari tanah. */
function playerRespawned(target: SoundTarget): void {
  playTone(target, { wave: "sine", startHz: 260, endHz: 780, durationSec: 0.25, volume: 0.25, attackSec: 0.02 });
  playTone(target, { wave: "triangle", startHz: 1568, endHz: 2093, durationSec: 0.2, volume: 0.12, delaySec: 0.18 });
  playNoise(target, { filter: "highpass", startHz: 5000, endHz: 8000, durationSec: 0.3, volume: 0.05, attackSec: 0.1, delaySec: 0.1 });
}

/** Satu pukulan bedug: dentum rendah, kulit yang bergetar, dan "dug" di awal. */
function bedugHit(target: SoundTarget, delaySec: number, volume: number): void {
  playTone(target, { wave: "sine", startHz: 95, endHz: 52, durationSec: 0.8, volume, delaySec });
  playTone(target, { wave: "triangle", startHz: 190, endHz: 120, durationSec: 0.3, volume: volume * 0.3, delaySec });
  playNoise(target, {
    filter: "lowpass",
    startHz: 600,
    endHz: 150,
    durationSec: 0.12,
    volume: volume * 0.6,
    delaySec,
  });
}

/** Ronde selesai: bedug "dung ... dung-dung". */
function roundEnded(target: SoundTarget): void {
  bedugHit(target, 0, 0.65);
  bedugHit(target, 0.45, 0.5);
  bedugHit(target, 0.7, 0.65);
}

/** Mercon melempem di air: desis yang cepat padam, lalu "blup" kecil. */
function bombFizzled(target: SoundTarget): void {
  playNoise(target, { filter: "highpass", startHz: 5000, endHz: 1800, durationSec: 0.45, volume: 0.16, attackSec: 0.01 });
  playTone(target, { wave: "sine", startHz: vary(320, 0.1), endHz: 140, durationSec: 0.12, volume: 0.25, delaySec: 0.35 });
}

/** Peringatan rombongan motor: klakson "tin-tin" dua kali, dua nada sekaligus seperti klakson motor. */
function motorHorn(target: SoundTarget): void {
  for (const delaySec of [0, 0.22, 0.7, 0.92]) {
    playTone(target, { wave: "square", startHz: 415, endHz: 415, durationSec: 0.16, volume: 0.08, delaySec });
    playTone(target, { wave: "square", startHz: 523, endHz: 523, durationSec: 0.16, volume: 0.06, delaySec });
  }
}

/**
 * Rombongan motor lewat: tiga motor berurutan, masing-masing deru mesin (nada gergaji
 * rendah yang naik lalu turun, kesan Doppler) ditambah desis knalpot.
 */
function motorcadePass(target: SoundTarget): void {
  for (const [index, delaySec] of [0, 0.25, 0.5].entries()) {
    const pitch = vary(1, 0.08);
    playTone(target, {
      wave: "sawtooth",
      startHz: 95 * pitch,
      endHz: 70 * pitch,
      durationSec: 1.6,
      volume: 0.07,
      attackSec: 0.5,
      delaySec,
    });
    playNoise(target, {
      filter: "bandpass",
      startHz: 900 + index * 150,
      endHz: 500,
      durationSec: 1.5,
      volume: 0.08,
      q: 2,
      attackSec: 0.5,
      delaySec,
    });
  }
}

/** Peringatan mati lampu: dengung listrik yang putus-nyambung tidak teratur. */
function lightsFlicker(target: SoundTarget): void {
  for (const delaySec of [0, 0.18, 0.3, 0.75, 0.85, 1.3]) {
    playTone(target, { wave: "square", startHz: 100, endHz: 100, durationSec: 0.07, volume: 0.05, delaySec });
  }
}

/** Mati lampu: "jeglek" sakelar, lalu dengung yang turun sampai senyap. */
function powerDown(target: SoundTarget): void {
  playNoise(target, { filter: "highpass", startHz: 2500, endHz: 2000, durationSec: 0.04, volume: 0.4 });
  playTone(target, { wave: "sine", startHz: 120, endHz: 35, durationSec: 0.8, volume: 0.25, delaySec: 0.02 });
}

/** Lampu menyala lagi: "jeglek" lalu dengung naik singkat. */
function powerOn(target: SoundTarget): void {
  playNoise(target, { filter: "highpass", startHz: 2500, endHz: 2000, durationSec: 0.04, volume: 0.35 });
  playTone(target, { wave: "sine", startHz: 40, endHz: 120, durationSec: 0.35, volume: 0.15, delaySec: 0.02 });
}

/** Air pasang: gemuruh air yang membesar pelan, ditambah gelembung kecil. */
function waterRising(target: SoundTarget): void {
  playNoise(target, { filter: "lowpass", startHz: 300, endHz: 900, durationSec: 2.5, volume: 0.18, attackSec: 1.2 });
  for (let i = 0; i < 6; i++) {
    playTone(target, {
      wave: "sine",
      startHz: vary(500, 0.3),
      endHz: 900,
      durationSec: 0.06,
      volume: 0.05,
      delaySec: 0.3 + i * 0.3 + Math.random() * 0.1,
    });
  }
}

/** Jangkrik: 3 sampai 4 "krik" sangat pendek di nada tinggi. */
function cricket(target: SoundTarget): void {
  const hz = vary(4600, 0.05);
  const pulses = Math.random() < 0.5 ? 3 : 4;
  for (let i = 0; i < pulses; i++) {
    playTone(target, {
      wave: "sine",
      startHz: hz,
      endHz: hz,
      durationSec: 0.025,
      volume: 0.025,
      attackSec: 0.004,
      delaySec: i * 0.045,
    });
  }
}

/**
 * Dengung keramaian: noise di pita suara manusia (sekitar 300-700 Hz) yang naik pelan
 * lalu turun selama 6 detik. AmbientScheduler membunyikan dua lapis ini bergantian dengan
 * jeda sekitar 3 detik, jadi dengungnya menyambung tanpa terdengar berulang.
 * Volumenya sengaja kecil: latar, bukan pusat perhatian.
 */
function crowdMurmur(target: SoundTarget): void {
  const center = vary(480, 0.12);
  playNoise(target, {
    filter: "bandpass",
    startHz: center,
    endHz: center * 0.9,
    durationSec: 6,
    volume: 0.03,
    q: 0.8,
    attackSec: 3,
  });
  playNoise(target, { filter: "lowpass", startHz: 320, endHz: 260, durationSec: 6, volume: 0.02, attackSec: 3 });
}

/**
 * Obrolan samar dari kejauhan: 6 sampai 10 potongan pendek noise berpita sempit dengan
 * nada naik-turun, mirip suku kata orang mengobrol yang tidak jelas kata-katanya.
 */
function crowdChatter(target: SoundTarget): void {
  const syllables = 6 + Math.floor(Math.random() * 5);
  let delaySec = 0;
  for (let i = 0; i < syllables; i++) {
    const hz = 350 + Math.random() * 750;
    playNoise(target, {
      filter: "bandpass",
      startHz: hz,
      endHz: hz * vary(1, 0.15),
      durationSec: 0.12 + Math.random() * 0.18,
      volume: vary(0.018, 0.3),
      q: 5,
      attackSec: 0.03,
      delaySec,
    });
    delaySec += 0.08 + Math.random() * 0.2;
  }
}

/** Bedug dari masjid jauh: satu atau dua pukulan, pelan. */
function distantBedug(target: SoundTarget): void {
  bedugHit(target, 0, 0.16);
  if (Math.random() < 0.5) {
    bedugHit(target, 0.5, 0.12);
  }
}

/**
 * Mercon tetangga dari kejauhan: kadang satu letusan, kadang renteng (5 sampai 12
 * letusan kecil dengan jeda tidak rata). Disaring lowpass supaya terdengar jauh.
 */
function distantFirecrackers(target: SoundTarget): void {
  const isRenteng = Math.random() < 0.6;
  const count = isRenteng ? 5 + Math.floor(Math.random() * 8) : 1;
  let delaySec = 0;
  for (let i = 0; i < count; i++) {
    playNoise(target, {
      filter: "lowpass",
      startHz: vary(1400, 0.3),
      endHz: 200,
      durationSec: 0.09,
      volume: vary(0.14, 0.3),
      delaySec,
    });
    delaySec += vary(0.07, 0.5);
  }
}

/** Resep sintesis untuk setiap suara. SoundBank memakai ini selama belum diganti file. */
export const SYNTH_RECIPES: Readonly<Record<SoundName, SoundRecipe>> = {
  bombPlaced,
  cabePlaced,
  bombKicked,
  throwIncoming,
  explosion,
  crateBreak,
  playerBurned,
  pocongRose,
  powerUpCollected,
  roundEnded,
  bombFizzled,
  motorHorn,
  motorcadePass,
  lightsFlicker,
  powerDown,
  powerOn,
  waterRising,
  envelopeCollected,
  envelopesSpilled,
  playerRespawned,
  cricket,
  crowdMurmur,
  crowdChatter,
  distantBedug,
  distantFirecrackers,
};

/** Label untuk sound lab dan pesan log. */
export const SOUND_LABELS: Readonly<Record<SoundName, string>> = {
  bombPlaced: "Mercon ditaruh",
  cabePlaced: "Cabe rawit ditaruh",
  bombKicked: "Mercon ditendang",
  throwIncoming: "Penonton melempar mercon",
  explosion: "Ledakan",
  crateBreak: "Kardus pecah",
  playerBurned: "Pemain gosong",
  pocongRose: "Pocong bangkit",
  powerUpCollected: "Ambil power-up",
  roundEnded: "Ronde selesai",
  bombFizzled: "Mercon melempem",
  motorHorn: "Klakson rombongan motor",
  motorcadePass: "Rombongan motor lewat",
  lightsFlicker: "Listrik byar-pet",
  powerDown: "Mati lampu",
  powerOn: "Lampu menyala lagi",
  waterRising: "Air pasang",
  envelopeCollected: "Ambil amplop THR",
  envelopesSpilled: "Amplop tumpah",
  playerRespawned: "Muncul kembali (THR)",
  cricket: "Jangkrik",
  crowdMurmur: "Dengung keramaian",
  crowdChatter: "Obrolan samar",
  distantBedug: "Bedug jauh",
  distantFirecrackers: "Mercon tetangga",
};
