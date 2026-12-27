import { getTile, type GameMap, type MapId } from "@mercon-mania/game";
import { COLORS } from "./palette";

/**
 * Gaya tampilan satu peta (keputusan v0.4 8A). Dipakai buildMap3d.ts untuk arena 3D dan
 * mapThumbnail.ts untuk denah kecil di kartu peta, supaya warnanya selalu sama.
 * - floor: dua warna lantai papan catur, kalau tidak ada file tekstur.
 * - floorTextures: true kalau peta memakai file tekstur lantai gang (hanya Gang Kampung).
 * - bank: warna lantai tepian untuk `bankRows` baris paling bawah (Pinggir Kali), atau null.
 * - border: warna bata tembok pinggir (isi dan garis), untuk tekstur canvas.
 * - pillar: bentuk tiang tunggal di dalam arena.
 * - prop: properti pengganti deretan dinding keras di dalam arena sepanjang `length` petak
 *   (bedug besar di Lapangan, pagar bambu di Pinggir Kali), atau null.
 */
export interface MapLook {
  floor: [number, number];
  floorTextures: boolean;
  bank: [number, number] | null;
  bankRows: number;
  border: [string, string];
  pillar: "brick" | "hedge" | "stone";
  prop: { kind: "bedug" | "bamboo"; length: number } | null;
}

/** Satu deretan dinding keras mendatar yang digambar sebagai properti peta. */
export interface PropRun {
  x: number;
  y: number;
  length: number;
}

export const MAP_LOOKS: Readonly<Record<MapId, MapLook>> = {
  gangKampung: {
    floor: [COLORS.floorLight, COLORS.floorDark],
    floorTextures: true,
    bank: null,
    bankRows: 0,
    border: [COLORS.borderBrick, COLORS.borderBrickLine],
    pillar: "brick",
    prop: null,
  },
  lapangan: {
    floor: [0x5f8f3e, 0x568436],
    floorTextures: false,
    bank: null,
    bankRows: 0,
    border: ["#c9c2b0", "#9c9584"],
    pillar: "hedge",
    prop: { kind: "bedug", length: 3 },
  },
  pinggirKali: {
    floor: [0x8f7a52, 0x84704a],
    floorTextures: false,
    bank: [0x6e5a3c, 0x655235],
    bankRows: 3,
    border: ["#6f7470", "#4f5350"],
    pillar: "stone",
    prop: { kind: "bamboo", length: 2 },
  },
};

/**
 * Mencari deretan dinding keras di dalam arena yang panjangnya persis sama dengan
 * properti peta. Deretan dicari per baris dari kiri ke kanan; deretan yang lebih pendek
 * atau lebih panjang tetap digambar sebagai tiang biasa.
 * Dipanggil buildMap3d.ts (menaruh model properti) dan mapThumbnail.ts (mewarnai denah).
 * Contoh Lapangan: baris 7 berisi "#...#..._###_...#...#" -> satu deretan { x: 9, y: 7, length: 3 }.
 */
export function findPropRuns(map: GameMap): PropRun[] {
  const prop = MAP_LOOKS[map.id].prop;
  const runs: PropRun[] = [];
  if (prop === null) {
    return runs;
  }
  for (let y = 1; y < map.height - 1; y++) {
    let x = 1;
    while (x < map.width - 1) {
      let length = 0;
      while (x + length < map.width - 1 && getTile(map, x + length, y) === "wall") {
        length++;
      }
      if (length === prop.length) {
        runs.push({ x, y, length });
      }
      x += Math.max(1, length);
    }
  }
  return runs;
}
