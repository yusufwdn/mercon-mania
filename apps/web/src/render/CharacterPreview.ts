import {
  CircleGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import type { CharacterLook } from "../character/look";
import { buildCharacter } from "./character/buildCharacter";
import { disposeObjectTree } from "./dispose";
import { COLORS } from "./palette";

/** Kecepatan putar otomatis, radian per detik (sekitar satu putaran per 10 detik). */
const AUTO_SPIN_RAD_PER_SEC = 0.6;
/** Seberapa jauh karakter berputar per piksel geseran mouse. */
const DRAG_RAD_PER_PX = 0.012;

/**
 * Panggung kecil untuk melihat satu karakter dari dekat, berputar pelan dan bisa diputar
 * dengan menggeser mouse.
 *
 * Dipakai layar kustomisasi. Punya WebGLRenderer sendiri, terpisah dari GameView, dan
 * wajib dispose() saat layar ditutup: browser membatasi jumlah konteks WebGL yang hidup
 * bersamaan (sekitar 16), dan memori GPU tidak dilepas sendiri.
 */
export class CharacterPreview {
  private readonly container: HTMLElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(30, 1, 0.1, 50);
  /** Meja putar: karakter ditaruh di sini, yang diputar adalah meja ini. */
  private readonly turntable = new Group();
  private character: Group | null = null;
  private readonly floor = new Mesh(
    new CircleGeometry(0.7, 40),
    new MeshStandardMaterial({ color: new Color(COLORS.floorLight), roughness: 1 }),
  );

  private angle = 0;
  private lastFrameMs: number | null = null;
  private dragStartX: number | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.camera.position.set(0, 1.4, 4.6);
    this.camera.lookAt(0, 0.62, 0);
    this.addStage();
    this.scene.add(this.turntable);
    this.wireDrag();
    this.resize();
  }

  /** Mengganti karakter yang dipajang. Karakter lama dilepas dari memori. */
  setLook(look: CharacterLook): void {
    if (this.character !== null) {
      this.turntable.remove(this.character);
      disposeObjectTree(this.character);
    }
    this.character = buildCharacter(look);
    this.turntable.add(this.character);
  }

  /** Menyamakan ukuran canvas dengan container. Dipanggil saat jendela berubah ukuran. */
  resize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** Mulai menggambar setiap frame. */
  start(): void {
    this.renderer.setAnimationLoop((timeMs: number) => this.drawFrame(timeMs));
  }

  /** Menghentikan loop, melepas semua memori GPU, dan mencabut canvas dari halaman. */
  dispose(): void {
    this.renderer.setAnimationLoop(null);
    disposeObjectTree(this.turntable);
    this.floor.geometry.dispose();
    this.floor.material.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private drawFrame(timeMs: number): void {
    const elapsedSec = this.lastFrameMs === null ? 0 : (timeMs - this.lastFrameMs) / 1000;
    this.lastFrameMs = timeMs;
    // Saat digeser mouse, putaran otomatis berhenti supaya tidak melawan tangan pemain.
    if (this.dragStartX === null) {
      this.angle += AUTO_SPIN_RAD_PER_SEC * elapsedSec;
    }
    this.turntable.rotation.y = this.angle;
    this.renderer.render(this.scene, this.camera);
  }

  /** Lantai bundar dan cahaya hangat yang mirip suasana arena. */
  private addStage(): void {
    this.scene.add(new HemisphereLight(0xffe2c0, 0x2a1d33, 1.4));
    const sun = new DirectionalLight(0xfff0dd, 2);
    sun.position.set(2, 4, 3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    this.scene.add(sun);

    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);
  }

  /** Geser mouse (atau jari) di atas canvas untuk memutar karakter. */
  private wireDrag(): void {
    const canvas = this.renderer.domElement;
    // Di layar sentuh, geser mendatar memutar karakter; geser tegak tetap menggulir panel.
    canvas.style.touchAction = "pan-y";
    canvas.addEventListener("pointerdown", (event) => {
      this.dragStartX = event.clientX;
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (this.dragStartX === null) {
        return;
      }
      this.angle += (event.clientX - this.dragStartX) * DRAG_RAD_PER_PX;
      this.dragStartX = event.clientX;
    });
    const endDrag = (): void => {
      this.dragStartX = null;
    };
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);
  }
}
