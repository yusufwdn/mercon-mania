import {
  Color,
  DirectionalLight,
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
import type { GameMap } from "@mercon-mania/game";
import { buildMap3d, type Map3d } from "./buildMap3d";
import { COLORS } from "./palette";

/** Sudut kamera dari bidang datar, dalam derajat. 90 = tepat dari atas. */
const CAMERA_ANGLE_DEG = 65;
const FIELD_OF_VIEW_DEG = 35;

/**
 * Lapisan tampilan 3D: memegang renderer, scene, cahaya, dan kamera Three.js.
 *
 * Dibuat sekali dari main.ts. Pemanggil hanya berurusan dengan tiga hal:
 * showMap() untuk menampilkan peta, resize() saat jendela berubah, dan start() untuk
 * mulai menggambar setiap frame. Detail Three.js tidak bocor ke luar kelas ini.
 *
 * Kamera tetap (tidak mengikuti pemain) dan selalu memuat seluruh peta, sesuai
 * docs/design/game-design.md Bagian 4.1.
 */
export class GameView {
  private readonly container: HTMLElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene: Scene;
  private readonly camera: PerspectiveCamera;
  private currentMap: Map3d | null = null;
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
   * Menampilkan peta baru. Peta lama dihapus dari scene dan memorinya dilepas.
   * Dipanggil dari main.ts saat ronde dimulai atau saat tombol R ditekan.
   */
  showMap(map: GameMap): void {
    if (this.currentMap !== null) {
      this.scene.remove(this.currentMap.root);
      disposeMap(this.currentMap);
    }
    this.currentMap = buildMap3d(map);
    this.scene.add(this.currentMap.root);
    this.mapWidth = map.width;
    this.mapHeight = map.height;
    this.fitCamera();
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

  /** Mulai menggambar setiap frame (mengikuti refresh rate monitor). */
  start(): void {
    this.renderer.setAnimationLoop((timeMs) => this.renderFrame(timeMs));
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

  /**
   * Dipanggil setiap frame. Untuk sekarang karakter hanya membal di tempat (contoh
   * animasi chibi tanpa frame gambar), dengan selisih fase supaya tidak serempak.
   * Mulai langkah 3, posisi karakter diambil dari state game.
   */
  private renderFrame(timeMs: number): void {
    this.currentMap?.characters.forEach((character, index) => {
      const phase = timeMs * 0.006 + index * 0.9;
      const bounce = Math.abs(Math.sin(phase));
      const squash = 1 - bounce;
      character.position.y = bounce * 0.12;
      character.scale.set(1 + squash * 0.06, 1 - squash * 0.08, 1 + squash * 0.06);
    });
    this.renderer.render(this.scene, this.camera);
  }
}

/**
 * Melepas geometri, material, dan tekstur peta dari memori GPU. Three.js tidak
 * melakukannya otomatis; tanpa ini, mengganti peta berkali-kali membuat memori GPU
 * terus naik.
 */
function disposeMap(map: Map3d): void {
  const materials = new Set<Material>();
  map.root.traverse((object) => {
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
