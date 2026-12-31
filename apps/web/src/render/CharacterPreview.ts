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

/** Sudut pandang vertikal kamera (derajat) untuk kotak preview yang cukup lebar. */
const BASE_FOV_DEG = 30;
/** Posisi kamera dan titik yang dilihat. */
const CAMERA_Y = 1.4;
const CAMERA_Z = 4.6;
const LOOK_AT_Y = 0.62;
/**
 * Setengah lebar panggung yang harus selalu masuk gambar, dalam satuan dunia: jari-jari
 * lantai bundar 0,7 plus sedikit ruang.
 */
const STAGE_HALF_WIDTH = 0.9;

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
  private readonly camera = new PerspectiveCamera(BASE_FOV_DEG, 1, 0.1, 50);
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

    this.camera.position.set(0, CAMERA_Y, CAMERA_Z);
    this.camera.lookAt(0, LOOK_AT_Y, 0);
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
    this.camera.fov = previewFovDeg(this.camera.aspect);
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

/**
 * Sudut pandang vertikal kamera preview untuk perbandingan lebar/tinggi `aspect`.
 *
 * PerspectiveCamera mematok sudut vertikal, jadi kotak yang sempit dan tinggi (misalnya
 * 346 x 700 piksel di laptop 1024 x 768) memotong panggung di kiri dan kanan. Fungsi ini
 * melebarkan sudut vertikal secukupnya supaya lebar STAGE_HALF_WIDTH di kiri-kanan tetap
 * masuk; kotak yang lebar tetap memakai BASE_FOV_DEG.
 *
 * Contoh: jarak kamera ke titik lihat sekitar 4,67, jadi setengah sudut mendatar yang
 * dibutuhkan atan(0,9 / 4,67) = 10,9 derajat. Aspect 0,5 -> sudut vertikal
 * 2 x atan(tan(10,9) / 0,5) = 42 derajat. Aspect 1,5 -> 14,7 derajat, kalah dari 30,
 * jadi tetap 30.
 *
 * Dipanggil dari resize(). Output dalam derajat, seperti PerspectiveCamera.fov.
 */
export function previewFovDeg(aspect: number): number {
  const distance = Math.hypot(CAMERA_Y - LOOK_AT_Y, CAMERA_Z);
  const halfHorizontal = Math.atan(STAGE_HALF_WIDTH / distance);
  const neededVertical = 2 * Math.atan(Math.tan(halfHorizontal) / aspect);
  return Math.max(BASE_FOV_DEG, (neededVertical * 180) / Math.PI);
}
