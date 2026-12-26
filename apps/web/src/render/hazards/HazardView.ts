import { Group, type Mesh, type MeshBasicMaterial, type MeshStandardMaterial, type PointLight } from "three";
import {
  hazardPhase,
  isAlive,
  MOTORCADE_TICKS_PER_TILE,
  tideLevel,
  type GameEvent,
  type GameMap,
  type GameState,
  type HazardKind,
} from "@mercon-mania/game";
import {
  buildFizzlePuff,
  buildMotorcadeBike,
  buildPlayerGlow,
  buildTideWater,
  buildTorch,
  buildWarningStripe,
  type TorchModel,
  type WaterModel,
} from "./hazardModels";
import { blackoutDarkness, MOTORCADE_BIKES, motorcadeBikeColumn, wallJumpHeight } from "./hazardTimeline";

/** Cahaya scene yang diredupkan saat mati lampu. Dimiliki GameView. */
export interface SceneLighting {
  /** 0 = terang biasa, 1 = gelap penuh. */
  setDarkness(amount: number): void;
}

/** Lama kepulan asap mercon melempem. */
const PUFF_MS = 700;
/** Tinggi air pasang saat peringatan, dalam baris: genangan tipis yang beriak. */
const TIDE_WARNING_LEVEL = 0.2;

/** Satu kepulan asap yang sedang memudar. */
interface Puff {
  mesh: Mesh;
  bornMs: number;
}

/**
 * Tampilan bahaya arena untuk satu ronde (logic-nya di packages/game/src/hazards.ts).
 *
 * Dibuat GameView.showMatch() sesuai jenis bahaya peta, root-nya dimasukkan ke Group
 * peta (koordinat petak), jadi ikut dilepas saat ronde diganti. Setiap frame GameView
 * memanggil update(); setiap ada event, applyEvents().
 *
 * - motorcade: garis merah berkedip di baris yang akan dilewati, lalu tiga motor
 *   melaju dan melompati tembok tepi. Apinya digambar GameView sebagai api biasa.
 * - blackout: cahaya scene diredupkan; lampu kecil mengikuti setiap pemain hidup, dan
 *   empat obor di pojok arena menyala lebih terang.
 * - tide: permukaan air naik dari baris bawah, dan kepulan asap saat mercon melempem.
 */
export class HazardView {
  readonly root = new Group();
  private readonly kind: HazardKind | null;
  private readonly map: GameMap;
  private readonly lighting: SceneLighting;
  private readonly characters: readonly Group[];

  private readonly bikes: Group[] = [];
  private stripe: Mesh | null = null;
  private readonly torches: TorchModel[] = [];
  private readonly glows: PointLight[] = [];
  private water: WaterModel | null = null;
  private readonly puffs: Puff[] = [];

  /**
   * Input: peta, jenis bahaya ronde ini (null kalau bahaya dimatikan), cahaya scene, dan
   * model karakter (urut id pemain) untuk lampu yang mengikuti pemain.
   */
  constructor(map: GameMap, kind: HazardKind | null, lighting: SceneLighting, characters: readonly Group[]) {
    this.map = map;
    this.kind = kind;
    this.lighting = lighting;
    this.characters = characters;
    lighting.setDarkness(0);
    if (kind === "motorcade") {
      this.buildMotorcade();
    } else if (kind === "blackout") {
      this.buildBlackout();
    } else if (kind === "tide") {
      this.water = buildTideWater(map.width - 2 + 0.2);
      this.water.root.visible = false;
      this.root.add(this.water.root);
    }
  }

  /** Efek sekali jalan dari event: kepulan asap untuk mercon yang melempem. */
  applyEvents(events: readonly GameEvent[], timeMs: number): void {
    for (const event of events) {
      if (event.type === "bombFizzled") {
        const mesh = buildFizzlePuff();
        mesh.position.set(event.tileX, 0.3, event.tileY);
        this.root.add(mesh);
        this.puffs.push({ mesh, bornMs: timeMs });
      }
    }
  }

  /**
   * Menyamakan tampilan dengan state. `tick` boleh pecahan (tick sebelumnya + alpha),
   * supaya motor dan air bergerak halus di antara dua tick.
   */
  update(state: GameState, tick: number, timeMs: number): void {
    if (this.kind === "motorcade") {
      this.updateMotorcade(state, tick, timeMs);
    } else if (this.kind === "blackout") {
      this.updateBlackout(state, tick, timeMs);
    } else if (this.kind === "tide") {
      this.updateTide(state, tick, timeMs);
    }
    this.updatePuffs(timeMs);
  }

  private buildMotorcade(): void {
    this.stripe = buildWarningStripe(this.map.width - 2);
    this.stripe.visible = false;
    this.root.add(this.stripe);
    for (let index = 0; index < MOTORCADE_BIKES; index++) {
      const bike = buildMotorcadeBike(index);
      bike.visible = false;
      this.bikes.push(bike);
      this.root.add(bike);
    }
  }

  /**
   * Garis peringatan berkedip cepat selama peringatan, lalu lebih tenang selama motor
   * melintas. Setiap motor ditempatkan di kolomnya, melompat saat melewati tembok tepi,
   * dan sedikit membal seperti melaju di jalan kampung.
   */
  private updateMotorcade(state: GameState, tick: number, timeMs: number): void {
    const occurrence = state.hazard?.current ?? null;
    const phase = hazardPhase(state.hazard, Math.floor(tick));
    if (this.stripe !== null) {
      this.stripe.visible = occurrence !== null;
      if (occurrence !== null) {
        this.stripe.position.set((this.map.width - 1) / 2, 0.02, occurrence.row);
        const material = this.stripe.material as MeshBasicMaterial;
        material.opacity = phase === "warning" ? 0.25 + 0.25 * Math.abs(Math.sin(timeMs * 0.012)) : 0.18;
      }
    }
    this.bikes.forEach((bike, index) => {
      const column =
        occurrence === null
          ? null
          : motorcadeBikeColumn(occurrence, this.map.width, tick, MOTORCADE_TICKS_PER_TILE, index);
      bike.visible = column !== null && occurrence !== null;
      if (column === null || occurrence === null) {
        return;
      }
      const bounce = Math.abs(Math.sin(timeMs * 0.03 + index)) * 0.04;
      bike.position.set(column, wallJumpHeight(column, this.map.width) + bounce, occurrence.row);
      bike.rotation.y = occurrence.direction > 0 ? 0 : Math.PI;
    });
  }

  /** Empat obor di atas pojok tembok tepi, dan satu lampu kecil untuk setiap pemain. */
  private buildBlackout(): void {
    const corners: [number, number][] = [
      [0, 0],
      [this.map.width - 1, 0],
      [0, this.map.height - 1],
      [this.map.width - 1, this.map.height - 1],
    ];
    for (const [x, z] of corners) {
      const torch = buildTorch();
      torch.root.position.set(x, 0.6, z);
      this.torches.push(torch);
      this.root.add(torch.root);
    }
    for (let index = 0; index < this.characters.length; index++) {
      const glow = buildPlayerGlow();
      this.glows.push(glow);
      this.root.add(glow);
    }
  }

  /**
   * Meredupkan cahaya scene sesuai tingkat gelap, lalu menerangkan obor dan lampu pemain
   * sebanding dengan gelapnya. Lampu pemain hanya untuk pemain hidup: pocong dan yang
   * gosong ikut tenggelam dalam gelap.
   */
  private updateBlackout(state: GameState, tick: number, timeMs: number): void {
    const darkness = blackoutDarkness(state.hazard, tick, timeMs, this.map.width);
    this.lighting.setDarkness(darkness);
    this.torches.forEach((torch, index) => {
      const flicker = 0.85 + 0.15 * Math.sin(timeMs * 0.02 + index * 1.7);
      torch.light.intensity = (0.4 + 5 * darkness) * flicker;
      torch.flame.scale.setScalar(flicker);
    });
    this.glows.forEach((glow, index) => {
      const character = this.characters[index];
      const player = state.players[index];
      const lit = character !== undefined && player !== undefined && isAlive(player);
      glow.intensity = lit ? 4 * darkness : 0;
      if (character !== undefined) {
        glow.position.set(character.position.x, 1.3, character.position.z);
      }
    });
  }

  /**
   * Permukaan air: tepi bawahnya tetap di tembok bawah, tepi atasnya naik sesuai
   * tideLevel(). Saat peringatan, genangan tipis beriak di baris paling bawah.
   */
  private updateTide(state: GameState, tick: number, timeMs: number): void {
    const water = this.water;
    if (water === null) {
      return;
    }
    const phase = hazardPhase(state.hazard, Math.floor(tick));
    const ripple = Math.sin(timeMs * 0.006) * 0.05;
    const level = phase === "warning" ? TIDE_WARNING_LEVEL + ripple : tideLevel(state.hazard, tick);
    water.root.visible = level > 0.01;
    if (!water.root.visible) {
      return;
    }
    // Tepi bawah air = tepi atas tembok bawah = baris (height - 2) + 0,5.
    const bottomEdge = this.map.height - 1.5;
    water.surface.scale.set(1, level, 1);
    water.surface.position.set(0, 0, -level / 2);
    water.foam.position.set(0, 0.005, -level);
    water.root.position.set((this.map.width - 1) / 2, 0.07 + Math.sin(timeMs * 0.004) * 0.015, bottomEdge);
    water.surfaceMaterial.opacity = 0.68 + Math.sin(timeMs * 0.003) * 0.04;
  }

  /** Kepulan asap membesar dan memudar, lalu dibuang beserta materialnya. */
  private updatePuffs(timeMs: number): void {
    for (let index = this.puffs.length - 1; index >= 0; index--) {
      const puff = this.puffs[index];
      if (puff === undefined) {
        continue;
      }
      const progress = (timeMs - puff.bornMs) / PUFF_MS;
      const material = puff.mesh.material as MeshStandardMaterial;
      if (progress >= 1) {
        puff.mesh.removeFromParent();
        puff.mesh.geometry.dispose();
        material.dispose();
        this.puffs.splice(index, 1);
        continue;
      }
      puff.mesh.scale.setScalar(1 + progress * 1.5);
      puff.mesh.position.y = 0.3 + progress * 0.5;
      material.opacity = 0.7 * (1 - progress);
    }
  }
}
