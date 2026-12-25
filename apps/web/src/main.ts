import { AUTO, Game, Scale } from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "./config";
import { COLORS } from "./render/palette";
import { MatchScene } from "./scenes/MatchScene";

// Titik masuk aplikasi web: membuat instance Phaser dan mendaftarkan scene.
// Scale.FIT menyesuaikan ukuran canvas dengan jendela browser sambil menjaga rasio,
// jadi angka pixel di kode selalu memakai ukuran "dunia" GAME_WIDTH x GAME_HEIGHT.
new Game({
  type: AUTO,
  parent: "game",
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: COLORS.background,
  scale: {
    mode: Scale.FIT,
    autoCenter: Scale.CENTER_BOTH,
  },
  scene: [MatchScene],
});
