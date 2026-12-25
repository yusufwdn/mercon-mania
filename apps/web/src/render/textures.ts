import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";
import { COLORS } from "./palette";

// Tekstur placeholder yang digambar dengan canvas 2D, supaya v0.1 tidak butuh file
// gambar. Di v0.2 tekstur ini diganti gambar dari Google Flow (permukaan
// kardus, tembok, lantai) yang ditempel ke permukaan kotak 3D.

const TEXTURE_SIZE = 128;

/**
 * Membuat canvas persegi dan menjalankan fungsi gambar di atasnya, lalu membungkusnya
 * menjadi tekstur Three.js.
 * Melempar Error kalau browser tidak menyediakan konteks 2D.
 */
function createCanvasTexture(draw: (ctx: CanvasRenderingContext2D, size: number) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    throw new Error("Canvas 2D context is not available");
  }
  draw(ctx, TEXTURE_SIZE);
  const texture = new CanvasTexture(canvas);
  // Warna di canvas adalah sRGB. Tanpa ini warna terlihat pucat di renderer Three.js.
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Permukaan kardus: cokelat, tepi gelap, dan lakban di tengah. */
export function createCrateTexture(): CanvasTexture {
  return createCanvasTexture((ctx, size) => {
    ctx.fillStyle = COLORS.crate;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = COLORS.crateEdge;
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, size - 8, size - 8);
    ctx.fillStyle = COLORS.crateTape;
    ctx.fillRect(size / 2 - 10, 0, 20, size);
  });
}

/** Permukaan tembok: bata sederhana. */
export function createBrickTexture(baseColor: string, lineColor: string): CanvasTexture {
  return createCanvasTexture((ctx, size) => {
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 3;
    const rows = 4;
    const rowHeight = size / rows;
    for (let row = 0; row < rows; row++) {
      const y = row * rowHeight;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
      // Baris genap dan ganjil bergeser setengah bata, seperti susunan bata asli.
      const offset = row % 2 === 0 ? 0 : size / 4;
      for (let x = offset; x < size; x += size / 2) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + rowHeight);
        ctx.stroke();
      }
    }
  });
}

/**
 * Motif kain sarung kotak-kotak, abu-abu terang. Warnanya datang dari material
 * (color x tekstur), jadi satu tekstur cukup untuk semua pilihan warna.
 * Dipanggil dari render/character/clothing.ts, satu tekstur per karakter supaya ikut
 * dilepas dari memori bersama karakternya saat ronde diganti.
 */
export function createPlaidTexture(): CanvasTexture {
  const texture = createCanvasTexture((ctx, size) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
    const band = size / 8;
    ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
    for (let i = 0; i < size; i += band * 2) {
      ctx.fillRect(i, 0, band, size);
      ctx.fillRect(0, i, size, band);
    }
    ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
    ctx.fillRect(0, size / 2 - 2, size, 4);
    ctx.fillRect(size / 2 - 2, 0, 4, size);
  });
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(3, 1);
  return texture;
}

/** Motif batik sederhana (lingkaran kawung), abu-abu terang. Sama seperti createPlaidTexture. */
export function createBatikTexture(): CanvasTexture {
  const texture = createCanvasTexture((ctx, size) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
    ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
    ctx.lineWidth = 4;
    const cell = size / 4;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const cx = x * cell + cell / 2;
        const cy = y * cell + cell / 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, cell * 0.38, cell * 0.22, Math.PI / 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  });
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(2, 1);
  return texture;
}

/**
 * Genteng atap: deretan sisik melengkung, abu-abu terang supaya bisa diwarnai material
 * (terakota, merah tua, cokelat, seng). Dipakai buildSurroundings.ts kalau file
 * tex_roof_1 belum ada. Satu tekstur dipakai semua atap dalam satu ronde.
 */
export function createRoofTexture(): CanvasTexture {
  const texture = createCanvasTexture((ctx, size) => {
    ctx.fillStyle = "#e6e6e6";
    ctx.fillRect(0, 0, size, size);
    const rows = 4;
    const tilesPerRow = 4;
    const rowHeight = size / rows;
    const tileWidth = size / tilesPerRow;
    ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
    ctx.lineWidth = 3;
    for (let row = 0; row < rows; row++) {
      const offset = row % 2 === 0 ? 0 : tileWidth / 2;
      for (let i = -1; i <= tilesPerRow; i++) {
        const x = i * tileWidth + offset;
        ctx.beginPath();
        ctx.arc(x + tileWidth / 2, row * rowHeight, tileWidth / 2, 0, Math.PI);
        ctx.stroke();
      }
    }
  });
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}
