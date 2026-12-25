import type { GameMap } from "./map";

// Bentuk data state game. Semua state berupa data biasa (angka, string, array, objek)
// tanpa class atau fungsi di dalamnya, supaya mudah disalin, dibandingkan di test, dan
// nanti dikirim lewat jaringan.

/** Empat arah gerak. */
export type Direction = "up" | "down" | "left" | "right";

/**
 * Satu pemain.
 * - x, y: posisi titik tengah pemain dalam unit (1 petak = 1200). Selalu berada di garis
 *   tengah baris atau kolom (ADR-0005).
 * - facing: arah hadap terakhir, dipakai tampilan untuk memutar karakter.
 * - speed: kecepatan dalam unit per tick (80 = 4 petak/detik).
 * - alive: false setelah terkena ledakan (gosong). Pemain gosong tidak bergerak dan tidak
 *   bisa menaruh mercon.
 * - bombCapacity: jumlah mercon yang boleh aktif bersamaan.
 * - bombRange: jangkauan ledakan dalam petak, ke setiap arah.
 */
export interface PlayerState {
  id: number;
  x: number;
  y: number;
  facing: Direction;
  speed: number;
  alive: boolean;
  bombCapacity: number;
  bombRange: number;
}

/**
 * Satu mercon yang sedang menyala.
 * - tileX, tileY: petak tempat mercon berada (mercon tidak bergerak, sampai v0.3).
 * - fuseTicks: sisa tick sebelum meledak (150 = 2,5 detik saat baru ditaruh).
 * - range: jangkauan ledakan, disalin dari pemain saat menaruh. Power-up yang diambil
 *   setelahnya tidak mengubah mercon yang sudah ditaruh.
 */
export interface BombState {
  id: number;
  ownerId: number;
  tileX: number;
  tileY: number;
  fuseTicks: number;
  range: number;
}

/**
 * Api di satu petak. Pemain yang berada di petak berapi jadi gosong.
 * - ticksLeft: sisa tick api menyala (30 = 0,5 detik saat baru muncul).
 */
export interface FlameState {
  tileX: number;
  tileY: number;
  ticksLeft: number;
}

/**
 * Jenis power-up (docs/design/game-design.md Bagian 5):
 * - range: Bubuk Mesiu, jangkauan ledakan +1
 * - bombs: Mercon Renteng, jumlah mercon aktif +1
 * - speed: Sepatu Lebaran, kecepatan lari +1 petak/detik
 */
export type PowerUpKind = "range" | "bombs" | "speed";

/** Satu power-up di satu petak, entah masih tersembunyi di kardus atau sudah tergeletak. */
export interface PowerUpState {
  tileX: number;
  tileY: number;
  kind: PowerUpKind;
}

/**
 * Tahap ronde.
 * - playing: ronde berjalan normal.
 * - ended: hasil sudah dikunci. Mercon dan api tetap berjalan supaya arena tidak terlihat
 *   membeku, tetapi pemain tidak bisa bergerak, menaruh mercon, atau gosong lagi.
 */
export type RoundPhase = "playing" | "ended";

/**
 * Hasil ronde (docs/design/game-design.md Bagian 4.6).
 * - lastStanding: tinggal satu pemain hidup, dia menang.
 * - allBurned: semua pemain yang tersisa gosong di tick yang sama, seri.
 * - timeUp: waktu habis, semua yang masih hidup seri.
 */
export type RoundResult =
  | { reason: "lastStanding"; winnerId: number }
  | { reason: "allBurned" }
  | { reason: "timeUp"; survivorIds: number[] };

/**
 * Seluruh state satu ronde.
 * - tick: jumlah tick yang sudah berjalan sejak ronde dimulai (60 per detik).
 * - nextBombId: id untuk mercon berikutnya, supaya setiap mercon punya id unik yang bisa
 *   dipakai tampilan untuk mencocokkan objek 3D-nya.
 * - powerUps: power-up yang tergeletak dan bisa diambil.
 * - hiddenPowerUps: isi kardus, diundi sekali di awal ronde. Saat kardus hancur, isinya
 *   pindah ke powerUps. Tampilan tidak boleh menggambar ini (nanti juga tidak dikirim
 *   server ke klien), supaya pemain tidak bisa mengintip isi kardus.
 * - timeLimitTicks: tick saat waktu ronde habis (180 detik = 10800 tick).
 * - phase, result: tahap ronde dan hasilnya (null selama ronde berjalan).
 */
export interface GameState {
  tick: number;
  map: GameMap;
  players: PlayerState[];
  bombs: BombState[];
  flames: FlameState[];
  nextBombId: number;
  powerUps: PowerUpState[];
  hiddenPowerUps: PowerUpState[];
  timeLimitTicks: number;
  phase: RoundPhase;
  result: RoundResult | null;
}

/**
 * Input satu pemain untuk satu tick. Bot dan keyboard menghasilkan bentuk yang sama,
 * jadi logic tidak perlu tahu siapa yang mengendalikan pemain.
 * - move: arah yang sedang ditahan, atau null kalau tidak ada.
 * - placeBomb: true kalau tombol mercon baru ditekan di tick ini. Ini "sekali tekan",
 *   bukan "sedang ditahan", supaya menahan tombol tidak menaruh mercon beruntun.
 */
export interface PlayerInput {
  move: Direction | null;
  placeBomb: boolean;
}

/** Input kosong, dipakai untuk pemain yang tidak menekan apa pun. */
export const NO_INPUT: PlayerInput = { move: null, placeBomb: false };

/**
 * Kejadian penting dalam satu tick. Tampilan memakainya untuk efek sekali jalan (suara,
 * serpihan kardus, getaran kamera) yang tidak bisa disimpulkan dari state saja.
 */
export type GameEvent =
  | { type: "bombPlaced"; bombId: number; tileX: number; tileY: number }
  | { type: "bombExploded"; bombId: number; tileX: number; tileY: number }
  | { type: "crateDestroyed"; tileX: number; tileY: number }
  | { type: "playerBurned"; playerId: number }
  | { type: "powerUpSpawned"; tileX: number; tileY: number; kind: PowerUpKind }
  | { type: "powerUpCollected"; playerId: number; tileX: number; tileY: number; kind: PowerUpKind }
  | { type: "powerUpDestroyed"; tileX: number; tileY: number; kind: PowerUpKind }
  | { type: "roundEnded"; result: RoundResult };

/** Hasil satu tick: state baru dan kejadian yang terjadi selama tick itu. */
export interface TickResult {
  state: GameState;
  events: GameEvent[];
}
