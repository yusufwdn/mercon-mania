import { TILE_UNITS, type GameEvent, type GameState } from "@mercon-mania/game";
import type { EffectSoundName } from "./sounds";

/** Satu suara yang perlu dimainkan frame ini. */
export interface SoundCue {
  sound: EffectSoundName;
  /** -1 kiri, 0 tengah, 1 kanan. */
  pan: number;
  /** Berapa event sejenis yang digabung ke suara ini. */
  intensity: number;
}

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
 * Urutan hasil mengikuti urutan event pertama tiap jenis suara. Fungsi murni: tidak
 * menyentuh audio sama sekali, jadi bisa dites tanpa browser.
 */
export function eventsToCues(events: readonly GameEvent[], state: GameState): SoundCue[] {
  const pansBySound = new Map<EffectSoundName, number[]>();
  for (const event of events) {
    const heard = describeEvent(event, state);
    if (heard === null) {
      continue;
    }
    const pans = pansBySound.get(heard.sound) ?? [];
    pans.push(heard.pan);
    pansBySound.set(heard.sound, pans);
  }
  return [...pansBySound].map(([sound, pans]) => ({
    sound,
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
function describeEvent(
  event: GameEvent,
  state: GameState,
): { sound: EffectSoundName; pan: number } | null {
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
    case "roundEnded":
      return { sound: "roundEnded", pan: 0 };
    case "powerUpSpawned":
    case "powerUpDestroyed":
      // Selalu muncul bersamaan dengan kardus pecah atau ledakan, yang sudah bersuara.
      return null;
  }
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
