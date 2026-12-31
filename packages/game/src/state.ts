import type { HazardKind, HazardState } from "./hazards";
import type { GameMap } from "./map";

// Bentuk data state game. Semua state berupa data biasa (angka, string, array, objek)
// tanpa class atau fungsi di dalamnya, supaya mudah disalin, dibandingkan di test, dan
// nanti dikirim lewat jaringan.

/** Empat arah gerak. */
export type Direction = "up" | "down" | "left" | "right";

/**
 * Mode permainan (docs/design/game-design.md Bagian 9):
 * - survival: Bertahan Hidup, pemain terakhir yang masih hidup menang.
 * - thr: pemain dengan amplop THR terbanyak saat waktu habis menang. Pemain yang gosong
 *   muncul kembali (thr.ts).
 */
export type GameMode = "survival" | "thr";

/**
 * Status pemain dalam ronde:
 * - alive: masih bertanding.
 * - burned: baru kena ledakan (gosong). Diam, tidak bisa apa-apa. Di mode THR, muncul
 *   kembali di titik muncul setelah riseTicks habis. Di Bertahan Hidup, kalau twist pocong
 *   menyala, bangkit jadi pocong setelah riseTicks habis; kalau tidak, tetap gosong.
 * - pocong: sudah kalah tetapi masih ikut meramaikan. Bergerak lambat, tidak bisa mati
 *   lagi, tidak bisa mengambil power-up, dan sesekali bisa menaruh mercon cabe rawit.
 */
export type PlayerStatus = "alive" | "burned" | "pocong";

/**
 * Bentuk ledakan mercon (ADR-0021). Aturannya ada di computeBlastArea (bombs.ts).
 * - plus: empat arah lurus, berhenti di dinding dan kardus. Bentuk bawaan.
 * - roket: Kembang Api Roket, lurus ke dua arah di sumbu hadap pemain saat menaruh,
 *   jangkauan +2.
 * - kincir: Kembang Api Kincir, empat arah diagonal, melompati tiang, berhenti di kardus
 *   dan pagar arena.
 * - tembus: Mercon Tembus, empat arah lurus, menghancurkan kardus lalu jalan terus.
 */
export type BlastType = "plus" | "roket" | "kincir" | "tembus";

/**
 * Sumbu ledakan roket: horizontal (kiri dan kanan) atau vertical (atas dan bawah).
 * Bentuk lain tidak memakai sumbu.
 */
export type BlastAxis = "horizontal" | "vertical";

/**
 * Satu pemain.
 * - x, y: posisi titik tengah pemain dalam unit (1 petak = 1200). Selalu berada di garis
 *   tengah baris atau kolom (ADR-0005).
 * - facing: arah hadap terakhir, dipakai tampilan untuk memutar karakter.
 * - speed: kecepatan dalam unit per tick (80 = 4 petak/detik).
 * - status: lihat PlayerStatus. Hanya pemain "alive" yang dihitung saat menentukan pemenang.
 * - riseTicks: sisa tick sampai pemain gosong bangkit jadi pocong, atau muncul kembali di
 *   mode THR. 0 untuk status lain.
 * - cabeCooldownTicks: sisa jeda sebelum pocong boleh menaruh cabe rawit lagi.
 * - bombCapacity: jumlah mercon yang boleh aktif bersamaan.
 * - bombRange: jangkauan ledakan dalam petak, ke setiap arah.
 * - blastType: bentuk ledakan mercon pemain ini. "plus" di awal ronde, tetap terbawa
 *   saat muncul kembali di mode THR.
 * - canKick: sudah mengambil Sandal Jepit, jadi bisa menendang mercon (kick.ts).
 * - envelopes: amplop THR yang sedang dipegang. Selalu 0 di Bertahan Hidup.
 * - invulnerableTicks: sisa tick kebal api setelah muncul kembali di mode THR.
 */
export interface PlayerState {
  id: number;
  x: number;
  y: number;
  facing: Direction;
  speed: number;
  status: PlayerStatus;
  riseTicks: number;
  cabeCooldownTicks: number;
  bombCapacity: number;
  bombRange: number;
  blastType: BlastType;
  canKick: boolean;
  envelopes: number;
  invulnerableTicks: number;
}

/**
 * Jenis mercon: mercon biasa milik pemain hidup, atau cabe rawit milik pocong
 * (jangkauan 1). Aturan ledakannya sama, bedanya hanya di jangkauan dan tampilan.
 */
export type BombKind = "mercon" | "cabeRawit";

/**
 * Satu mercon yang sedang menyala.
 * - tileX, tileY: petak tempat mercon berada. Mercon yang ditendang berpindah petak demi
 *   petak (kick.ts); posisinya tetap selalu satu petak utuh.
 * - fuseTicks: sisa tick sebelum meledak (150 = 2,5 detik saat baru ditaruh).
 * - range: jangkauan ledakan, disalin dari pemain saat menaruh. Power-up yang diambil
 *   setelahnya tidak mengubah mercon yang sudah ditaruh.
 * - blastType, axis: bentuk ledakan dan sumbunya, disalin dari pemain saat menaruh
 *   (sumbu dari arah hadap). Sama seperti range, tidak berubah lagi, juga saat ditendang.
 * - slide: arah luncur kalau sedang ditendang, null kalau diam.
 * - slideTicks: sisa tick sampai mercon yang meluncur maju ke petak berikutnya. Tampilan
 *   memakainya untuk menghaluskan gerak di antara dua petak.
 */
export interface BombState {
  id: number;
  ownerId: number;
  kind: BombKind;
  tileX: number;
  tileY: number;
  fuseTicks: number;
  range: number;
  blastType: BlastType;
  axis: BlastAxis;
  slide: Direction | null;
  slideTicks: number;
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
 * - kick: Sandal Jepit, bisa menendang mercon (sejak v0.3)
 * - roket, kincir, tembus: jenis mercon (sejak v0.6). Mengganti bentuk ledakan pemain
 *   (BlastType) dengan bentuk yang namanya sama, sampai mengambil jenis lain.
 */
export type PowerUpKind = "range" | "bombs" | "speed" | "kick" | "roket" | "kincir" | "tembus";

/** Satu power-up di satu petak, entah masih tersembunyi di kardus atau sudah tergeletak. */
export interface PowerUpState {
  tileX: number;
  tileY: number;
  kind: PowerUpKind;
}

/**
 * Tumpukan amplop THR di satu petak, entah masih tersembunyi di kardus atau sudah
 * tergeletak. amount = jumlah amplop di tumpukan itu (amplop tumpahan bisa menumpuk).
 */
export interface EnvelopeState {
  tileX: number;
  tileY: number;
  amount: number;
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
 * - mostEnvelopes: akhir ronde mode THR. leaderIds = pemain dengan amplop terbanyak (satu
 *   orang = menang, lebih dari satu = seri). envelopes[i] = amplop pemain id i.
 */
export type RoundResult =
  | { reason: "lastStanding"; winnerId: number }
  | { reason: "allBurned" }
  | { reason: "timeUp"; survivorIds: number[] }
  | { reason: "mostEnvelopes"; leaderIds: number[]; envelopes: number[] };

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
 * - rules: twist yang menyala (RoundRules).
 * - incomingThrows, nextThrowTick, throwCount, throwSeed: lemparan penonton (throws.ts).
 *   nextThrowTick null berarti lemparan pertama belum terjadi.
 * - hazard: jadwal dan keadaan bahaya arena (hazards.ts), null kalau bahaya dimatikan.
 * - mode: mode permainan ronde ini.
 * - envelopes, hiddenEnvelopes: amplop THR yang tergeletak dan yang masih di dalam kardus
 *   (thr.ts). Sama seperti hiddenPowerUps, isi kardus tidak boleh digambar tampilan.
 *   Keduanya kosong di Bertahan Hidup.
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
  rules: RoundRules;
  incomingThrows: IncomingThrow[];
  nextThrowTick: number | null;
  throwCount: number;
  throwSeed: number;
  hazard: HazardState | null;
  mode: GameMode;
  envelopes: EnvelopeState[];
  hiddenEnvelopes: EnvelopeState[];
}

/**
 * Mercon lemparan penonton yang sedang terbang ke petak (tileX, tileY), mendarat di tick
 * landTick. Tampilan menandai petaknya selama mercon terbang.
 */
export interface IncomingThrow {
  id: number;
  tileX: number;
  tileY: number;
  landTick: number;
}

/**
 * Twist yang menyala di ronde ini, dari layar pengaturan ronde (keputusan v0.3 6A).
 * Disimpan di state supaya tick() tidak butuh parameter tambahan dan server online
 * nanti cukup mengirim state.
 * - pocong: pemain gosong bangkit jadi pocong.
 * - spectatorThrows: penonton melempar mercon di menit terakhir (throws.ts).
 * - arenaHazards: bahaya arena milik peta (hazards.ts), keputusan v0.4 9A.
 */
export interface RoundRules {
  pocong: boolean;
  spectatorThrows: boolean;
  arenaHazards: boolean;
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
  | { type: "bombPlaced"; bombId: number; kind: BombKind; tileX: number; tileY: number }
  | { type: "bombExploded"; bombId: number; tileX: number; tileY: number }
  | { type: "crateDestroyed"; tileX: number; tileY: number }
  | { type: "bombKicked"; bombId: number; playerId: number; direction: Direction }
  | { type: "playerBurned"; playerId: number }
  | { type: "pocongRose"; playerId: number }
  | { type: "playerRespawned"; playerId: number }
  | { type: "envelopeSpawned"; tileX: number; tileY: number; amount: number }
  | { type: "envelopesSpilled"; playerId: number; amount: number; tileX: number; tileY: number }
  | { type: "envelopeCollected"; playerId: number; tileX: number; tileY: number; amount: number }
  | { type: "throwIncoming"; throwId: number; tileX: number; tileY: number }
  | { type: "bombFizzled"; bombId: number; tileX: number; tileY: number }
  | { type: "hazardWarning"; kind: HazardKind; row: number }
  | { type: "hazardStarted"; kind: HazardKind }
  | { type: "hazardEnded"; kind: HazardKind }
  | { type: "powerUpSpawned"; tileX: number; tileY: number; kind: PowerUpKind }
  | { type: "powerUpCollected"; playerId: number; tileX: number; tileY: number; kind: PowerUpKind }
  | { type: "powerUpDestroyed"; tileX: number; tileY: number; kind: PowerUpKind }
  | { type: "roundEnded"; result: RoundResult };

/** Hasil satu tick: state baru dan kejadian yang terjadi selama tick itu. */
export interface TickResult {
  state: GameState;
  events: GameEvent[];
}
