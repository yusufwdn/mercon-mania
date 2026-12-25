import { CanvasTexture, SRGBColorSpace } from "three";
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
