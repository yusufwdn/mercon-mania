import type { GameState, TileKind, TilePos } from "@mercon-mania/game";

// Snapshot: GameState yang aman dan ringkas untuk dikirim server ke klien.
//
//   server: toSnapshot(state)  -> JSON -> klien: fromSnapshot(snapshot) -> GameView
//
// Bedanya dengan GameState:
// - Isi kardus (hiddenPowerUps, hiddenEnvelopes) tidak dikirim. Kalau dikirim, klien
//   yang diakali bisa melihat kardus mana yang berisi power-up atau amplop.
// - Seed lemparan penonton dan seed bahaya arena diganti 0, supaya klien tidak bisa
//   menghitung lebih awal di mana lemparan atau bahaya berikutnya datang. Tampilan tidak
//   memakai kedua seed itu.
// - Petak peta ditulis sebagai satu string, satu huruf per petak, jadi 21 x 15 petak
//   hanya 315 byte, bukan array 315 kata seperti "floor".

/** Huruf untuk setiap jenis petak di Snapshot.map.tiles. */
const TILE_CODES: Readonly<Record<TileKind, string>> = { floor: ".", wall: "#", crate: "c" };
const TILE_FROM_CODE: Readonly<Record<string, TileKind>> = { ".": "floor", "#": "wall", c: "crate" };

/** Peta di snapshot: sama dengan GameMap, tetapi petaknya satu string. */
export interface SnapshotMap {
  id: GameState["map"]["id"];
  width: number;
  height: number;
  tiles: string;
  spawns: TilePos[];
}

/** GameState tanpa isi kardus dan dengan peta ringkas. */
export type Snapshot = Omit<GameState, "map" | "hiddenPowerUps" | "hiddenEnvelopes"> & { map: SnapshotMap };

/**
 * Membuat snapshot dari state server. Dipanggil server setiap mengirim keadaan ronde.
 * Tidak mengubah `state`.
 */
export function toSnapshot(state: GameState): Snapshot {
  const { map, hiddenPowerUps: _hiddenPowerUps, hiddenEnvelopes: _hiddenEnvelopes, ...rest } = state;
  return {
    ...rest,
    throwSeed: 0,
    hazard: state.hazard === null ? null : { ...state.hazard, seed: 0 },
    map: {
      id: map.id,
      width: map.width,
      height: map.height,
      tiles: map.tiles.map((tile) => TILE_CODES[tile]).join(""),
      spawns: map.spawns,
    },
  };
}

/**
 * Membuat GameState dari snapshot, untuk digambar klien. Isi kardus selalu kosong: klien
 * tahu isi kardus dari event powerUpSpawned atau envelopeSpawned saat kardus hancur, sama
 * seperti pemain.
 * Melempar Error kalau string petak berisi huruf yang tidak dikenal; pemanggil sudah
 * memeriksa panjangnya lewat parseServerMessage.
 */
export function fromSnapshot(snapshot: Snapshot): GameState {
  const { map, ...rest } = snapshot;
  const tiles = Array.from(map.tiles, (code) => {
    const tile = TILE_FROM_CODE[code];
    if (tile === undefined) {
      throw new Error(`Unknown tile code "${code}" in snapshot`);
    }
    return tile;
  });
  return {
    ...rest,
    map: { id: map.id, width: map.width, height: map.height, tiles, spawns: map.spawns },
    hiddenPowerUps: [],
    hiddenEnvelopes: [],
  };
}
