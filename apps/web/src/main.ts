import {
  Bot,
  createMatch,
  GANG_KAMPUNG_CONFIG,
  type GameEvent,
  type GameState,
  type PlayerInput,
} from "@mercon-mania/game";
import { AudioDirector } from "./audio/AudioDirector";
import { randomLook } from "./character/look";
import { loadLook } from "./character/lookStorage";
import { KeyboardInput } from "./input/KeyboardInput";
import { MatchRunner } from "./match/MatchRunner";
import { GameView, type PlayerAppearance } from "./render/GameView";
import { loadTextureLibrary } from "./render/textureLibrary";
import { clearSeedFromUrl, createRandomSeed, readSeedFromUrl, writeSeedToUrl } from "./seed";
import { CustomizeScreen } from "./ui/CustomizeScreen";
import { Hud } from "./ui/Hud";
import { ResultOverlay } from "./ui/ResultOverlay";
import { TitleScreen } from "./ui/TitleScreen";
import { DIFFICULTY_LABELS, readLocalOptions } from "./urlOptions";

// Titik masuk aplikasi web. Tugasnya hanya merangkai: memilih layar yang aktif, membuat
// ronde dari seed, membaca keyboard dan bot, menjalankan game loop, dan meneruskan state
// ke GameView, HUD, layar hasil, dan suara. Aturan game dan otak bot ada di
// @mercon-mania/game, detail Three.js ada di GameView.
//
// Alur layar:
//   title --Main--> playing --Esc--> title
//     |  ^
//  Ganti baju / Selesai
//     v  |
//   customize
// Di belakang title dan customize, arena tetap berjalan dengan 8 bot (tanpa pemain
// keyboard). Membuka halaman dengan ?seed= langsung masuk playing, untuk dev.

/** Layar yang sedang aktif. */
type AppMode = "title" | "customize" | "playing";

/** Jeda antara ronde selesai dan layar hasil muncul, supaya animasi gosong terlihat. */
const RESULT_DELAY_MS = 1500;
/** Di belakang menu: jeda sebelum ronde bot yang selesai diganti ronde bot baru. */
const BACKDROP_RESTART_MS = 3000;

let mode: AppMode = "title";
/** Jumlah pemain keyboard di ronde yang sedang berjalan: 0 di belakang menu. */
let matchHumans = 0;
/** Waktu frame saat event roundEnded diterima, null selama ronde berjalan. */
let roundEndedAtMs: number | null = null;
/** Diisi tombol R dan Esc, dikerjakan di awal frame berikutnya. */
let newMapRequested = false;
let menuRequested = false;
/** Bot untuk slot setelah pemain keyboard. Dibuat ulang setiap ronde di startMatch(). */
let bots: Bot[] = [];

// Tekstur dari file dimuat dulu, karena ronde pertama (dibangun beberapa baris di bawah)
// langsung memakainya. File yang belum ada diganti tekstur canvas, jadi ini tidak gagal.
await loadTextureLibrary();

const options = readLocalOptions();
const view = new GameView(requireElement("game"));
const hud = new Hud(requireElement("hud"), requireElement("help"), options.humanCount);
const overlay = new ResultOverlay(document.body);
const title = new TitleScreen(document.body);
const customize = new CustomizeScreen(document.body);
const keyboard = new KeyboardInput(window);
const audio = new AudioDirector(window, (muted) => hud.setMuted(muted));

const seedFromUrl = readSeedFromUrl();
const runner = new MatchRunner(
  seedFromUrl === null ? startMatch(createRandomSeed(), 0) : startMatch(seedFromUrl, options.humanCount),
);
if (seedFromUrl === null) {
  showTitle();
} else {
  showPlaying(seedFromUrl);
}

view.resize();
view.start((timeMs) => {
  handleScreenRequests();

  runner.advance(timeMs, collectInputs);
  const events = runner.drainEvents();
  view.applyEvents(events);
  audio.handleEvents(events, runner.current);
  trackRoundEnd(events, timeMs);

  if (mode === "playing") {
    showResultWhenReady(runner.current, timeMs);
    hud.update(runner.current);
  } else {
    restartBackdropWhenDone(timeMs);
  }
  view.draw(runner.previous, runner.current, runner.alpha, timeMs);
});

window.addEventListener("resize", () => view.resize());
window.addEventListener("keydown", (event) => {
  if (mode !== "playing") {
    return;
  }
  if (event.code === "KeyR") {
    newMapRequested = true;
  } else if (event.code === "Escape") {
    menuRequested = true;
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
 * Mengerjakan semua permintaan ganti layar atau ganti ronde yang dicatat sejak frame
 * sebelumnya. Dipanggil di awal setiap frame, setelah semua listener keyboard untuk
 * tekanan tombol itu selesai, jadi clearPresses() di startMatch() pasti membuang tombol
 * yang dipakai memilih menu.
 */
function handleScreenRequests(): void {
  const titleRequest = title.takeRequest();
  if (titleRequest === "play") {
    const seed = createRandomSeed();
    runner.reset(startMatch(seed, options.humanCount));
    showPlaying(seed);
  } else if (titleRequest === "customize") {
    showCustomize();
  }

  if (customize.takeBackRequest()) {
    customize.close();
    showTitle();
  }

  if (menuRequested) {
    menuRequested = false;
    runner.reset(startMatch(createRandomSeed(), 0));
    showTitle();
  }

  if (newMapRequested || overlay.takeContinueRequest()) {
    newMapRequested = false;
    const seed = createRandomSeed();
    runner.reset(startMatch(seed, options.humanCount));
    showPlaying(seed);
  }
}

function showTitle(): void {
  mode = "title";
  hud.setVisible(false);
  overlay.hide();
  clearSeedFromUrl();
  title.show(describeOptions());
}

function showCustomize(): void {
  mode = "customize";
  title.hide();
  customize.open(options.humanCount);
}

/** Masuk ke ronde yang sudah dibuat startMatch(). Seed ditulis ke URL supaya refresh memberi peta yang sama. */
function showPlaying(seed: number): void {
  mode = "playing";
  title.hide();
  hud.setVisible(true);
  hud.showHelp(seed, options);
  writeSeedToUrl(seed);
}

/** Ringkasan pengaturan untuk layar judul, misalnya "1 pemain lawan 7 bot normal". */
function describeOptions(): string {
  const botCount = options.playerCount - options.humanCount;
  const opponents = botCount > 0 ? ` lawan ${botCount} bot ${DIFFICULTY_LABELS[options.botDifficulty]}` : "";
  return `${options.humanCount} pemain${opponents}  |  ubah lewat URL: ?humans=2, ?bots=susah, ?players=4  |  M = suara`;
}

/**
 * Membuat ronde baru dari seed untuk `humans` pemain keyboard (0 untuk ronde di belakang
 * menu), membangun tampilannya, membuat bot baru, dan mengosongkan layar hasil dan
 * tekanan tombol. Mengembalikan state awal untuk MatchRunner.
 *
 * Bot memakai seed ronde, jadi membuka ulang ?seed= yang sama memberi bot yang sama.
 */
function startMatch(seed: number, humans: number): GameState {
  const state = createMatch(
    { map: GANG_KAMPUNG_CONFIG, playerCount: options.playerCount, roundSeconds: options.roundSeconds },
    seed,
  );
  matchHumans = Math.min(humans, state.players.length);
  bots = state.players
    .filter((player) => player.id >= matchHumans)
    .map((player) => new Bot(player.id, options.botDifficulty, seed));
  view.showMatch(state, buildAppearances(state, seed), seed);
  overlay.hide();
  keyboard.clearPresses();
  roundEndedAtMs = null;
  return state;
}

/**
 * Tampilan setiap pemain untuk ronde ini: pemain keyboard memakai baju tersimpannya,
 * bot memakai baju acak dari seed ronde (?seed= yang sama -> baju bot yang sama).
 * Label "P1", "P2", dan seterusnya; di mode online nanti diganti username.
 */
function buildAppearances(state: GameState, seed: number): PlayerAppearance[] {
  return state.players.map((player) => ({
    look: player.id < matchHumans ? loadLook(player.id) : randomLook(seed, player.id),
    label: `P${player.id + 1}`,
  }));
}

/** Mencatat waktu frame saat ronde selesai. Dipanggil setiap frame dengan event frame itu. */
function trackRoundEnd(events: readonly GameEvent[], timeMs: number): void {
  if (events.some((event) => event.type === "roundEnded")) {
    roundEndedAtMs = timeMs;
  }
}

/** Saat bermain: menampilkan layar hasil RESULT_DELAY_MS setelah ronde selesai. */
function showResultWhenReady(state: GameState, timeMs: number): void {
  const delayPassed = roundEndedAtMs !== null && timeMs - roundEndedAtMs >= RESULT_DELAY_MS;
  if (delayPassed && !overlay.isVisible && state.result !== null) {
    overlay.show(state.result, matchHumans);
  }
}

/** Di belakang menu: ronde bot yang sudah selesai diganti ronde bot baru setelah jeda. */
function restartBackdropWhenDone(timeMs: number): void {
  if (roundEndedAtMs !== null && timeMs - roundEndedAtMs >= BACKDROP_RESTART_MS) {
    runner.reset(startMatch(createRandomSeed(), 0));
  }
}

/**
 * Input untuk semua pemain, urut id: pemain keyboard di depan, lalu bot.
 * Dipanggil MatchRunner tepat sebelum setiap tick, jadi runner.current di sini adalah
 * state yang akan dimajukan tick berikutnya, dan bot memutuskan dari state itu.
 */
function collectInputs(): PlayerInput[] {
  const humanInputs = keyboard.getInputs().slice(0, matchHumans);
  const botInputs = bots.map((bot) => bot.decide(runner.current));
  return [...humanInputs, ...botInputs];
}
