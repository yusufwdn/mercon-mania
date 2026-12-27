import {
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import type { CharacterLook } from "../character/look";
import { buildCharacter } from "./character/buildCharacter";
import { disposeObjectTree } from "./dispose";
import { PLAYER_COLORS } from "./palette";

/** Jumlah panggung, sama dengan jumlah slot room. */
const SLOT_COUNT = 8;
/** Jarak antar panggung, dalam satuan Three.js (karakter tingginya sekitar 1,3). */
const SLOT_SPACING = 1.35;
/** Tinggi lompatan karakter yang sudah siap, dan berapa kali melompat per detik. */
const READY_HOP_HEIGHT = 0.18;
const READY_HOPS_PER_SEC = 2.2;
/** Goyangan pelan karakter yang belum siap, dalam radian. */
const IDLE_SWAY_RAD = 0.25;
/** Tinggi permukaan alas: kaki karakter berdiri di sini. */
const PEDESTAL_TOP = 0.12;
/** Tinggi titik bawah label nama, sedikit di atas kepala karakter yang sedang melompat. */
const LABEL_HEIGHT = 2.3;
/** Warna cincin panggung: hijau untuk siap, abu-abu untuk belum siap. */
const READY_RING_COLOR = 0x7ed957;
const WAITING_RING_COLOR = 0x5c4668;

/** Siapa yang berdiri di satu slot lobby. null di LobbyStage.setSlots = slot kosong. */
export interface LobbySlot {
  look: CharacterLook;
  name: string;
  /** Keterangan kecil di bawah nama, misalnya "host, kamu". Kosong kalau tidak ada. */
  tags: string;
  ready: boolean;
  /** false selama koneksi anggota ini putus dan server menunggu ia kembali. */
  connected: boolean;
}

/** Satu panggung: alas, cincin status, karakter (kalau terisi), dan label HTML di atasnya. */
interface Pedestal {
  base: Mesh<CylinderGeometry, MeshStandardMaterial>;
  ring: Mesh<CylinderGeometry, MeshStandardMaterial>;
  /**
   * Pembungkus karakter di atas alas. Yang digeser dan diputar adalah pembungkus ini,
   * bukan karakternya, supaya arah hadap bawaan buildCharacter tidak tertimpa.
   */
  holder: Group | null;
  /** Baju yang sedang dipajang (JSON), supaya karakter hanya dibangun ulang kalau berubah. */
  lookKey: string;
  ready: boolean;
  label: HTMLElement;
}

/**
 * Deretan 8 panggung kecil di layar lobby: setiap anggota room tampil dengan karakter
 * dan bajunya sendiri, nama di atas kepala, dan status siap (cincin hijau dan karakter
 * melompat-lompat). Slot kosong hanya berupa alas redup.
 *
 * Dipakai OnlineScreen. Sama seperti CharacterPreview, kelas ini punya WebGLRenderer
 * sendiri dan wajib dispose() saat lobby ditutup, supaya konteks WebGL dan memori GPU
 * dilepas sebelum arena online digambar.
 *
 * Label nama berupa elemen HTML yang diletakkan di atas posisi kepala karakter (posisi
 * 3D diproyeksikan ke layar), supaya teksnya tajam dan bisa memakai CSS biasa.
 */
export class LobbyStage {
  private readonly container: HTMLElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(28, 1, 0.1, 50);
  private readonly pedestals: Pedestal[] = [];
  /** Semua alas dan karakter, supaya dispose() cukup melepas satu pohon objek. */
  private readonly root = new Group();

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);
    this.camera.position.set(0, 1.8, 7.8);
    this.camera.lookAt(0, 1.2, 0);
    this.addLights();
    this.scene.add(this.root);
    for (let slot = 0; slot < SLOT_COUNT; slot++) {
      this.pedestals.push(this.createPedestal(slot));
    }
    this.resize();
  }

  /**
   * Menyamakan panggung dengan anggota room. `slots[i]` untuk slot i; null = kosong.
   * `emptyText` tampil sebagai label slot kosong, misalnya "bot" atau "kosong".
   */
  setSlots(slots: readonly (LobbySlot | null)[], emptyText: string): void {
    this.pedestals.forEach((pedestal, slot) => {
      const occupant = slots[slot] ?? null;
      this.updateCharacter(pedestal, slot, occupant);
      pedestal.ready = occupant?.ready === true;
      pedestal.ring.material.color.set(pedestal.ready ? READY_RING_COLOR : WAITING_RING_COLOR);
      pedestal.base.material.opacity = occupant === null ? 0.35 : 1;
      renderLabel(pedestal.label, slot, occupant, emptyText);
    });
  }

  /** Menyamakan ukuran canvas dengan container dan meletakkan ulang label. */
  resize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.placeLabels(width, height);
  }

  /** Mulai menggambar setiap frame. */
  start(): void {
    this.renderer.setAnimationLoop((timeMs: number) => this.drawFrame(timeMs));
  }

  /** Menghentikan loop, melepas memori GPU, dan mencabut canvas serta label dari halaman. */
  dispose(): void {
    this.renderer.setAnimationLoop(null);
    disposeObjectTree(this.root);
    this.renderer.dispose();
    this.renderer.domElement.remove();
    for (const pedestal of this.pedestals) {
      pedestal.label.remove();
    }
  }

  private drawFrame(timeMs: number): void {
    const seconds = timeMs / 1000;
    this.pedestals.forEach((pedestal, slot) => {
      const holder = pedestal.holder;
      if (holder === null) {
        return;
      }
      // Fase berbeda per slot, supaya karakter tidak bergerak serempak seperti robot.
      const phase = seconds + slot * 0.37;
      if (pedestal.ready) {
        const hop = Math.abs(Math.sin(phase * Math.PI * READY_HOPS_PER_SEC)) * READY_HOP_HEIGHT;
        holder.position.y = PEDESTAL_TOP + hop;
        holder.rotation.y = 0;
      } else {
        holder.position.y = PEDESTAL_TOP;
        holder.rotation.y = Math.sin(phase * 0.8) * IDLE_SWAY_RAD;
      }
    });
    this.renderer.render(this.scene, this.camera);
  }

  /** Membangun ulang karakter hanya kalau isi slot atau bajunya berubah. */
  private updateCharacter(pedestal: Pedestal, slot: number, occupant: LobbySlot | null): void {
    const lookKey = occupant === null ? "" : JSON.stringify(occupant.look);
    if (lookKey === pedestal.lookKey) {
      return;
    }
    if (pedestal.holder !== null) {
      this.root.remove(pedestal.holder);
      disposeObjectTree(pedestal.holder);
      pedestal.holder = null;
    }
    pedestal.lookKey = lookKey;
    if (occupant !== null) {
      const holder = new Group();
      holder.position.set(slotX(slot), PEDESTAL_TOP, 0);
      holder.add(buildCharacter(occupant.look));
      this.root.add(holder);
      pedestal.holder = holder;
    }
  }

  private createPedestal(slot: number): Pedestal {
    const base = new Mesh(
      new CylinderGeometry(0.5, 0.56, 0.12, 32),
      new MeshStandardMaterial({ color: new Color(PLAYER_COLORS[slot] ?? 0xffffff), roughness: 0.8, transparent: true }),
    );
    base.position.set(slotX(slot), PEDESTAL_TOP / 2, 0);
    const ring = new Mesh(
      new CylinderGeometry(0.6, 0.6, 0.04, 40),
      new MeshStandardMaterial({ color: WAITING_RING_COLOR, emissive: 0x111111, roughness: 0.6 }),
    );
    ring.position.set(slotX(slot), 0.02, 0);
    this.root.add(ring, base);
    const label = document.createElement("div");
    label.className = "lobby-stage-label";
    this.container.append(label);
    return { base, ring, holder: null, lookKey: "", ready: false, label };
  }

  private addLights(): void {
    this.scene.add(new HemisphereLight(0xffe2c0, 0x2a1d33, 1.5));
    const sun = new DirectionalLight(0xfff0dd, 1.8);
    sun.position.set(2, 5, 6);
    this.scene.add(sun);
  }

  /** Meletakkan label setiap panggung di atas kepala karakter (titik 3D diproyeksikan ke layar). */
  private placeLabels(width: number, height: number): void {
    const point = new Vector3();
    this.pedestals.forEach((pedestal, slot) => {
      point.set(slotX(slot), LABEL_HEIGHT, 0).project(this.camera);
      pedestal.label.style.left = `${((point.x + 1) / 2) * width}px`;
      pedestal.label.style.top = `${((1 - point.y) / 2) * height}px`;
    });
  }
}

/** Posisi x panggung slot ke-`slot`, berderet di tengah. Contoh: slot 0 paling kiri. */
function slotX(slot: number): number {
  return (slot - (SLOT_COUNT - 1) / 2) * SLOT_SPACING;
}

/** Isi label satu panggung: nomor slot, nama, keterangan, dan status siap. */
function renderLabel(label: HTMLElement, slot: number, occupant: LobbySlot | null, emptyText: string): void {
  const number = document.createElement("span");
  number.className = "lobby-stage-slot";
  number.textContent = `P${slot + 1}`;
  if (occupant === null) {
    const empty = document.createElement("span");
    empty.className = "lobby-stage-empty";
    empty.textContent = emptyText;
    label.replaceChildren(number, empty);
    return;
  }
  const name = document.createElement("span");
  name.className = "lobby-stage-name";
  name.textContent = occupant.name;
  const tags = document.createElement("span");
  tags.className = "lobby-stage-tags";
  tags.textContent = occupant.tags;
  const status = document.createElement("span");
  status.className = occupant.ready ? "lobby-stage-ready" : "lobby-stage-waiting";
  status.textContent = slotStatusText(occupant);
  label.replaceChildren(number, name, tags, status);
}

/** Teks status di bawah nama: terputus lebih penting daripada siap atau belum. */
function slotStatusText(occupant: LobbySlot): string {
  if (!occupant.connected) {
    return "terputus";
  }
  return occupant.ready ? "SIAP" : "belum siap";
}
