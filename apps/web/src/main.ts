import {
  createMatch,
  GANG_KAMPUNG_CONFIG,
  NO_INPUT,
  type GameEvent,
  type GameState,
  type PlayerInput,
} from "@mercon-mania/game";
import { KeyboardInput } from "./input/KeyboardInput";
import { MatchRunner } from "./match/MatchRunner";
import { readPlayerCountFromUrl } from "./playerCount";
import { GameView } from "./render/GameView";
import { createRandomSeed, readSeedFromUrl, writeSeedToUrl } from "./seed";
import { Hud } from "./ui/Hud";
import { ResultOverlay } from "./ui/ResultOverlay";

// Titik masuk aplikasi web. Tugasnya hanya merangkai: membuat ronde dari seed, membaca
// keyboard, menjalankan game loop, dan meneruskan state ke GameView, HUD, dan layar hasil.
// Aturan game ada di @mercon-mania/game, detail Three.js ada di GameView.

/** Jeda antara ronde selesai dan layar hasil muncul, supaya animasi gosong terlihat. */
const RESULT_DELAY_MS = 1500;

/** Jumlah pemain keyboard: P1 dan P2. */
const KEYBOARD_PLAYERS = 2;

/** Waktu frame saat event roundEnded diterima, null selama ronde berjalan. */
let roundEndedAtMs: number | null = null;
/** Diisi tombol R, dikerjakan di awal frame berikutnya. */
let newMapRequested = false;

const playerCount = readPlayerCountFromUrl();
const view = new GameView(requireElement("game"));
const hud = new Hud(requireElement("hud"), requireElement("help"), KEYBOARD_PLAYERS);
const overlay = new ResultOverlay(document.body);
const keyboard = new KeyboardInput(window);
const runner = new MatchRunner(startMatch(readSeedFromUrl() ?? createRandomSeed()));

view.resize();
view.start((timeMs) => {
  if (newMapRequested || overlay.takeContinueRequest()) {
    newMapRequested = false;
    runner.reset(startMatch(createRandomSeed()));
  }

  runner.advance(timeMs, collectInputs);
  const events = runner.drainEvents();
  view.applyEvents(events);
  handleRoundEnd(events, runner.current, timeMs);

  hud.update(runner.current);
  view.draw(runner.previous, runner.current, runner.alpha, timeMs);
});

window.addEventListener("resize", () => view.resize());
window.addEventListener("keydown", (event) => {
  if (event.code === "KeyR") {
    newMapRequested = true;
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
 * mengembalikan HUD, layar hasil, dan keyboard ke keadaan awal. Mengembalikan state awal
 * untuk MatchRunner.
 *
 * Saat ganti ronde, fungsi ini dipanggil di awal frame, bukan langsung dari listener
 * keyboard. Jadi semua listener untuk tekanan tombol yang sama sudah selesai berjalan,
 * dan clearPresses() pasti membuang Spasi atau Enter yang dipakai menutup layar hasil.
 */
function startMatch(seed: number): GameState {
  const state = createMatch({ map: GANG_KAMPUNG_CONFIG, playerCount }, seed);
  writeSeedToUrl(seed);
  view.showMatch(state);
  hud.showHelp(seed);
  overlay.hide();
  keyboard.clearPresses();
  roundEndedAtMs = null;
  return state;
}

/**
 * Mencatat kapan ronde selesai, lalu menampilkan layar hasil setelah RESULT_DELAY_MS.
 * Dipanggil setiap frame dengan event dari frame itu.
 */
function handleRoundEnd(events: readonly GameEvent[], state: GameState, timeMs: number): void {
  if (events.some((event) => event.type === "roundEnded")) {
    roundEndedAtMs = timeMs;
  }
  const delayPassed = roundEndedAtMs !== null && timeMs - roundEndedAtMs >= RESULT_DELAY_MS;
  if (delayPassed && !overlay.isVisible && state.result !== null) {
    overlay.show(state.result);
  }
}

/**
 * Input untuk semua pemain: pemain keyboard di depan, sisanya diam. Langkah 6 mengganti
 * "diam" dengan keputusan bot. Dipanggil MatchRunner tepat sebelum setiap tick.
 */
function collectInputs(): PlayerInput[] {
  const inputs = keyboard.getInputs().slice(0, playerCount);
  while (inputs.length < playerCount) {
    inputs.push(NO_INPUT);
  }
  return inputs;
}
