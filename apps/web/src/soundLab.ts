import { AmbientScheduler } from "./audio/AmbientScheduler";
import { AudioEngine, type SpatialMode } from "./audio/AudioEngine";
import { SoundBank } from "./audio/SoundBank";
import { loadSoundFiles } from "./audio/soundLibrary";
import { SOUND_LABELS, type EffectSoundName, type SoundName } from "./audio/sounds";

// Titik masuk sound-lab.html: halaman dev untuk mendengar, membandingkan, dan menyetel
// suara di luar game. Memakai AudioEngine dan SoundBank yang sama dengan game, jadi apa
// yang terdengar di sini sama dengan yang terdengar saat main.

const EFFECT_SOUNDS: readonly EffectSoundName[] = [
  "bombPlaced",
  "cabePlaced",
  "bombKicked",
  "throwIncoming",
  "explosion",
  "crateBreak",
  "playerBurned",
  "pocongRose",
  "powerUpCollected",
  "roundEnded",
  "bombFizzled",
  "motorHorn",
  "motorcadePass",
  "lightsFlicker",
  "powerDown",
  "powerOn",
  "waterRising",
  "envelopeCollected",
  "envelopesSpilled",
  "playerRespawned",
];

/** Jeda antar ledakan saat "sapu kiri -> kanan". */
const SWEEP_STEP_MS = 350;
const SWEEP_STEPS = 5;

const engine = new AudioEngine();
const bank = new SoundBank(engine);
const ambient = new AmbientScheduler((sound, pan) => bank.play(sound, { pan }));

const status = requireElement("status");
const fileTarget = requireElement("file-target") as HTMLSelectElement;
const fileInput = requireElement("file-input") as HTMLInputElement;
const fileMessage = requireElement("file-message");

buildEffectButtons();
buildFileTargetOptions();
wireUnlockAndMute();
wireChainButtons();
wireSpatialControls();
wireAmbientButton();
wireFileControls();
updateStatus();

/** Mengambil elemen berdasarkan id, melempar Error kalau tidak ada di sound-lab.html. */
function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`Element #${id} is missing from sound-lab.html`);
  }
  return element;
}

/**
 * Membuka audio di interaksi pertama, dan M untuk mute. Listener dipasang di fase capture
 * supaya unlock() jalan sebelum listener tombol memainkan suara. Saat pertama dibuka, file
 * efek suara dari assets/sounds dimuat, sama seperti di game.
 */
function wireUnlockAndMute(): void {
  let filesRequested = false;
  const unlock = (): void => {
    engine.unlock();
    if (!filesRequested) {
      filesRequested = true;
      void loadSoundFiles(bank).then((count) => {
        fileMessage.textContent = `${count} suara memakai file dari apps/web/src/assets/sounds.`;
      });
    }
    // resume() selesai sedikit kemudian, jadi status diperbarui setelah jeda pendek.
    window.setTimeout(updateStatus, 100);
  };
  window.addEventListener("pointerdown", unlock, { capture: true });
  window.addEventListener("keydown", (event) => {
    unlock();
    if (event.code === "KeyM") {
      engine.setEffectsOn(!engine.effectsOn);
      updateStatus();
    }
  }, { capture: true });
}

function updateStatus(): void {
  if (!engine.isRunning) {
    status.textContent = "Audio: belum nyala, klik tombol apa saja";
  } else if (!engine.effectsOn) {
    status.textContent = "Audio: mute (tekan M)";
  } else {
    status.textContent = "Audio: nyala";
  }
}

function buildEffectButtons(): void {
  const container = requireElement("effects");
  EFFECT_SOUNDS.forEach((sound) => {
    const button = document.createElement("button");
    button.textContent = SOUND_LABELS[sound];
    button.addEventListener("click", () => bank.play(sound));
    container.append(button);
  });
}

function wireChainButtons(): void {
  document.querySelectorAll<HTMLButtonElement>("[data-chain]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset["chain"] === "merged") {
        bank.play("explosion", { intensity: 4 });
        return;
      }
      for (let i = 0; i < 4; i++) {
        bank.play("explosion");
      }
    });
  });
}

/** Radio mode arah, tombol kiri/tengah/kanan, dan sapuan 5 ledakan dari kiri ke kanan. */
function wireSpatialControls(): void {
  document.querySelectorAll<HTMLInputElement>("input[name=spatial]").forEach((radio) => {
    radio.addEventListener("change", () => {
      engine.spatialMode = radio.value as SpatialMode;
    });
  });
  document.querySelectorAll<HTMLButtonElement>("[data-pan]").forEach((button) => {
    button.addEventListener("click", () => {
      bank.play("explosion", { pan: Number(button.dataset["pan"]) });
    });
  });
  requireElement("sweep").addEventListener("click", () => {
    for (let step = 0; step < SWEEP_STEPS; step++) {
      const pan = -0.8 + (1.6 * step) / (SWEEP_STEPS - 1);
      window.setTimeout(() => bank.play("explosion", { pan }), step * SWEEP_STEP_MS);
    }
  });
}

function wireAmbientButton(): void {
  const button = requireElement("ambient");
  button.addEventListener("click", () => {
    if (ambient.isRunning) {
      ambient.stop();
      button.textContent = "Nyalakan suasana";
    } else {
      ambient.start();
      button.textContent = "Matikan suasana";
    }
  });
}

function buildFileTargetOptions(): void {
  (Object.keys(SOUND_LABELS) as SoundName[]).forEach((sound) => {
    const option = document.createElement("option");
    option.value = sound;
    option.textContent = SOUND_LABELS[sound];
    fileTarget.append(option);
  });
}

/** Membaca file yang dipilih, lalu memasangnya menggantikan suara yang dipilih di dropdown. */
function wireFileControls(): void {
  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    if (file === undefined) {
      return;
    }
    const sound = fileTarget.value as SoundName;
    engine.unlock();
    file
      .arrayBuffer()
      .then((data) => bank.useFile(sound, data))
      .then(() => {
        fileMessage.textContent = `${SOUND_LABELS[sound]} sekarang memakai file ${file.name}.`;
      })
      .catch((error: unknown) => {
        fileMessage.textContent = `File ${file.name} tidak bisa dibaca sebagai audio.`;
        console.error(error);
      })
      .finally(() => {
        fileInput.value = "";
      });
  });
  requireElement("file-reset").addEventListener("click", () => {
    const sound = fileTarget.value as SoundName;
    bank.useSynth(sound);
    fileMessage.textContent = `${SOUND_LABELS[sound]} kembali ke sintesis.`;
  });
}
