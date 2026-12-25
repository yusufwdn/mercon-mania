import {
  BoxGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  type Texture,
} from "three";
import type { BottomStyle, TopStyle } from "../../character/look";
import { getLibraryTexture } from "../textureLibrary";
import { createBatikTexture, createPlaidTexture } from "../textures";
import { BODY_LENGTH, BODY_RADIUS, BODY_Y } from "./proportions";

// Pakaian: bawahan, atasan, dan sarung yang diselempangkan. Dipanggil dari
// buildCharacter.ts. Warna datang dari palet (look.ts) dalam bentuk hex.
//
// Motif sarung dan batik adalah tekstur abu-abu terang yang dikalikan warna material,
// jadi satu tekstur melayani semua warna. Kalau file dari Google Flow ada, tekstur itu
// dipakai bersama semua karakter. Kalau belum, setiap karakter membuat tekstur canvas
// sendiri yang ikut dilepas dari memori bersama karakternya (disposeObjectTree).

/** Menambahkan bawahan: sarung bermotif kotak, celana dua kaki, atau rok berlipit. */
export function addBottom(model: Group, style: BottomStyle, hex: number): void {
  switch (style) {
    case "sarung": {
      const sarung = new Mesh(
        new CylinderGeometry(0.22, 0.26, 0.3, 20),
        new MeshStandardMaterial({ color: hex, map: sarungTexture(), roughness: 0.8 }),
      );
      sarung.position.y = 0.15;
      model.add(sarung);
      return;
    }
    case "celana": {
      // Pinggul turun sampai ujung bawah badan kapsul (y 0,13). Kalau lebih pendek, ujung
      // bulat badan terlihat di sela kedua kaki.
      const material = new MeshStandardMaterial({ color: hex, roughness: 0.8 });
      const hips = new Mesh(new CylinderGeometry(0.21, 0.2, 0.18, 20), material);
      hips.position.y = 0.22;
      model.add(hips);
      const legGeometry = new CylinderGeometry(0.085, 0.09, 0.16, 12);
      for (const side of [-1, 1]) {
        const leg = new Mesh(legGeometry, material);
        leg.position.set(side * 0.1, 0.08, 0);
        model.add(leg);
      }
      return;
    }
    case "rok": {
      // Segmen sedikit dan flatShading membuat permukaan bersudut, terlihat seperti lipit.
      const rok = new Mesh(
        new CylinderGeometry(0.2, 0.3, 0.3, 12),
        new MeshStandardMaterial({ color: hex, roughness: 0.75, flatShading: true }),
      );
      rok.position.y = 0.15;
      model.add(rok);
      return;
    }
  }
}

/**
 * Menambahkan atasan. Semua gaya berbagi badan kapsul yang sama, lalu dibedakan dari
 * detailnya: koko punya kerah dan bilah kancing, kaos punya lengan pendek, batik
 * bermotif dan berkerah.
 */
export function addTop(model: Group, style: TopStyle, hex: number): void {
  const material = new MeshStandardMaterial({
    color: hex,
    roughness: 0.7,
    map: style === "batik" ? (getLibraryTexture("tex_fabric_batik") ?? createBatikTexture()) : null,
  });
  const body = new Mesh(new CapsuleGeometry(BODY_RADIUS, BODY_LENGTH, 6, 16), material);
  body.position.y = BODY_Y;
  model.add(body);

  switch (style) {
    case "koko":
      addCollar(model, material);
      addPlacket(model, hex);
      return;
    case "kaos":
      addShortSleeves(model, material);
      return;
    case "batik":
      addCollar(model, material);
      return;
  }
}

/** Kerah tegak di pangkal leher. */
function addCollar(model: Group, material: MeshStandardMaterial): void {
  const collar = new Mesh(new CylinderGeometry(0.1, 0.115, 0.05, 16), material);
  collar.position.y = BODY_Y + BODY_LENGTH / 2 + BODY_RADIUS - 0.08;
  model.add(collar);
}

/** Bilah kancing baju koko: garis vertikal di depan dada, lebih terang dari bajunya. */
function addPlacket(model: Group, hex: number): void {
  const lighter = new Color(hex).lerp(new Color(0xffffff), 0.45);
  const placket = new Mesh(
    new BoxGeometry(0.04, 0.16, 0.012),
    new MeshStandardMaterial({ color: lighter, roughness: 0.6 }),
  );
  placket.position.set(0, BODY_Y + 0.01, BODY_RADIUS - 0.004);
  model.add(placket);
}

/** Lengan pendek kaos: dua bola kecil di bahu. */
function addShortSleeves(model: Group, material: MeshStandardMaterial): void {
  const geometry = new SphereGeometry(0.075, 12, 10);
  for (const side of [-1, 1]) {
    const sleeve = new Mesh(geometry, material);
    sleeve.position.set(side * (BODY_RADIUS - 0.01), BODY_Y + 0.08, 0);
    model.add(sleeve);
  }
}

/**
 * Sarung yang diselempangkan dari bahu ke pinggang: cincin kain miring yang melingkari
 * badan, bermotif kotak seperti sarung.
 */
export function addSashSarung(model: Group, hex: number): void {
  const sash = new Mesh(
    new TorusGeometry(0.25, 0.035, 8, 28),
    new MeshStandardMaterial({ color: hex, map: sarungTexture(), roughness: 0.8 }),
  );
  sash.position.y = BODY_Y + 0.02;
  // TorusGeometry berdiri di bidang XY. Diputar 90 derajat di x supaya rebah melingkari
  // badan, lalu dimiringkan di z supaya melintang dari bahu ke pinggang.
  sash.rotation.set(Math.PI / 2, 0.55, 0);
  model.add(sash);
}

/** Motif sarung: file dari Google Flow kalau ada, selain itu tekstur canvas. */
function sarungTexture(): Texture {
  return getLibraryTexture("tex_fabric_sarung") ?? createPlaidTexture();
}
