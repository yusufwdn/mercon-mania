import "./styles/index.css";
import {
  Bot,
  createMatch,
  createSeries,
  mapConfigById,
  recordRound,
  seriesChampion,
  type GameEvent,
  type GameState,
  type PlayerInput,
  type SeriesState,
} from "@mercon-mania/game";
import { AudioDirector } from "./audio/AudioDirector";
import type { AudioPreferences } from "./audio/audioPreferences";
import { randomLook } from "./character/look";
import { loadLook } from "./character/lookStorage";
import { KeyboardInput } from "./input/KeyboardInput";
import { LocalInput } from "./input/LocalInput";
import { TouchInput } from "./input/TouchInput";
import { MatchRunner } from "./match/MatchRunner";
import { loadCameraMode, nextCameraMode, saveCameraMode } from "./render/cameraMode";
import { GameView, type PlayerAppearance } from "./render/GameView";
import { loadTextureLibrary } from "./render/textureLibrary";
import { clearSeedFromUrl, createRandomSeed, readSeedFromUrl, writeSeedToUrl } from "./seed";
import { describeSettings, matchConfigFor } from "./settings/roundSettings";
import { loadSettings } from "./settings/settingsStorage";
import { applyUrlOverrides, giveBlastType, readGivenBlastType } from "./settings/urlOverrides";
import { readNetOptions } from "./net/netOptions";
import { OnlineRoundController } from "./online/OnlineRoundController";
import { readRoomCodeFromUrl } from "./online/onlineStorage";
import { CustomizeScreen } from "./ui/CustomizeScreen";
import { GuideScreen } from "./ui/GuideScreen";
import { Banner } from "./ui/Banner";
import { Hud } from "./ui/Hud";
import { HAZARD_TEXT, playerLabel, roundLabel, THR_INTRO } from "./ui/labels";
import { OnlineScreen } from "./ui/OnlineScreen";
import { ResultOverlay } from "./ui/ResultOverlay";
import { AudioToggles } from "./ui/AudioToggles";
import { PreferencesScreen } from "./ui/PreferencesScreen";
import { RoundButtons } from "./ui/RoundButtons";
import { SettingsScreen } from "./ui/SettingsScreen";
import { TitleScreen } from "./ui/TitleScreen";

// Titik masuk aplikasi web. Tugasnya hanya merangkai: memilih layar yang aktif, membuat
// ronde dari seed, membaca input (keyboard dan layar sentuh) dan bot, menjalankan game loop, dan meneruskan state
// ke GameView, HUD, layar hasil, dan suara. Aturan game dan otak bot ada di
// @mercon-mania/game, detail Three.js ada di GameView.
//
// Alur layar:
//   title --Main--> playing --Esc--> title
//     |  ^            |  ^
//     |  |       hasil ronde: lanjut ke ronde berikutnya, atau juara -> rangkaian baru
//     v  |
//   settings (Atur ronde) / guide (Cara main) / customize (Ganti baju) / online (Main
//   online), kembali dengan Esc
//   online --server memulai ronde--> onlinePlaying --rangkaian selesai / Esc--> online
//   online --Ganti baju di lobby--> onlineCustomize --Selesai / Esc--> online
// Di belakang menu, arena tetap berjalan dengan bot saja (tanpa pemain keyboard).
// Selama onlinePlaying, arena digambar dari snapshot server (OnlineRoundController) dan
// ronde bot lokal tidak dijalankan.
// Membuka halaman dengan ?seed= langsung masuk playing, untuk dev. Membuka link undangan
// ?room=KTPB7X langsung membuka layar Main online dengan kode terisi.
//
// Satu "rangkaian" adalah beberapa ronde dengan skor (series.ts di game). Skor dicatat
// saat event roundEnded, dan dibuang saat kembali ke menu.

/** Layar yang sedang aktif. */
type AppMode =
  | "title"
  | "settings"
  | "preferences"
  | "guide"
  | "customize"
  | "online"
  | "onlineCustomize"
  | "playing"
  | "onlinePlaying";

/** Jeda antara ronde selesai dan layar hasil muncul, supaya animasi gosong terlihat. */
const RESULT_DELAY_MS = 1500;
/** Di belakang menu: jeda sebelum ronde bot yang selesai diganti ronde bot baru. */
const BACKDROP_RESTART_MS = 3000;
/** Lama banner nama peta di awal ronde (keputusan v0.4 7A) dan banner peringatan bahaya. */
const ROUND_BANNER_MS = 2000;
const HAZARD_WARNING_BANNER_MS = 2000;

let mode: AppMode = "title";
/** Jumlah pemain keyboard di ronde yang sedang berjalan: 0 di belakang menu. */
let matchHumans = 0;
/** Waktu frame saat event roundEnded diterima, null selama ronde berjalan. */
let roundEndedAtMs: number | null = null;
/** Diisi tombol R dan Esc, dikerjakan di awal frame berikutnya. */
let newMapRequested = false;
let menuRequested = false;
/** Diisi Esc selama ronde online: keluar room, dikerjakan di awal frame berikutnya. */
let leaveOnlineRequested = false;
/** Bot untuk slot setelah pemain keyboard. Dibuat ulang setiap ronde di startMatch(). */
let bots: Bot[] = [];
/** Skor rangkaian ronde yang sedang dimainkan, null di menu. */
let series: SeriesState | null = null;

// Tekstur dari file dimuat dulu, karena ronde pertama (dibangun beberapa baris di bawah)
// langsung memakainya. File yang belum ada diganti tekstur canvas, jadi ini tidak gagal.
await loadTextureLibrary();

/** Pengaturan ronde: tersimpan di browser, ditimpa URL kalau ada (?players=, ?time=, dll). */
let settings = applyUrlOverrides(loadSettings(), window.location.search);
const givenBlastType = readGivenBlastType(window.location.search);
const view = new GameView(requireElement("game"));
view.setCameraMode(loadCameraMode(), true);
const hud = new Hud(requireElement("hud"), requireElement("help"), requireElement("player-list"));
const banner = new Banner(document.body);
const overlay = new ResultOverlay(document.body);
const title = new TitleScreen(document.body);
const settingsScreen = new SettingsScreen(document.body);
const guide = new GuideScreen(document.body);
const customize = new CustomizeScreen(document.body);
// ?lag=, ?jitter=, dan ?netdebug=1 untuk mencoba ronde online di jaringan lambat (netOptions.ts).
const netOptions = readNetOptions(window.location.search);
const online = new OnlineScreen(document.body, netOptions);
const keyboard = new KeyboardInput(window);
const touch = new TouchInput(document.body, window);
const input = new LocalInput(keyboard, touch);
// Tombol Menu, Kamera, Peta baru, efek suara, dan musik untuk layar sentuh, tombol ikon suara
// di pojok, dan layar Pengaturan. Dibuat sebelum AudioDirector, karena AudioDirector langsung
// memanggil callback pengaturan suara dengan keadaan awal. Ketiganya memanggil `audio` lewat
// arrow function, jadi baru dipakai setelah `audio` ada.
const roundButtons = new RoundButtons(document.body);
const audioToggles = new AudioToggles(
  document.body,
  () => audio.toggleEffects(),
  () => audio.toggleMusic(),
);
const preferencesScreen = new PreferencesScreen(document.body, (next) => audio.setPreferences(next));
const audio = new AudioDirector(window, (preferences: AudioPreferences) => {
  hud.setAudioState(preferences.effectsOn, preferences.musicOn);
  roundButtons.setAudioPreferences(preferences);
  audioToggles.setPreferences(preferences);
  preferencesScreen.show(preferences);
});
const onlineRounds = new OnlineRoundController({ view, hud, banner, overlay, audio, input, online, net: netOptions });

const seedFromUrl = readSeedFromUrl();
if (seedFromUrl !== null) {
  series = createSeries(settings.totalRounds, settings.playerCount);
}
const runner = new MatchRunner(
  seedFromUrl === null ? startMatch(createRandomSeed(), 0) : startMatch(seedFromUrl, settings.humanCount),
);
const roomFromUrl = readRoomCodeFromUrl();
if (roomFromUrl !== null) {
  showOnline(roomFromUrl);
} else if (seedFromUrl === null) {
  showTitle();
} else {
  showPlaying(seedFromUrl);
}

view.resize();
view.start((timeMs) => {
  handleScreenRequests();
  updateTouchLayers();
  audio.setRoundActive(mode === "playing" || mode === "onlinePlaying");
  if (handleOnlineFrame(timeMs)) {
    return;
  }

  runner.advance(timeMs, collectInputs);
  const events = runner.drainEvents();
  view.applyEvents(events);
  audio.handleEvents(events, runner.current);
  trackRoundEnd(events, timeMs);

  if (mode === "playing") {
    showResultWhenReady(runner.current, timeMs);
    hud.update(runner.current);
    showHazardWarnings(events, timeMs);
    banner.update(timeMs);
  } else {
    restartBackdropWhenDone(timeMs);
  }
  view.draw(runner.previous, runner.current, runner.alpha, timeMs);
});

window.addEventListener("resize", () => view.resize());
window.addEventListener("keydown", (event) => {
  // V = ganti kamera (miring / dari atas), di ronde lokal maupun online.
  if ((mode === "playing" || mode === "onlinePlaying") && event.code === "KeyV" && !event.repeat) {
    toggleCamera();
    return;
  }
  if (mode === "onlinePlaying" && event.code === "Escape") {
    leaveOnlineRequested = true;
    return;
  }
  if (mode !== "playing") {
    return;
  }
  if (event.code === "KeyR") {
    newMapRequested = true;
  } else if (event.code === "Escape") {
    menuRequested = true;
  }
});

/** Mengganti mode kamera (miring / dari atas) dan menyimpannya. Dari tombol V atau tombol Kamera. */
function toggleCamera(): void {
  const next = nextCameraMode(view.currentCameraMode);
  view.setCameraMode(next);
  saveCameraMode(next);
}

/**
 * Mengatur lapisan layar sentuh setiap frame:
 * - joystick dan tombol DOR hanya selama ronde yang bisa dimainkan, dan disembunyikan saat
 *   layar hasil tampil supaya ketukan "lanjut" tidak tertangkap joystick;
 * - tombol ronde (Menu, Kamera, ...) selama ronde di mode sentuh, termasuk di layar hasil;
 * - tombol ikon suara di pojok kanan bawah hanya di layar judul dan selama ronde tanpa
 *   mode sentuh. Di layar menu lain pojok itu milik tombol aksi menu (Selesai, Kembali),
 *   yang di layar pendek menempel di bawah dan tertutup ikon; pengaturan suara ada di
 *   layar Pengaturan, dan M / N tetap jalan. Selama ronde di mode sentuh pojok itu milik
 *   tombol DOR, dan ikon yang sama ada di baris tombol ronde.
 * Ketiga kelas hanya menyentuh DOM kalau nilainya berubah.
 */
function updateTouchLayers(): void {
  const inRound = mode === "playing" || mode === "onlinePlaying";
  touch.setRoundActive(inRound && !overlay.isVisible);
  roundButtons.setOnline(mode === "onlinePlaying");
  roundButtons.setVisible(inRound && touch.isTouchMode);
  audioToggles.setVisible(mode === "title" || (inRound && !touch.isTouchMode));
}

/**
 * Mengerjakan aksi tombol ronde layar sentuh dengan jalur yang sama seperti tombol
 * keyboardnya: Menu = Esc, Kamera = V, Peta baru = R, efek suara = M, musik = N.
 */
function handleRoundButtons(): void {
  const action = roundButtons.takeAction();
  if (action === "camera") {
    toggleCamera();
  } else if (action === "effects") {
    audio.toggleEffects();
  } else if (action === "music") {
    audio.toggleMusic();
  } else if (action === "newMap" && mode === "playing") {
    newMapRequested = true;
  } else if (action === "menu" && mode === "playing") {
    menuRequested = true;
  } else if (action === "menu" && mode === "onlinePlaying") {
    leaveOnlineRequested = true;
  }
}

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
  handleRoundButtons();
  const titleRequest = title.takeRequest();
  if (titleRequest === "play") {
    series = null;
    startNextRound();
  } else if (titleRequest === "settings") {
    mode = "settings";
    title.hide();
    settingsScreen.open(settings);
  } else if (titleRequest === "preferences") {
    mode = "preferences";
    title.hide();
    preferencesScreen.open(audio.currentPreferences);
  } else if (titleRequest === "guide") {
    mode = "guide";
    title.hide();
    guide.open(settings);
  } else if (titleRequest === "customize") {
    showCustomize();
  } else if (titleRequest === "online") {
    showOnline(null);
  }

  if (online.takeBackRequest()) {
    online.close();
    showTitle();
  }

  if (online.takeCustomizeRequest() && mode === "online") {
    // Layar Ganti baju dibuka di atas lobby; koneksi room tetap hidup.
    mode = "onlineCustomize";
    online.hideForCustomize();
    customize.open(1);
  }

  if (settingsScreen.takeBackRequest()) {
    settings = settingsScreen.settings;
    settingsScreen.close();
    // Ronde bot di belakang menu dibuat ulang supaya langsung memakai pengaturan baru.
    runner.reset(startMatch(createRandomSeed(), 0));
    showTitle();
  }

  if (preferencesScreen.takeBackRequest()) {
    preferencesScreen.close();
    showTitle();
  }

  if (guide.takeBackRequest()) {
    guide.close();
    showTitle();
  }

  if (customize.takeBackRequest()) {
    customize.close();
    if (mode === "onlineCustomize") {
      mode = "online";
      online.returnFromCustomize(loadLook(0));
    } else {
      showTitle();
    }
  }

  if (menuRequested) {
    menuRequested = false;
    series = null;
    runner.reset(startMatch(createRandomSeed(), 0));
    showTitle();
  }

  // Layar hasil mode online tidak punya tombol lanjut, jadi permintaannya dibuang di sana.
  const continueRequested = overlay.takeContinueRequest() && mode === "playing";
  if (newMapRequested || continueRequested) {
    newMapRequested = false;
    startNextRound();
  }
}

/**
 * Bagian frame untuk mode online. Dipanggil setiap frame setelah handleScreenRequests().
 * Output: true kalau frame ini sudah digambar oleh ronde online, jadi ronde bot lokal
 * tidak perlu dijalankan dan digambar.
 */
function handleOnlineFrame(timeMs: number): boolean {
  if (mode !== "online" && mode !== "onlinePlaying") {
    return false;
  }
  const started = onlineRounds.processMessages(timeMs);
  if (started && mode === "online") {
    mode = "onlinePlaying";
    online.hideForRound();
  }
  if (mode !== "onlinePlaying") {
    return false;
  }
  if (leaveOnlineRequested) {
    leaveOnlineRequested = false;
    online.leaveRoom();
    returnToOnlineScreen();
    return false;
  }
  if (!online.isInRoom || !online.isRoomPlaying) {
    // Rangkaian selesai (server mengirim lobby lagi) atau koneksi putus.
    returnToOnlineScreen();
    return false;
  }
  onlineRounds.frame(timeMs);
  return true;
}

/** Meninggalkan tampilan ronde online: arena kembali ke ronde bot di belakang layar Main online. */
function returnToOnlineScreen(): void {
  mode = "online";
  onlineRounds.stop();
  runner.reset(startMatch(createRandomSeed(), 0));
  online.showAfterRound();
}

/**
 * Memulai ronde berikutnya dengan peta baru. Kalau belum ada rangkaian, atau rangkaian
 * sebelumnya sudah punya juara, skor dimulai dari nol. Ronde yang diulang dengan R
 * sebelum selesai tidak mengubah skor, jadi namanya tetap sama ("Ronde 2 dari 3").
 */
function startNextRound(): void {
  if (series === null || seriesChampion(series) !== null) {
    series = createSeries(settings.totalRounds, settings.playerCount);
  }
  const seed = createRandomSeed();
  runner.reset(startMatch(seed, settings.humanCount));
  showPlaying(seed);
}

function showTitle(): void {
  mode = "title";
  hud.setVisible(false);
  banner.hide();
  overlay.hide();
  clearSeedFromUrl();
  title.show(describeSettings(settings), "  |  M = efek  |  N = musik");
}

/** Membuka layar Main online. `roomCode` dari link undangan, null kalau dibuka dari layar judul. */
function showOnline(roomCode: string | null): void {
  mode = "online";
  title.hide();
  // Dibuka langsung dari link ?room=, HUD ronde bot di belakang belum pernah disembunyikan.
  hud.setVisible(false);
  clearSeedFromUrl();
  online.open(roomCode);
}

function showCustomize(): void {
  mode = "customize";
  title.hide();
  customize.open(settings.humanCount);
}

/** Masuk ke ronde yang sudah dibuat startMatch(). Seed ditulis ke URL supaya refresh memberi peta yang sama. */
function showPlaying(seed: number): void {
  mode = "playing";
  title.hide();
  hud.setVisible(true);
  const mapName = mapConfigById(runner.current.map.id).name;
  const isThr = runner.current.mode === "thr";
  const place = isThr ? `${mapName}  |  THR` : mapName;
  hud.startRound(seed, settings, series === null ? place : `${roundLabel(series)}  |  ${place}`, series?.wins ?? []);
  const hazard = runner.current.hazard;
  const subtitle = [isThr ? THR_INTRO : "", hazard === null ? "" : HAZARD_TEXT[hazard.kind].intro]
    .filter((text) => text !== "")
    .join(". ");
  banner.show(mapName, subtitle, performance.now(), ROUND_BANNER_MS);
  writeSeedToUrl(seed);
}

/** Banner peringatan setiap kali bahaya arena mulai datang. */
function showHazardWarnings(events: readonly GameEvent[], timeMs: number): void {
  for (const event of events) {
    if (event.type === "hazardWarning") {
      const text = HAZARD_TEXT[event.kind];
      banner.show(text.warning, text.hint, timeMs, HAZARD_WARNING_BANNER_MS, "warning");
    }
  }
}

/**
 * Membuat ronde baru dari seed untuk `humans` pemain keyboard (0 untuk ronde di belakang
 * menu), membangun tampilannya, membuat bot baru, dan mengosongkan layar hasil dan
 * tekanan tombol. Mengembalikan state awal untuk MatchRunner.
 *
 * Bot memakai seed ronde, jadi membuka ulang ?seed= yang sama memberi bot yang sama.
 * ?give= (urlOverrides.ts) memberi pemain keyboard bentuk ledakan sejak awal ronde.
 */
function startMatch(seed: number, humans: number): GameState {
  const created = createMatch(matchConfigFor(settings, seed), seed);
  matchHumans = Math.min(humans, created.players.length);
  const state = giveBlastType(created, matchHumans, givenBlastType);
  bots = state.players
    .filter((player) => player.id >= matchHumans)
    .map((player) => new Bot(player.id, settings.botDifficulty, seed));
  view.showMatch(state, buildAppearances(state, seed), seed);
  overlay.hide();
  input.clearPresses();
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

/**
 * Mencatat waktu frame saat ronde selesai, dan saat bermain, mencatat hasilnya ke skor
 * rangkaian. Dipanggil setiap frame dengan event frame itu. Event roundEnded hanya
 * muncul sekali per ronde, jadi skor tidak tercatat dua kali.
 */
function trackRoundEnd(events: readonly GameEvent[], timeMs: number): void {
  for (const event of events) {
    if (event.type !== "roundEnded") {
      continue;
    }
    roundEndedAtMs = timeMs;
    if (mode === "playing" && series !== null) {
      series = recordRound(series, event.result);
    }
  }
}

/** Saat bermain: menampilkan layar hasil RESULT_DELAY_MS setelah ronde selesai. */
function showResultWhenReady(state: GameState, timeMs: number): void {
  const delayPassed = roundEndedAtMs !== null && timeMs - roundEndedAtMs >= RESULT_DELAY_MS;
  if (delayPassed && !overlay.isVisible && state.result !== null && series !== null) {
    const next = seriesChampion(series) === null ? roundLabel(series).toLowerCase() : "main lagi dari awal";
    // Di layar sentuh, layar hasil diketuk untuk lanjut dan Menu ada di tombol kiri atas.
    const nextHint = touch.isTouchMode ? `Ketuk layar: ${next}` : `Spasi atau Enter: ${next}  |  Esc: menu`;
    overlay.show(state.result, series, (playerId) => playerLabel(playerId, matchHumans), nextHint);
  }
}

/** Di belakang menu: ronde bot yang sudah selesai diganti ronde bot baru setelah jeda. */
function restartBackdropWhenDone(timeMs: number): void {
  if (roundEndedAtMs !== null && timeMs - roundEndedAtMs >= BACKDROP_RESTART_MS) {
    runner.reset(startMatch(createRandomSeed(), 0));
  }
}

/**
 * Input untuk semua pemain, urut id: pemain keyboard di depan (pemain 1 juga menerima
 * kontrol sentuh, LocalInput.ts), lalu bot.
 * Dipanggil MatchRunner tepat sebelum setiap tick, jadi runner.current di sini adalah
 * state yang akan dimajukan tick berikutnya, dan bot memutuskan dari state itu.
 */
function collectInputs(): PlayerInput[] {
  const humanInputs = input.getInputs().slice(0, matchHumans);
  const botInputs = bots.map((bot) => bot.decide(runner.current));
  return [...humanInputs, ...botInputs];
}
