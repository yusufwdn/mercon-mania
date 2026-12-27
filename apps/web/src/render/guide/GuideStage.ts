import {
  BoxGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import type { CharacterLook } from "../../character/look";
import { disposeObjectTree } from "../dispose";
import { COLORS } from "../palette";
import { buildGuideScene, type GuideScene, type GuideSceneId } from "./guideScenes";

/** Ukuran lantai panggung dalam petak (lihat koordinat di guideScenes.ts). */
const FLOOR_WIDTH = 7;
const FLOOR_DEPTH = 5;

/**
 * Panggung 3D kecil di halaman Cara main: lantai papan catur 7 x 5 petak dan satu adegan
 * (guideScenes.ts) yang berganti mengikuti halaman.
 *
 * Dipakai GuideScreen. Seperti LobbyStage, kelas ini punya WebGLRenderer sendiri dan
 * wajib dispose() saat layar Cara main ditutup, supaya konteks WebGL dan memori GPU
 * dilepas. Kamera memandang dari depan atas, mirip sudut kamera arena.
 */
export class GuideStage {
  private readonly container: HTMLElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(34, 1, 0.1, 60);
  private readonly floor = new Group();
  private current: GuideScene | null = null;
  /** Waktu frame saat adegan sekarang dimulai, supaya setiap adegan mulai dari detik 0. */
  private sceneStartMs: number | null = null;

  constructor(
    container: HTMLElement,
    private readonly look: CharacterLook,
  ) {
    this.container = container;
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);
    this.camera.position.set(0, 7, 4.6);
    this.camera.lookAt(0, 0.2, 0.15);
    this.addLights();
    this.buildFloor();
    this.resize();
  }

  /** Mengganti adegan. Adegan lama dilepas dari memori GPU. */
  show(id: GuideSceneId): void {
    this.removeCurrent();
    this.current = buildGuideScene(id, this.look);
    this.scene.add(this.current.root);
    this.sceneStartMs = null;
  }

  /** Menyamakan ukuran canvas dengan container. */
  resize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  start(): void {
    this.renderer.setAnimationLoop((timeMs: number) => this.drawFrame(timeMs));
  }

  /** Menghentikan loop, melepas memori GPU, dan mencabut canvas dari halaman. */
  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.removeCurrent();
    disposeObjectTree(this.floor);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private drawFrame(timeMs: number): void {
    if (this.current !== null) {
      this.sceneStartMs ??= timeMs;
      this.current.update((timeMs - this.sceneStartMs) / 1000);
    }
    this.renderer.render(this.scene, this.camera);
  }

  private removeCurrent(): void {
    if (this.current === null) {
      return;
    }
    this.scene.remove(this.current.root);
    disposeObjectTree(this.current.root);
    this.current = null;
  }

  /** Lantai papan catur dengan warna lantai Gang Kampung, satu kotak per petak. */
  private buildFloor(): void {
    const geometry = new BoxGeometry(1, 0.1, 1);
    const light = new MeshStandardMaterial({ color: COLORS.floorLight, roughness: 1 });
    const dark = new MeshStandardMaterial({ color: COLORS.floorDark, roughness: 1 });
    for (let x = 0; x < FLOOR_WIDTH; x++) {
      for (let z = 0; z < FLOOR_DEPTH; z++) {
        const tile = new Mesh(geometry, (x + z) % 2 === 0 ? light : dark);
        tile.position.set(x - (FLOOR_WIDTH - 1) / 2, -0.05, z - (FLOOR_DEPTH - 1) / 2);
        this.floor.add(tile);
      }
    }
    this.scene.add(this.floor);
  }

  private addLights(): void {
    this.scene.add(new HemisphereLight(0xffe2c0, 0x2a1d33, 1.6));
    const sun = new DirectionalLight(0xfff0dd, 1.8);
    sun.position.set(3, 6, 5);
    this.scene.add(sun);
  }
}
