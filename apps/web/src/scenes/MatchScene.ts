import { GameObjects, Scene } from "phaser";
import { GANG_KAMPUNG_CONFIG, generateMap, type GameMap } from "@mercon-mania/game";
import { GAME_WIDTH, HUD_PX } from "../config";
import { drawMap } from "../render/drawMap";
import { COLORS } from "../render/palette";
import { createRandomSeed, readSeedFromUrl, writeSeedToUrl } from "../seed";

/**
 * Scene utama ronde.
 *
 * Tahap sekarang (v0.1 langkah 2): hanya menampilkan peta hasil generate dan
 * informasinya. Tekan R untuk membuat peta baru dengan seed acak. Langkah berikutnya
 * menambahkan pemain, game loop, dan mercon di scene ini.
 */
export class MatchScene extends Scene {
  private mapLayer: GameObjects.Container | null = null;
  private infoText: GameObjects.Text | null = null;

  constructor() {
    super("match");
  }

  /** Dipanggil Phaser satu kali saat scene dimulai. */
  create(): void {
    this.drawHud();
    this.loadMap(readSeedFromUrl() ?? createRandomSeed());

    this.input.keyboard?.on("keydown-R", () => {
      this.loadMap(createRandomSeed());
    });
  }

  /**
   * Membuat peta dari seed, menyimpan seed ke URL, lalu menggambar ulang.
   * Peta lama dihapus dulu supaya tidak menumpuk.
   */
  private loadMap(seed: number): void {
    const map = generateMap(GANG_KAMPUNG_CONFIG, seed);
    writeSeedToUrl(seed);

    this.mapLayer?.destroy();
    this.mapLayer = drawMap(this, map, HUD_PX);
    this.updateInfo(seed, map);
  }

  /** Menggambar bar informasi di atas peta. */
  private drawHud(): void {
    this.add.rectangle(0, 0, GAME_WIDTH, HUD_PX, COLORS.hud).setOrigin(0);
    this.add
      .text(16, HUD_PX / 2, "MERCON MANIA", {
        fontFamily: "Arial, sans-serif",
        fontSize: "22px",
        fontStyle: "bold",
        color: "#ffd166",
      })
      .setOrigin(0, 0.5);
    this.infoText = this.add
      .text(GAME_WIDTH - 16, HUD_PX / 2, "", {
        fontFamily: "Arial, sans-serif",
        fontSize: "16px",
        color: "#e8dcc8",
      })
      .setOrigin(1, 0.5);
  }

  /** Menampilkan seed dan jumlah kardus, ditambah petunjuk tombol. */
  private updateInfo(seed: number, map: GameMap): void {
    const crateCount = map.tiles.filter((tile) => tile === "crate").length;
    this.infoText?.setText(`seed ${seed}   |   ${crateCount} kardus   |   R = peta baru`);
  }
}
