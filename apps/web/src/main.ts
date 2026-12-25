import {
  createMatch,
  GANG_KAMPUNG_CONFIG,
  NO_INPUT,
  type GameState,
  type PlayerInput,
} from "@mercon-mania/game";
import { KeyboardInput } from "./input/KeyboardInput";
import { MatchRunner } from "./match/MatchRunner";
import { GameView } from "./render/GameView";
import { createRandomSeed, readSeedFromUrl, writeSeedToUrl } from "./seed";

// Titik masuk aplikasi web. Tugasnya hanya merangkai: membuat ronde dari seed, membaca
// keyboard, menjalankan game loop, dan meneruskan state ke GameView. Aturan game ada di
// @mercon-mania/game, detail Three.js ada di GameView.

/** Semua titik muncul diisi. Pemain 1 dan 2 dikendalikan keyboard, sisanya diam dulu. */
const PLAYER_COUNT = 8;

const view = new GameView(requireElement("game"));
const hud = requireElement("hud");
const keyboard = new KeyboardInput(window);
const runner = new MatchRunner(startMatch(readSeedFromUrl() ?? createRandomSeed()));

view.resize();
view.start((timeMs) => {
  runner.advance(timeMs, collectInputs);
  view.applyEvents(runner.drainEvents());
  view.draw(runner.previous, runner.current, runner.alpha, timeMs);
});

window.addEventListener("resize", () => view.resize());
window.addEventListener("keydown", (event) => {
  if (event.code === "KeyR") {
    runner.reset(startMatch(createRandomSeed()));
  }
});

/** Mengambil elemen berdasarkan id, melempar Error kalau tidak ada di index.html. */
function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`Element #${id} is missing from index.html`);
  }
  return element;
}

/**
 * Membuat ronde baru dari seed, menyimpan seed ke URL, membangun tampilannya, dan
 * memperbarui HUD. Mengembalikan state awal untuk MatchRunner.
 */
function startMatch(seed: number): GameState {
  const state = createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount: PLAYER_COUNT }, seed);
  writeSeedToUrl(seed);
  view.showMatch(state);
  updateHud(seed);
  return state;
}

/**
 * Input untuk semua pemain: pemain keyboard di depan, sisanya diam. Langkah 6 mengganti
 * "diam" dengan keputusan bot. Dipanggil MatchRunner tepat sebelum setiap tick.
 */
function collectInputs(): PlayerInput[] {
  const inputs = keyboard.getInputs();
  while (inputs.length < PLAYER_COUNT) {
    inputs.push(NO_INPUT);
  }
  return inputs;
}

/** Menampilkan seed dan petunjuk tombol di HUD. */
function updateHud(seed: number): void {
  hud.innerHTML =
    `<b>MERCON MANIA</b>` +
    `<span>P1: W A S D + Spasi &nbsp;|&nbsp; P2: panah + Enter &nbsp;|&nbsp; R = peta baru` +
    ` &nbsp;|&nbsp; seed ${seed}</span>`;
}
