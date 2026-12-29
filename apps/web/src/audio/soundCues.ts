import {
  MOTORCADE_TICKS_PER_TILE,
  TICKS_PER_SECOND,
  TILE_UNITS,
  type GameEvent,
  type GameState,
  type HazardKind,
} from "@mercon-mania/game";
import type { PanSweep } from "./AudioEngine";
import type { EffectSoundName } from "./sounds";

/** Satu suara yang perlu dimainkan frame ini. */
export interface SoundCue {
  sound: EffectSoundName;
  /** -1 kiri, 0 tengah, 1 kanan. */
  pan: number;
  /** Berapa event sejenis yang digabung ke suara ini. */
  intensity: number;
  /** Arah yang bergeser selama suara berbunyi (rombongan motor lewat). */
  sweep?: PanSweep;
  /** Kalau diisi, suara yang sama dibunyikan sekali lagi setelah sekian detik (klakson). */
  repeatAfterSeconds?: number;
}

/** Suara untuk satu event: nama suara dan arahnya, plus geser dan ulang kalau perlu. */
type HeardEvent = Omit<SoundCue, "intensity">;

/**
 * Jeda klakson kedua. Masa peringatan rombongan motor 2 detik (HAZARD_WARNING_TICKS di
 * hazards.ts) dan file klaksonnya sekitar 1 detik, jadi klakson di detik 0 dan detik 1
 * mengisi seluruh masa peringatan.
 */
export const HORN_REPEAT_SECONDS = 1;

/**
 * Seberapa lebar suara disebar kiri-kanan. 1 berarti mercon di kolom paling pinggir
 * hanya terdengar dari satu speaker, dan itu terasa aneh. 0,6 tetap jelas arahnya tanpa
 * "hilang" dari salah satu telinga.
 */
export const PAN_WIDTH = 0.6;

/**
 * Mengubah event dari game menjadi daftar suara untuk satu frame.
 * Dipanggil AudioDirector setiap frame dengan event hasil runner.drainEvents().
 *
 * Event sejenis digabung jadi satu suara: intensity = jumlah event, pan = rata-rata
 * posisinya. Contoh: 4 mercon meledak berantai di kolom 2, 3, 4, 5 dari peta selebar 15
 * -> satu "explosion" intensity 4 di tengah-tengah keempatnya (sedikit ke kiri).
 * Kenapa digabung: 4 ledakan identik yang dibunyikan bersamaan hanya terdengar lebih
 * keras dan mudah pecah, bukan lebih ramai. Bisa dibandingkan di sound lab.
 *
 * Geser arah (sweep) dan ulang (repeatAfterSeconds) diambil dari event pertama jenis itu.
 *
 * Urutan hasil mengikuti urutan event pertama tiap jenis suara. Fungsi murni: tidak
 * menyentuh audio sama sekali, jadi bisa dites tanpa browser.
 */
export function eventsToCues(events: readonly GameEvent[], state: GameState): SoundCue[] {
  const groups = new Map<EffectSoundName, { first: HeardEvent; pans: number[] }>();
  for (const event of events) {
    const heard = describeEvent(event, state);
    if (heard === null) {
      continue;
    }
    const group = groups.get(heard.sound);
    if (group === undefined) {
      groups.set(heard.sound, { first: heard, pans: [heard.pan] });
    } else {
      group.pans.push(heard.pan);
    }
  }
  return [...groups.values()].map(({ first, pans }) => ({
    ...first,
    pan: average(pans),
    intensity: pans.length,
  }));
}

/**
 * Posisi kolom (dalam petak, boleh pecahan) -> pan. Kolom diukur dari tepi kiri peta,
 * jadi tengah petak n adalah n + 0,5.
 * Contoh peta selebar 15: kolom 0,5 -> -0,56; kolom 7,5 -> 0; kolom 14,5 -> 0,56.
 */
export function columnToPan(column: number, mapWidth: number): number {
  return ((column / mapWidth) * 2 - 1) * PAN_WIDTH;
}

/** Suara untuk satu event beserta arahnya. null untuk event yang sengaja tidak bersuara. */
function describeEvent(event: GameEvent, state: GameState): HeardEvent | null {
  const width = state.map.width;
  switch (event.type) {
    case "bombPlaced":
      return {
        sound: event.kind === "cabeRawit" ? "cabePlaced" : "bombPlaced",
        pan: columnToPan(event.tileX + 0.5, width),
      };
    case "bombExploded":
      return { sound: "explosion", pan: columnToPan(event.tileX + 0.5, width) };
    case "crateDestroyed":
      return { sound: "crateBreak", pan: columnToPan(event.tileX + 0.5, width) };
    case "powerUpCollected":
      return { sound: "powerUpCollected", pan: columnToPan(event.tileX + 0.5, width) };
    case "playerBurned":
      return { sound: "playerBurned", pan: playerPan(event.playerId, state) };
    case "bombKicked":
      return { sound: "bombKicked", pan: playerPan(event.playerId, state) };
    case "throwIncoming":
      return { sound: "throwIncoming", pan: columnToPan(event.tileX + 0.5, width) };
    case "pocongRose":
      return { sound: "pocongRose", pan: playerPan(event.playerId, state) };
    case "playerRespawned":
      return { sound: "playerRespawned", pan: playerPan(event.playerId, state) };
    case "envelopeCollected":
      return { sound: "envelopeCollected", pan: columnToPan(event.tileX + 0.5, width) };
    case "envelopesSpilled":
      return { sound: "envelopesSpilled", pan: columnToPan(event.tileX + 0.5, width) };
    case "roundEnded":
      return { sound: "roundEnded", pan: 0 };
    case "bombFizzled":
      return { sound: "bombFizzled", pan: columnToPan(event.tileX + 0.5, width) };
    case "hazardWarning":
      return event.kind === "motorcade"
        ? { sound: HAZARD_WARNING_SOUNDS.motorcade, pan: 0, repeatAfterSeconds: HORN_REPEAT_SECONDS }
        : { sound: HAZARD_WARNING_SOUNDS[event.kind], pan: 0 };
    case "hazardStarted":
      return event.kind === "motorcade"
        ? motorcadePass(state)
        : { sound: HAZARD_START_SOUNDS[event.kind], pan: 0 };
    case "hazardEnded":
      // Hanya mati lampu yang punya suara selesai: lampu menyala lagi.
      return event.kind === "blackout" ? { sound: "powerOn", pan: 0 } : null;
    case "powerUpSpawned":
    case "powerUpDestroyed":
    case "envelopeSpawned":
      // Selalu muncul bersamaan dengan kardus pecah atau ledakan, yang sudah bersuara.
      return null;
  }
}

/** Suara peringatan dan suara mulai setiap bahaya arena. */
const HAZARD_WARNING_SOUNDS: Readonly<Record<HazardKind, EffectSoundName>> = {
  motorcade: "motorHorn",
  blackout: "lightsFlicker",
  tide: "waterRising",
};
const HAZARD_START_SOUNDS: Readonly<Record<HazardKind, EffectSoundName>> = {
  motorcade: "motorcadePass",
  blackout: "powerDown",
  tide: "waterRising",
};

/**
 * Suara rombongan motor lewat: mulai dari sisi datangnya, lalu bergeser ke sisi seberang
 * selama motor melintasi arena, supaya bunyinya mengikuti motor di layar.
 * Contoh peta selebar 21: 19 petak x 6 tick = 114 tick = 1,9 detik dari kiri ke kanan.
 */
function motorcadePass(state: GameState): HeardEvent {
  const current = state.hazard?.current;
  if (state.hazard?.kind !== "motorcade" || current === null || current === undefined) {
    return { sound: HAZARD_START_SOUNDS.motorcade, pan: 0 };
  }
  const entry = current.direction > 0 ? -PAN_WIDTH : PAN_WIDTH;
  return {
    sound: HAZARD_START_SOUNDS.motorcade,
    pan: entry,
    sweep: { to: -entry, seconds: motorcadeCrossingSeconds(state.map.width) },
  };
}

/** Lama motor melintasi seluruh kolom di dalam tembok tepi, dalam detik. Sama dengan hazards.ts. */
export function motorcadeCrossingSeconds(mapWidth: number): number {
  return ((mapWidth - 2) * MOTORCADE_TICKS_PER_TILE) / TICKS_PER_SECOND;
}

/** Pan dari posisi pemain. Pemain yang tidak ditemukan dianggap di tengah. */
function playerPan(playerId: number, state: GameState): number {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (player === undefined) {
    return 0;
  }
  return columnToPan(player.x / TILE_UNITS, state.map.width);
}

function average(values: readonly number[]): number {
  const total = values.reduce((sum, value) => sum + value, 0);
  return values.length === 0 ? 0 : total / values.length;
}
