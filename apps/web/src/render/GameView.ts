import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Material,
  Mesh,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from "three";
import { TILE_UNITS, type Direction, type GameState, type PlayerState } from "@mercon-mania/game";
import { buildCharacter, sampleLookForPlayer } from "./buildCharacter";
import { buildMap3d } from "./buildMap3d";
import { COLORS } from "./palette";

/** Sudut kamera dari bidang datar, dalam derajat. 90 = tepat dari atas. */
const CAMERA_ANGLE_DEG = 65;
const FIELD_OF_VIEW_DEG = 35;

/**
 * Rotasi karakter (sumbu y, radian) untuk setiap arah hadap. Model menghadap +z (ke arah
 * kamera) saat rotasi 0, jadi "down" = 0, "up" = berbalik 180 derajat.
 */
const FACING_ROTATION: Record<Direction, number> = {
  down: 0,
  right: Math.PI / 2,
  up: Math.PI,
  left: -Math.PI / 2,
};

/**
 * Lapisan tampilan 3D: memegang renderer, scene, cahaya, dan kamera Three.js.
 *
 * Dibuat sekali dari main.ts. Pemanggil hanya berurusan dengan empat hal:
 * showMatch() saat ronde dimulai, draw() setiap frame, resize() saat jendela berubah,
 * dan start() untuk memulai loop frame. Detail Three.js tidak bocor ke luar kelas ini.
 *
 * Kamera tetap (tidak mengikuti pemain) dan selalu memuat seluruh peta, sesuai
 * docs/design/game-design.md Bagian 4.1.
 */
export class GameView {
  private readonly container: HTMLElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene: Scene;
  private readonly camera: PerspectiveCamera;
  /** Group berisi peta dan karakter ronde saat ini. */
  private matchRoot: Group | null = null;
  /** Karakter 3D, characters[i] untuk players[i]. */
  private characters: Group[] = [];
  private mapWidth = 1;
  private mapHeight = 1;

  constructor(container: HTMLElement) {
    this.container = container;

    this.renderer = new WebGLRenderer({ antialias: true });
    // Dibatasi 2x supaya layar HiDPI (3x di beberapa laptop) tidak memberatkan GPU.
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new Scene();
    this.scene.background = new Color(COLORS.background);
    this.addLights();
    this.addGround();

    this.camera = new PerspectiveCamera(FIELD_OF_VIEW_DEG, 1, 0.1, 200);
  }

  /**
   * Membangun tampilan untuk ronde baru: peta dan satu karakter per pemain. Ronde lama
   * dihapus dari scene dan memorinya dilepas.
   * Dipanggil dari main.ts saat ronde dimulai atau saat tombol R ditekan.
   */
  showMatch(state: GameState): void {
    if (this.matchRoot !== null) {
      this.scene.remove(this.matchRoot);
      disposeObjectTree(this.matchRoot);
    }

    const root = buildMap3d(state.map);
    this.characters = state.players.map((player) => {
      const character = buildCharacter(sampleLookForPlayer(player.id));
      root.add(character);
      return character;
    });
    this.scene.add(root);
    this.matchRoot = root;

    this.mapWidth = state.map.width;
    this.mapHeight = state.map.height;
    this.fitCamera();
  }

  /**
   * Menggambar satu frame.
   *
   * Dipanggil dari main.ts setiap frame, setelah MatchRunner memajukan game.
   * Input: state sebelum dan sesudah tick terakhir, alpha (0 sampai 1) untuk interpolasi,
   * dan waktu frame untuk animasi membal.
   *
   * Posisi karakter = previous + (current - previous) * alpha, lalu diubah dari unit
   * logic ke unit dunia 3D. Contoh: pemain di x 1800 (tengah petak 1) -> 1800 / 1200 -
   * 0,5 = 1, tepat di petak 1 dalam Group peta.
   */
  draw(previous: GameState, current: GameState, alpha: number, timeMs: number): void {
    current.players.forEach((player, index) => {
      const character = this.characters[index];
      if (character === undefined) {
        return;
      }
      const before = previous.players[index] ?? player;
      placeCharacter(character, before, player, alpha, timeMs);
    });
    this.renderer.render(this.scene, this.camera);
  }

  /** Menyesuaikan ukuran canvas dan kamera dengan ukuran container saat ini. */
  resize(): void {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.fitCamera();
  }

  /**
   * Memulai loop frame (mengikuti refresh rate monitor). `onFrame` dipanggil setiap
   * frame dengan waktu dalam milidetik; di dalamnya pemanggil memajukan game lalu
   * memanggil draw().
   */
  start(onFrame: (timeMs: number) => void): void {
    this.renderer.setAnimationLoop(onFrame);
  }

  /**
   * Cahaya malam takbiran: cahaya langit hangat yang lembut, ditambah satu cahaya arah
   * (seperti lampu jalan besar) yang menjatuhkan bayangan.
   */
  private addLights(): void {
    this.scene.add(new HemisphereLight(0xffe9c4, 0x2a1c30, 1.3));

    const lamp = new DirectionalLight(0xffd9a0, 2.2);
    lamp.position.set(-7, 14, 9);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    // Area bayangan cukup menutupi seluruh peta 21 x 15.
    lamp.shadow.camera.left = -13;
    lamp.shadow.camera.right = 13;
    lamp.shadow.camera.top = 10;
    lamp.shadow.camera.bottom = -10;
    this.scene.add(lamp);
  }

  /** Tanah gelap di sekeliling peta supaya peta tidak terlihat melayang. */
  private addGround(): void {
    const ground = new Mesh(
      new PlaneGeometry(80, 80),
      new MeshStandardMaterial({ color: COLORS.ground, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.11;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  /**
   * Menempatkan kamera pada sudut CAMERA_ANGLE_DEG dan jarak yang membuat seluruh peta
   * masuk layar. Jarak dihitung dua kali, untuk lebar peta dan untuk kedalaman peta,
   * lalu diambil yang terjauh. Contoh: layar sempit (rasio kecil) membuat jarak untuk
   * lebar lebih besar, jadi kamera mundur.
   */
  private fitCamera(): void {
    const angle = (CAMERA_ANGLE_DEG * Math.PI) / 180;
    const halfFov = (FIELD_OF_VIEW_DEG * Math.PI) / 360;
    const halfWidth = this.mapWidth / 2 + 0.5;
    const halfDepth = this.mapHeight / 2 + 0.5;

    const distanceForWidth = halfWidth / (Math.tan(halfFov) * this.camera.aspect);
    const distanceForDepth = (halfDepth * Math.sin(angle) + 1) / Math.tan(halfFov);
    const distance = Math.max(distanceForWidth, distanceForDepth) * 1.05;

    this.camera.position.set(0, Math.sin(angle) * distance, Math.cos(angle) * distance);
    this.camera.lookAt(0, 0, 0);
  }
}

/**
 * Mengatur posisi, arah hadap, dan animasi satu karakter.
 *
 * Saat berjalan, karakter membal cepat dan sedikit memipih setiap mendarat (squash and
 * stretch). Saat diam, karakter hanya "bernapas" pelan. Fase dibedakan per pemain supaya
 * karakter yang diam tidak bergerak serempak.
 */
function placeCharacter(
  character: Group,
  before: PlayerState,
  after: PlayerState,
  alpha: number,
  timeMs: number,
): void {
  const x = before.x + (after.x - before.x) * alpha;
  const y = before.y + (after.y - before.y) * alpha;
  const isMoving = before.x !== after.x || before.y !== after.y;

  const phase = timeMs * (isMoving ? 0.018 : 0.004) + after.id * 0.9;
  const bounce = Math.abs(Math.sin(phase));
  const height = isMoving ? 0.12 : 0.03;
  const squash = (1 - bounce) * (isMoving ? 1 : 0.3);

  character.position.set(unitsToWorld(x), bounce * height, unitsToWorld(y));
  character.rotation.y = FACING_ROTATION[after.facing];
  character.scale.set(1 + squash * 0.06, 1 - squash * 0.08, 1 + squash * 0.06);
}

/**
 * Mengubah posisi logic (unit, 1 petak = 1200, titik tengah petak n = n * 1200 + 600)
 * menjadi posisi dunia 3D di dalam Group peta (titik tengah petak n = n).
 */
function unitsToWorld(units: number): number {
  return units / TILE_UNITS - 0.5;
}

/**
 * Melepas geometri, material, dan tekstur sebuah objek beserta seluruh anaknya dari
 * memori GPU. Three.js tidak melakukannya otomatis; tanpa ini, mengganti ronde
 * berkali-kali membuat memori GPU terus naik.
 */
function disposeObjectTree(root: Group): void {
  const materials = new Set<Material>();
  root.traverse((object) => {
    if (object instanceof Mesh) {
      object.geometry.dispose();
      const list: Material[] = Array.isArray(object.material) ? object.material : [object.material];
      list.forEach((material) => materials.add(material));
    }
  });
  materials.forEach((material) => {
    if (material instanceof MeshStandardMaterial) {
      material.map?.dispose();
    }
    material.dispose();
  });
}
