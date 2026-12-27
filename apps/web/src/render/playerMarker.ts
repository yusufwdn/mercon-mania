import {
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
} from "three";
import { colorToCss } from "./palette";

/** Tinggi label di atas lantai, sedikit di atas topi caping (sekitar 1,35). */
const LABEL_HEIGHT = 1.75;
/** Tinggi label dalam unit dunia. Lebarnya mengikuti panjang teks. */
const LABEL_WORLD_HEIGHT = 0.34;
/** Ukuran huruf di canvas label. Canvas lebih besar dari tampilan supaya teks tetap tajam. */
const LABEL_FONT_PX = 48;
const LABEL_PADDING_PX = 18;
/**
 * Geser label ke arah -z (ke atas layar) saat kamera tepat dari atas. Dari atas, label
 * yang lurus di atas kepala menutupi wajah karakter, jadi label dipindah ke depan
 * kepalanya. Di kamera miring geserannya 0, karena label sudah terlihat di atas kepala.
 */
const LABEL_TOP_VIEW_SHIFT = 0.75;
/** Nama objek label di dalam Group penanda, dipakai setMarkerCameraBlend(). */
const LABEL_OBJECT_NAME = "marker-label";

/**
 * Penanda pemain: cincin berwarna slot di lantai, dan label teks di atas kepala.
 *
 * Kenapa perlu: sejak baju bebas dipilih (v0.2), warna baju tidak lagi menunjukkan siapa
 * pemainnya. Dua pemain bisa sama-sama berbaju merah. Warna slot (PLAYER_COLORS) pindah
 * ke cincin dan pinggiran label, yang sama dengan warna di HUD.
 *
 * Label menerima teks apa saja: "P1" di mode lokal, username di mode online (v0.5).
 *
 * Dipanggil dari: GameView.showMatch(), satu per pemain. Dipisah dari Group karakter
 * supaya tidak ikut membal, memipih, atau menghitam saat gosong.
 */
export function buildPlayerMarker(slotColor: number, label: string): Group {
  const marker = new Group();

  const ring = new Mesh(
    new RingGeometry(0.36, 0.46, 32),
    new MeshBasicMaterial({ color: slotColor, transparent: true, opacity: 0.85, depthWrite: false }),
  );
  // RingGeometry berdiri di bidang XY, direbahkan ke lantai.
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.015;
  marker.add(ring);

  const sprite = buildLabelSprite(slotColor, label);
  sprite.name = LABEL_OBJECT_NAME;
  sprite.position.y = LABEL_HEIGHT;
  marker.add(sprite);
  return marker;
}

/**
 * Menyesuaikan posisi label dengan mode kamera. Dipanggil GameView setiap kali nilai
 * campuran kamera berubah (cameraMode.ts): 0 = kamera miring, 1 = kamera dari atas.
 * Contoh: campuran 0,5 -> label digeser 0,375 ke arah -z.
 */
export function setMarkerCameraBlend(marker: Group, blend: number): void {
  const label = marker.getObjectByName(LABEL_OBJECT_NAME);
  if (label !== undefined) {
    label.position.z = -LABEL_TOP_VIEW_SHIFT * blend;
  }
}

/**
 * Label teks sebagai Sprite (selalu menghadap kamera). Digambar sekali ke canvas:
 * latar gelap, pinggiran warna slot, teks putih.
 *
 * depthTest dimatikan dan renderOrder dinaikkan, supaya label tidak pernah tertutup
 * tembok atau karakter lain.
 * Melempar Error kalau browser tidak menyediakan konteks 2D.
 */
function buildLabelSprite(slotColor: number, label: string): Sprite {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (context === null) {
    throw new Error("Canvas 2D context is not available");
  }
  const font = `bold ${LABEL_FONT_PX}px Arial, sans-serif`;
  context.font = font;
  const textWidth = Math.ceil(context.measureText(label).width);
  canvas.width = textWidth + LABEL_PADDING_PX * 2;
  canvas.height = LABEL_FONT_PX + LABEL_PADDING_PX;

  // Mengubah ukuran canvas mereset semua pengaturan konteks, jadi font diatur ulang.
  context.font = font;
  context.fillStyle = "rgba(27, 18, 32, 0.8)";
  context.strokeStyle = colorToCss(slotColor);
  context.lineWidth = 6;
  context.beginPath();
  context.roundRect(3, 3, canvas.width - 6, canvas.height - 6, canvas.height / 2 - 3);
  context.fill();
  context.stroke();
  context.fillStyle = "#ffffff";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(label, canvas.width / 2, canvas.height / 2 + 2);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map: texture, depthTest: false }));
  sprite.renderOrder = 10;
  sprite.scale.set((LABEL_WORLD_HEIGHT * canvas.width) / canvas.height, LABEL_WORLD_HEIGHT, 1);
  return sprite;
}
