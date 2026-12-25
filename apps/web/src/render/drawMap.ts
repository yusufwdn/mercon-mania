import type { Scene } from "phaser";
import { GameObjects } from "phaser";
import { getTile, type GameMap, type TileKind } from "@mercon-mania/game";
import { TILE_PX } from "../config";
import { COLORS, PLAYER_COLORS } from "./palette";

/**
 * Menggambar seluruh peta sebagai placeholder (bentuk sederhana, tanpa gambar aset).
 *
 * Dipanggil dari: MatchScene setiap kali peta dibuat ulang.
 * Input: scene Phaser, peta dari @mercon-mania/game, dan posisi Y tempat peta mulai
 * digambar (di bawah HUD).
 * Output: satu Container berisi semua gambar peta. Pemanggil cukup memanggil
 * container.destroy() untuk menghapus semuanya sebelum menggambar peta baru.
 */
export function drawMap(scene: Scene, map: GameMap, offsetY: number): GameObjects.Container {
  const container = scene.add.container(0, offsetY);
  const graphics = scene.add.graphics();
  container.add(graphics);

  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      drawTile(graphics, map, x, y, getTile(map, x, y));
    }
  }

  map.spawns.forEach((spawn, playerIndex) => {
    drawSpawnMarker(scene, container, spawn.x, spawn.y, playerIndex);
  });

  return container;
}

/** Menggambar satu petak sesuai jenisnya di koordinat grid (x, y). */
function drawTile(
  graphics: GameObjects.Graphics,
  map: GameMap,
  x: number,
  y: number,
  kind: TileKind,
): void {
  const px = x * TILE_PX;
  const py = y * TILE_PX;

  switch (kind) {
    case "floor":
      drawFloor(graphics, px, py, x, y);
      return;
    case "wall":
      if (isBorder(map, x, y)) {
        drawBlock(graphics, px, py, COLORS.borderWall, COLORS.borderWallTop);
      } else {
        drawBlock(graphics, px, py, COLORS.pillar, COLORS.pillarTop);
      }
      return;
    case "crate":
      drawFloor(graphics, px, py, x, y);
      drawCrate(graphics, px, py);
      return;
  }
}

/** Lantai berpola papan catur supaya batas petak terlihat. */
function drawFloor(
  graphics: GameObjects.Graphics,
  px: number,
  py: number,
  x: number,
  y: number,
): void {
  const color = (x + y) % 2 === 0 ? COLORS.floorLight : COLORS.floorDark;
  graphics.fillStyle(color);
  graphics.fillRect(px, py, TILE_PX, TILE_PX);
}

/**
 * Blok padat dengan sisi atas lebih terang, memberi kesan tinggi seperti dilihat dari
 * atas agak miring (3/4).
 */
function drawBlock(
  graphics: GameObjects.Graphics,
  px: number,
  py: number,
  sideColor: number,
  topColor: number,
): void {
  graphics.fillStyle(sideColor);
  graphics.fillRect(px, py, TILE_PX, TILE_PX);
  graphics.fillStyle(topColor);
  graphics.fillRect(px, py, TILE_PX, TILE_PX * 0.7);
}

/** Kardus: kotak cokelat dengan tepi dan garis lakban. */
function drawCrate(graphics: GameObjects.Graphics, px: number, py: number): void {
  const inset = 4;
  const size = TILE_PX - inset * 2;
  graphics.fillStyle(COLORS.crate);
  graphics.fillRect(px + inset, py + inset, size, size);
  graphics.lineStyle(2, COLORS.crateEdge);
  graphics.strokeRect(px + inset, py + inset, size, size);
  graphics.lineBetween(px + TILE_PX / 2, py + inset, px + TILE_PX / 2, py + TILE_PX - inset);
}

/** Lingkaran berwarna dan nomor pemain di titik muncul. */
function drawSpawnMarker(
  scene: Scene,
  container: GameObjects.Container,
  x: number,
  y: number,
  playerIndex: number,
): void {
  const color = PLAYER_COLORS[playerIndex] ?? 0xffffff;
  const centerX = x * TILE_PX + TILE_PX / 2;
  const centerY = y * TILE_PX + TILE_PX / 2;

  const circle = scene.add.circle(centerX, centerY, TILE_PX * 0.32, color);
  circle.setStrokeStyle(3, 0x000000, 0.35);
  const label = scene.add
    .text(centerX, centerY, String(playerIndex + 1), {
      fontFamily: "Arial, sans-serif",
      fontSize: "18px",
      fontStyle: "bold",
      color: "#ffffff",
    })
    .setOrigin(0.5);

  container.add([circle, label]);
}

/** true kalau petak berada di pinggir peta. */
function isBorder(map: GameMap, x: number, y: number): boolean {
  return x === 0 || y === 0 || x === map.width - 1 || y === map.height - 1;
}
