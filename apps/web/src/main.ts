import { GANG_KAMPUNG_CONFIG, generateMap, type GameMap } from "@mercon-mania/game";
import { GameView } from "./render/GameView";
import { createRandomSeed, readSeedFromUrl, writeSeedToUrl } from "./seed";

// Titik masuk aplikasi web. Tugasnya hanya merangkai: membuat GameView, membuat peta dari
// seed, dan menyambungkan tombol keyboard. Aturan game ada di @mercon-mania/game,
// detail Three.js ada di GameView.

const view = new GameView(requireElement("game"));
const hud = requireElement("hud");

loadMap(readSeedFromUrl() ?? createRandomSeed());
view.resize();
view.start();

window.addEventListener("resize", () => view.resize());
window.addEventListener("keydown", (event) => {
  if (event.key.toLowerCase() === "r") {
    loadMap(createRandomSeed());
  }
});

/** Mengambil elemen berdasarkan id, melempar Error kalau tidak ada di index.html. */
function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`Element #${id} is missing from index.html`);
  }
  return element;
}

/** Membuat peta dari seed, menyimpan seed ke URL, lalu menampilkannya. */
function loadMap(seed: number): void {
  const map = generateMap(GANG_KAMPUNG_CONFIG, seed);
  writeSeedToUrl(seed);
  view.showMap(map);
  updateHud(seed, map);
}

/** Menampilkan seed dan jumlah kardus di HUD, ditambah petunjuk tombol. */
function updateHud(seed: number, map: GameMap): void {
  const crateCount = map.tiles.filter((tile) => tile === "crate").length;
  hud.innerHTML =
    `<b>MERCON MANIA</b>` +
    `<span>seed ${seed} &nbsp;|&nbsp; ${crateCount} kardus &nbsp;|&nbsp; R = peta baru</span>`;
}
