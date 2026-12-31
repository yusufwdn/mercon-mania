import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from "three";
import {
  FLAME_TICKS,
  FUSE_TICKS,
  SLIDE_TICKS_PER_TILE,
  THROW_FLIGHT_TICKS,
  THROWN_RANGE,
  TILE_UNITS,
  tileIndex,
  type BombState,
  type Direction,
  type EnvelopeState,
  type FlameState,
  type GameEvent,
  type GameState,
  type IncomingThrow,
  type PlayerState,
  type PowerUpState,
} from "@mercon-mania/game";
import type { CharacterLook } from "../character/look";
import { buildMap3d } from "./buildMap3d";
import { applyGosong, buildCharacter } from "./character/buildCharacter";
import { buildPocong } from "./character/buildPocong";
import {
  buildBomb,
  buildCabeRawit,
  buildFlame,
  buildPowerUp,
  POWER_UP_ICON_BOB,
  POWER_UP_ICON_HEIGHT,
  buildThrowMarker,
  throwMarkerMaterial,
  type BombModel,
  type PowerUpModel,
} from "./effects";
import { COLORS, PLAYER_COLORS } from "./palette";
import { disposeObjectTree } from "./dispose";
import { buildPlayerMarker, setMarkerCameraBlend } from "./playerMarker";
import { advanceCameraBlend, cameraAngleDeg, cameraBlendTarget, type CameraMode } from "./cameraMode";
import { buildSurroundings, type Surroundings } from "./surroundings/buildSurroundings";
import { SpectatorCrowd } from "./surroundings/SpectatorCrowd";
import { planSurroundings, streetRect } from "./surroundings/surroundingsPlan";
import { buildThemedSurroundings } from "./surroundings/buildThemedSurroundings";
import { HazardView, type SceneLighting } from "./hazards/HazardView";
import { buildEnvelopePile, type EnvelopePileModel } from "./envelopeModel";

/**
 * Posisi karakter sendiri dari prediksi gerak online (online/Predictor.ts): dua titik dan
 * seberapa jauh di antaranya. Dipakai draw() menggantikan posisi dari snapshot.
 */
export interface PredictedPlayer {
  before: PlayerState;
  after: PlayerState;
  alpha: number;
}

/**
 * Tampilan satu pemain di arena: baju pilihannya dan teks label di atas kepala.
 * Disusun main.ts (pemain keyboard: pilihan sendiri, bot: acak), urut sesuai id pemain.
 */
export interface PlayerAppearance {
  look: CharacterLook;
  label: string;
}

const FIELD_OF_VIEW_DEG = 35;

/** Berapa lama karakter gosong tetap terlihat sebelum menghilang dari arena. */
const GOSONG_VISIBLE_MS = 1500;
/** Kekuatan normal cahaya langit dan lampu utama (sebelum diredupkan mati lampu). */
const SKY_INTENSITY = 1.3;
const LAMP_INTENSITY = 2.2;

/** Tinggi puncak lengkungan mercon lemparan penonton, dalam satuan petak. */
const THROW_ARC_HEIGHT = 2.5;

/**
 * Satu lemparan penonton yang sedang terbang: penanda di petak tujuan, model mercon yang
 * terbang, dan titik awalnya (tangan penonton yang melempar).
 */
interface ThrowModel {
  marker: Mesh;
  projectile: BombModel;
  from: { x: number; y: number; z: number };
}

/** Lama animasi pocong muncul dari tanah. */
const POCONG_RISE_MS = 400;
/** Lama animasi tumpukan amplop muncul (membesar dengan sedikit memantul). */
const ENVELOPE_POP_MS = 250;
/** Lama satu kedipan pemain THR yang masih kebal: terlihat sekian ms, hilang sekian ms. */
const INVULNERABLE_BLINK_MS = 90;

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
 * Dibuat sekali dari main.ts. Pemanggil berurusan dengan: showMatch() saat ronde dimulai,
 * applyEvents() dan draw() setiap frame, resize() saat jendela berubah, dan start() untuk
 * memulai loop frame. Detail Three.js tidak bocor ke luar kelas ini.
 *
 * Dua cara tampilan mengikuti logic:
 * - Dari state (setiap frame): posisi pemain, mercon, api, dan power-up disamakan dengan
 *   state.
 * - Dari event (sekali jalan): kardus yang hancur dihapus saat event crateDestroyed datang.
 *
 * Kamera tetap (tidak mengikuti pemain) dan selalu memuat seluruh peta, sesuai
 * docs/design/game-design.md Bagian 4.1. Sudutnya mengikuti mode kamera (cameraMode.ts):
 * miring atau dari atas, diganti pemain lewat setCameraMode().
 */
export class GameView {
  private readonly container: HTMLElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene: Scene;
  private readonly camera: PerspectiveCamera;

  /** Peta dan karakter ronde saat ini. Di-dispose seluruhnya saat ronde diganti. */
  private matchRoot: Group | null = null;
  /**
   * Mercon, api, dan power-up. Dipisah dari matchRoot karena memakai geometri dan material bersama
   * (effects.ts) yang tidak boleh ikut di-dispose.
   */
  private readonly effectsRoot = new Group();

  private characters: Group[] = [];
  /** Cincin dan label per pemain, urut sama dengan characters. */
  private markers: Group[] = [];
  /** Model pocong per pemain, dibuat saat pemain itu pertama kali terlihat jadi pocong. */
  private pocongs: (Group | null)[] = [];
  /** Baju setiap pemain ronde ini, untuk warna kulit wajah pocong. */
  private looks: CharacterLook[] = [];
  /** Waktu (ms) saat setiap pocong pertama kali terlihat, untuk animasi muncul. */
  private readonly roseAtMs = new Map<number, number>();
  private crates = new Map<number, Mesh>();
  private readonly bombs = new Map<number, BombModel>();
  private readonly flames = new Map<number, Mesh>();
  /** Lemparan penonton yang sedang terbang, per id lemparan. */
  private readonly throws = new Map<number, ThrowModel>();
  /** Power-up per kunci "indeksPetak:jenis". */
  private readonly powerUps = new Map<string, PowerUpModel>();
  /** Tumpukan amplop THR per indeks petak, beserta waktu (ms) model itu dibuat. */
  private readonly envelopes = new Map<number, { model: EnvelopePileModel; bornMs: number }>();
  /** Waktu (ms) saat setiap pemain terlihat gosong, untuk menghilangkannya setelahnya. */
  private readonly burnedAtMs = new Map<number, number>();
  /** Kampung dan penonton di luar arena. Ikut matchRoot, jadi dilepas bersama ronde. */
  private surroundings: Surroundings | null = null;
  private crowd: SpectatorCrowd | null = null;
  /** Tampilan bahaya arena ronde ini. Ikut matchRoot, jadi dilepas bersama ronde. */
  private hazardView: HazardView | null = null;
  /** Cahaya langit dan lampu utama, diredupkan saat mati lampu (lihat lighting). */
  private skyLight: HemisphereLight | null = null;
  private lampLight: DirectionalLight | null = null;
  private readonly lighting: SceneLighting = {
    setDarkness: (amount) => this.setDarkness(amount),
  };
  /** Waktu frame terakhir, dipakai saat event datang (event tidak membawa waktu). */
  private lastFrameMs = 0;

  private mapWidth = 1;
  private mapHeight = 1;
  /** Mode kamera pilihan pemain, dan campuran sudut sekarang (0 = miring, 1 = atas). */
  private cameraMode: CameraMode = "tilted";
  private cameraBlend = 0;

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
    this.scene.add(this.effectsRoot);

    this.camera = new PerspectiveCamera(FIELD_OF_VIEW_DEG, 1, 0.1, 200);
    // Arah "atas" kamera dibuat -z (ke arah utara peta), bukan +y bawaan Three.js.
    // lookAt() menyusun orientasi kamera dari arah pandang dan arah atas ini. Dari posisi
    // tepat di atas peta, arah pandang (lurus ke bawah) sejajar dengan +y, jadi +y tidak
    // bisa dipakai sebagai patokan dan gambar jadi rusak. Untuk sudut miring, -z memberi
    // hasil yang sama persis dengan +y, jadi kamera miring tidak berubah.
    this.camera.up.set(0, 0, -1);
  }

  /** Mode kamera yang sedang dipilih. Dipakai main.ts untuk tombol V. */
  get currentCameraMode(): CameraMode {
    return this.cameraMode;
  }

  /**
   * Mengganti mode kamera. Dipanggil main.ts saat halaman dibuka (instant: langsung,
   * tanpa animasi) dan saat tombol V ditekan (berpindah halus di draw()).
   */
  setCameraMode(mode: CameraMode, instant = false): void {
    this.cameraMode = mode;
    if (instant) {
      this.cameraBlend = cameraBlendTarget(mode);
      this.fitCamera();
    }
  }

  /**
   * Membangun tampilan untuk ronde baru: peta, lalu satu karakter dan satu penanda per
   * pemain. Ronde lama dihapus dari scene dan memorinya dilepas.
   * Dipanggil dari main.ts saat ronde dimulai atau saat tombol R ditekan.
   * Input: state awal ronde, tampilan setiap pemain (urut id), dan seed ronde untuk
   * susunan kampung dan penonton (seed sama -> susunan sama). Melempar Error kalau ada
   * pemain tanpa tampilan.
   */
  showMatch(state: GameState, appearances: readonly PlayerAppearance[], roundSeed: number): void {
    if (this.matchRoot !== null) {
      this.scene.remove(this.matchRoot);
      disposeObjectTree(this.matchRoot);
    }
    this.clearEffects();
    this.burnedAtMs.clear();
    this.roseAtMs.clear();
    this.looks = appearances.map((appearance) => appearance.look);
    this.pocongs = state.players.map(() => null);

    const map3d = buildMap3d(state.map);
    this.crates = map3d.crates;
    this.characters = [];
    this.markers = [];
    for (const player of state.players) {
      const appearance = appearances[player.id];
      if (appearance === undefined) {
        throw new Error(`No appearance for player ${player.id}`);
      }
      const character = buildCharacter(appearance.look);
      const marker = buildPlayerMarker(PLAYER_COLORS[player.id] ?? 0xffffff, appearance.label);
      map3d.root.add(character, marker);
      this.characters.push(character);
      this.markers.push(marker);
    }
    this.addSurroundings(map3d.root, state, roundSeed);
    this.hazardView = new HazardView(state.map, state.hazard?.kind ?? null, this.lighting, this.characters);
    map3d.root.add(this.hazardView.root);
    this.scene.add(map3d.root);
    this.matchRoot = map3d.root;
    // Mercon, api, dan power-up memakai koordinat petak yang sama dengan peta.
    this.effectsRoot.position.copy(map3d.root.position);

    this.mapWidth = state.map.width;
    this.mapHeight = state.map.height;
    this.fitCamera();
  }

  /**
   * Menggeser sudut kamera menuju mode pilihan (lihat cameraMode.ts). Dipanggil di awal
   * draw() dengan waktu sejak frame sebelumnya. Tidak berbuat apa-apa kalau kamera sudah
   * di sudut tujuan, jadi tidak ada hitungan tambahan di frame biasa.
   */
  private moveCameraTowardMode(elapsedMs: number): void {
    const target = cameraBlendTarget(this.cameraMode);
    if (this.cameraBlend === target) {
      return;
    }
    this.cameraBlend = advanceCameraBlend(this.cameraBlend, target, elapsedMs);
    this.fitCamera();
  }

  /**
   * Menerapkan event sekali jalan dari logic. Dipanggil dari main.ts setiap frame,
   * sebelum draw(), dengan event dari MatchRunner.drainEvents().
   */
  applyEvents(events: readonly GameEvent[]): void {
    for (const event of events) {
      if (event.type === "crateDestroyed") {
        const index = tileIndex(this.mapWidth, event.tileX, event.tileY);
        this.crates.get(index)?.removeFromParent();
        this.crates.delete(index);
      }
    }
    this.crowd?.react(events, this.lastFrameMs);
    this.hazardView?.applyEvents(events, this.lastFrameMs);
  }

  /**
   * Menggambar satu frame.
   *
   * Dipanggil dari main.ts setiap frame, setelah MatchRunner memajukan game.
   * Input: state sebelum dan sesudah tick terakhir, alpha (0 sampai 1) untuk interpolasi,
   * waktu frame untuk animasi, dan (hanya mode online) posisi karakter sendiri dari
   * prediksi gerak. Karakter itu memakai before/after/alpha milik prediksi, bukan dari
   * state yang tertinggal 100 ms di belakang server.
   */
  draw(
    previous: GameState,
    current: GameState,
    alpha: number,
    timeMs: number,
    predicted: PredictedPlayer | null = null,
  ): void {
    this.moveCameraTowardMode(timeMs - this.lastFrameMs);
    this.lastFrameMs = timeMs;
    this.surroundings?.animate(timeMs);
    this.crowd?.animate(timeMs);
    current.players.forEach((player, index) => {
      if (player.status !== "burned" && this.burnedAtMs.has(player.id)) {
        // Hidup lagi setelah gosong (muncul kembali di mode THR): pakai karakter baru yang
        // belum dihitamkan.
        this.restoreCharacter(player.id);
      }
      const character = this.characters[index];
      const marker = this.markers[index];
      if (character === undefined || marker === undefined) {
        return;
      }
      if (player.status === "burned") {
        marker.visible = false;
        this.showBurned(player, character, timeMs);
        return;
      }
      const own = predicted !== null && predicted.after.id === player.id ? predicted : null;
      if (player.status === "pocong") {
        character.visible = false;
        const pocong = this.pocongFor(player, timeMs);
        const roseAt = this.roseAtMs.get(player.id) ?? timeMs;
        if (own !== null) {
          placePocong(pocong, own.before, own.after, own.alpha, timeMs, timeMs - roseAt);
        } else {
          placePocong(pocong, previous.players[index] ?? player, player, alpha, timeMs, timeMs - roseAt);
        }
        // Penanda muncul lagi supaya pemain tetap tahu pocong mana dirinya.
        marker.visible = true;
        marker.position.set(pocong.position.x, 0, pocong.position.z);
        return;
      }
      if (current.phase === "ended" && isCelebrating(current, player)) {
        celebrate(character, player, timeMs);
      } else if (own !== null) {
        placeCharacter(character, own.before, own.after, own.alpha, timeMs);
      } else {
        // Tanpa interpolasi dari tempat gosong ke titik muncul: mulai dari posisi sekarang.
        const earlier = previous.players[index];
        const before = earlier !== undefined && earlier.status === "alive" ? earlier : player;
        placeCharacter(character, before, player, current.phase === "ended" ? 1 : alpha, timeMs);
      }
      // Kebal setelah muncul kembali: karakter berkedip, penanda tetap terlihat.
      character.visible = player.invulnerableTicks === 0 || Math.floor(timeMs / INVULNERABLE_BLINK_MS) % 2 === 0;
      marker.visible = true;
      // Penanda mengikuti posisi karakter di lantai, tanpa ikut membal.
      marker.position.set(character.position.x, 0, character.position.z);
    });
    this.syncBombs(current.bombs, timeMs);
    this.syncFlames(current.flames, timeMs);
    this.syncPowerUps(current.powerUps, timeMs);
    this.syncEnvelopes(current.envelopes, timeMs);
    this.syncThrows(current.incomingThrows, previous.tick + alpha, timeMs);
    this.hazardView?.update(current, previous.tick + alpha, timeMs);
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
   * Menambahkan kampung (rumah, lampu hias) dan penonton ke Group peta. Koordinatnya
   * koordinat petak, sama seperti isi peta, jadi tidak perlu digeser lagi.
   */
  private addSurroundings(mapRoot: Group, state: GameState, roundSeed: number): void {
    const { width, height, id } = state.map;
    const plan = planSurroundings(width, height, roundSeed);
    const street = streetRect(width, height);
    // Setiap peta punya lingkungan sendiri (keputusan v0.4 8B). Gang Kampung: rumah.
    this.surroundings =
      id === "gangKampung"
        ? buildSurroundings(plan, street)
        : buildThemedSurroundings(id, plan, street, height, roundSeed);
    // Di Pinggir Kali, gang selatan jadi kali, jadi penonton sisi selatan tidak dipakai.
    const spectators =
      id === "pinggirKali" ? plan.spectators.filter((spectator) => spectator.side !== "south") : plan.spectators;
    this.crowd = new SpectatorCrowd(spectators);
    mapRoot.add(this.surroundings.root, this.crowd.root);
  }

  /**
   * Model pocong untuk pemain ini, dibuat dan dimasukkan ke Group ronde saat pertama kali
   * dibutuhkan. Ikut dilepas bersama ronde (matchRoot).
   */
  private pocongFor(player: PlayerState, timeMs: number): Group {
    const existing = this.pocongs[player.id];
    if (existing !== null && existing !== undefined) {
      return existing;
    }
    const pocong = buildPocong(this.looks[player.id]?.skin ?? 0);
    this.matchRoot?.add(pocong);
    this.pocongs[player.id] = pocong;
    this.roseAtMs.set(player.id, timeMs);
    return pocong;
  }

  /**
   * Mengganti karakter pemain `playerId` dengan karakter baru dari bajunya, setelah
   * karakter lama dihitamkan saat gosong. Dipanggil draw() di frame pertama pemain hidup
   * lagi. Array `characters` diubah di tempat, karena HazardView memegang array yang sama.
   */
  private restoreCharacter(playerId: number): void {
    const old = this.characters[playerId];
    const look = this.looks[playerId];
    if (old === undefined || look === undefined) {
      throw new Error(`Cannot restore character ${playerId}: it was never built`);
    }
    const fresh = buildCharacter(look);
    old.parent?.add(fresh);
    old.removeFromParent();
    disposeObjectTree(old);
    this.characters[playerId] = fresh;
    this.burnedAtMs.delete(playerId);
  }

  /**
   * Menampilkan pemain gosong: saat pertama terlihat, karakter dihitamkan dan diberi
   * rambut kribo. Setelah GOSONG_VISIBLE_MS, karakter disembunyikan.
   */
  private showBurned(player: PlayerState, character: Group, timeMs: number): void {
    const burnedAt = this.burnedAtMs.get(player.id);
    if (burnedAt === undefined) {
      this.burnedAtMs.set(player.id, timeMs);
      applyGosong(character);
      character.position.set(unitsToWorld(player.x), 0, unitsToWorld(player.y));
      character.rotation.y = FACING_ROTATION.down;
      character.scale.setScalar(1);
      return;
    }
    character.visible = timeMs - burnedAt < GOSONG_VISIBLE_MS;
  }

  /**
   * Menyamakan mercon di tampilan dengan mercon di state: membuat yang baru, menghapus
   * yang sudah meledak, dan menganimasikan yang ada. Mercon berdenyut makin cepat saat
   * sumbunya hampir habis, memberi tanda bahaya ke pemain.
   */
  private syncBombs(bombs: readonly BombState[], timeMs: number): void {
    const activeIds = new Set<number>();
    for (const bomb of bombs) {
      activeIds.add(bomb.id);
      let model = this.bombs.get(bomb.id);
      if (model === undefined) {
        model = bomb.kind === "cabeRawit" ? buildCabeRawit() : buildBomb(bomb.range, bomb.blastType, bomb.axis);
        this.effectsRoot.add(model.group);
        this.bombs.set(bomb.id, model);
      }
      placeBomb(model, bomb);
      const urgency = 1 - bomb.fuseTicks / FUSE_TICKS; // 0 baru ditaruh, 1 hampir meledak
      const pulse = Math.sin(timeMs * (0.008 + urgency * 0.03));
      model.group.scale.setScalar(1 + pulse * (0.05 + urgency * 0.07));
      model.spark.scale.setScalar(0.8 + Math.abs(Math.sin(timeMs * 0.05)) * 0.6);
    }
    for (const [id, model] of this.bombs) {
      if (!activeIds.has(id)) {
        model.group.removeFromParent();
        this.bombs.delete(id);
      }
    }
  }

  /**
   * Menyamakan api di tampilan dengan api di state. Api mengecil saat waktunya hampir
   * habis dan sedikit berkedip supaya terasa hidup.
   */
  private syncFlames(flames: readonly FlameState[], timeMs: number): void {
    const activeTiles = new Set<number>();
    for (const flame of flames) {
      const index = tileIndex(this.mapWidth, flame.tileX, flame.tileY);
      activeTiles.add(index);
      let mesh = this.flames.get(index);
      if (mesh === undefined) {
        mesh = buildFlame();
        mesh.position.x = flame.tileX;
        mesh.position.z = flame.tileY;
        this.effectsRoot.add(mesh);
        this.flames.set(index, mesh);
      }
      const life = flame.ticksLeft / FLAME_TICKS; // 1 baru muncul, mendekati 0 hampir padam
      const flicker = 1 + Math.sin(timeMs * 0.04 + index) * 0.08;
      mesh.scale.set((0.6 + life * 0.4) * flicker, life * flicker, (0.6 + life * 0.4) * flicker);
    }
    for (const [index, mesh] of this.flames) {
      if (!activeTiles.has(index)) {
        mesh.removeFromParent();
        this.flames.delete(index);
      }
    }
  }

  /**
   * Menyamakan lemparan penonton di tampilan dengan state. Lemparan baru: penonton
   * terdekat melempar, penanda muncul di petak tujuan. Setiap frame, mercon digambar di
   * sepanjang lengkungan dari tangan penonton ke petak tujuan, dengan kemajuan
   * p = waktu sejak dilempar / THROW_FLIGHT_TICKS (0 baru dilempar, 1 mendarat).
   * Tinggi = turun lurus dari tinggi tangan ke lantai + sin(pi x p) x THROW_ARC_HEIGHT.
   *
   * `nowTick` boleh pecahan (tick sebelumnya + alpha), supaya lengkungan mulus walau
   * logic hanya maju 60 kali per detik.
   */
  private syncThrows(incoming: readonly IncomingThrow[], nowTick: number, timeMs: number): void {
    const activeIds = new Set<number>();
    throwMarkerMaterial.opacity = 0.45 + Math.abs(Math.sin(timeMs * 0.012)) * 0.45;
    for (const throwing of incoming) {
      activeIds.add(throwing.id);
      let model = this.throws.get(throwing.id);
      if (model === undefined) {
        const from = this.crowd?.throwFrom(throwing.tileX, throwing.tileY, timeMs) ?? {
          x: throwing.tileX,
          y: 6,
          z: throwing.tileY - 4,
        };
        model = { marker: buildThrowMarker(), projectile: buildBomb(THROWN_RANGE), from };
        model.marker.position.set(throwing.tileX, model.marker.position.y, throwing.tileY);
        this.effectsRoot.add(model.marker, model.projectile.group);
        this.throws.set(throwing.id, model);
      }
      const thrownAt = throwing.landTick - THROW_FLIGHT_TICKS;
      const p = Math.min(1, Math.max(0, (nowTick - thrownAt) / THROW_FLIGHT_TICKS));
      const { from } = model;
      model.projectile.group.position.set(
        from.x + (throwing.tileX - from.x) * p,
        from.y * (1 - p) + Math.sin(Math.PI * p) * THROW_ARC_HEIGHT,
        from.z + (throwing.tileY - from.z) * p,
      );
      model.projectile.group.rotation.z = p * Math.PI * 3;
      model.marker.scale.setScalar(0.8 + p * 0.4);
    }
    for (const [id, model] of this.throws) {
      if (!activeIds.has(id)) {
        model.marker.removeFromParent();
        model.projectile.group.removeFromParent();
        this.throws.delete(id);
      }
    }
  }

  /**
   * Menyamakan power-up di tampilan dengan power-up yang tergeletak di state. Power-up
   * tersembunyi (hiddenPowerUps) sengaja tidak pernah dibaca di sini. Ikon melayang naik
   * turun dan berputar pelan; fase dibedakan per petak supaya tidak bergerak serempak.
   */
  private syncPowerUps(powerUps: readonly PowerUpState[], timeMs: number): void {
    const activeKeys = new Set<string>();
    for (const powerUp of powerUps) {
      const index = tileIndex(this.mapWidth, powerUp.tileX, powerUp.tileY);
      const key = `${index}:${powerUp.kind}`;
      activeKeys.add(key);
      let model = this.powerUps.get(key);
      if (model === undefined) {
        model = buildPowerUp(powerUp.kind);
        model.group.position.set(powerUp.tileX, 0, powerUp.tileY);
        this.effectsRoot.add(model.group);
        this.powerUps.set(key, model);
      }
      model.icon.rotation.y = timeMs * 0.002 + index;
      model.icon.position.y = POWER_UP_ICON_HEIGHT + Math.sin(timeMs * 0.004 + index) * POWER_UP_ICON_BOB;
    }
    for (const [key, model] of this.powerUps) {
      if (!activeKeys.has(key)) {
        model.group.removeFromParent();
        this.powerUps.delete(key);
      }
    }
  }

  /**
   * Menyamakan tumpukan amplop THR dengan state. Tumpukan yang isinya berubah (bertambah
   * dari amplop tumpahan) dibuat ulang. Tumpukan baru muncul dengan animasi membesar.
   */
  private syncEnvelopes(envelopes: readonly EnvelopeState[], timeMs: number): void {
    const active = new Set<number>();
    for (const envelope of envelopes) {
      const index = tileIndex(this.mapWidth, envelope.tileX, envelope.tileY);
      active.add(index);
      let entry = this.envelopes.get(index);
      if (entry !== undefined && entry.model.amount !== envelope.amount) {
        entry.model.group.removeFromParent();
        entry = undefined;
      }
      if (entry === undefined) {
        const model = buildEnvelopePile(envelope.amount);
        model.group.position.set(envelope.tileX, 0, envelope.tileY);
        this.effectsRoot.add(model.group);
        entry = { model, bornMs: timeMs };
        this.envelopes.set(index, entry);
      }
      const { stack, group } = entry.model;
      stack.rotation.y = timeMs * 0.0015 + index;
      stack.position.y = 0.3 + Math.sin(timeMs * 0.004 + index) * 0.04;
      group.scale.setScalar(popScale((timeMs - entry.bornMs) / ENVELOPE_POP_MS));
    }
    for (const [index, entry] of this.envelopes) {
      if (!active.has(index)) {
        entry.model.group.removeFromParent();
        this.envelopes.delete(index);
      }
    }
  }

  /** Menghapus semua efek dari tampilan (tanpa dispose, lihat effectsRoot). */
  private clearEffects(): void {
    this.effectsRoot.clear();
    this.throws.clear();
    this.bombs.clear();
    this.flames.clear();
    this.powerUps.clear();
    this.envelopes.clear();
  }

  /**
   * Cahaya malam takbiran: cahaya langit hangat yang lembut, ditambah satu cahaya arah
   * (seperti lampu jalan besar) yang menjatuhkan bayangan.
   */
  private addLights(): void {
    this.skyLight = new HemisphereLight(0xffe9c4, 0x2a1c30, SKY_INTENSITY);
    this.scene.add(this.skyLight);

    const lamp = new DirectionalLight(0xffd9a0, LAMP_INTENSITY);
    this.lampLight = lamp;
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

  /**
   * Meredupkan cahaya langit dan lampu utama untuk mati lampu. 0 = terang biasa,
   * 1 = gelap penuh. Tidak sampai benar-benar hitam (sisa 6 dan 3 persen), supaya tembok
   * dan kardus masih samar terlihat. Dipanggil HazardView lewat `lighting`.
   */
  private setDarkness(amount: number): void {
    if (this.skyLight !== null) {
      this.skyLight.intensity = SKY_INTENSITY * (1 - 0.94 * amount);
    }
    if (this.lampLight !== null) {
      this.lampLight.intensity = LAMP_INTENSITY * (1 - 0.97 * amount);
    }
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
   * Menempatkan kamera pada sudut dari mode kamera (cameraAngleDeg) dan jarak yang membuat
   * seluruh peta masuk layar, lalu menyesuaikan label pemain dengan sudut itu. Jarak dihitung dua kali, untuk lebar peta dan untuk kedalaman peta,
   * lalu diambil yang terjauh. Contoh: layar sempit (rasio kecil) membuat jarak untuk
   * lebar lebih besar, jadi kamera mundur.
   */
  private fitCamera(): void {
    const angle = (cameraAngleDeg(this.cameraBlend) * Math.PI) / 180;
    const halfFov = (FIELD_OF_VIEW_DEG * Math.PI) / 360;
    const halfWidth = this.mapWidth / 2 + 0.5;
    const halfDepth = this.mapHeight / 2 + 0.5;

    const distanceForWidth = halfWidth / (Math.tan(halfFov) * this.camera.aspect);
    const distanceForDepth = (halfDepth * Math.sin(angle) + 1) / Math.tan(halfFov);
    const distance = Math.max(distanceForWidth, distanceForDepth) * 1.05;

    this.camera.position.set(0, Math.sin(angle) * distance, Math.cos(angle) * distance);
    this.camera.lookAt(0, 0, 0);
    for (const marker of this.markers) {
      setMarkerCameraBlend(marker, this.cameraBlend);
    }
  }
}

/**
 * Mengatur posisi, arah hadap, dan animasi satu karakter yang masih hidup.
 *
 * Posisi = previous + (current - previous) * alpha, lalu diubah dari unit logic ke unit
 * dunia 3D. Saat berjalan, karakter membal cepat dan sedikit memipih setiap mendarat
 * (squash and stretch). Saat diam, karakter hanya "bernapas" pelan. Fase dibedakan per
 * pemain supaya karakter yang diam tidak bergerak serempak.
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
 * Animasi pemain yang masih hidup setelah ronde selesai: menghadap kamera dan melompat
 * tinggi di tempat. Untuk pemenang, dan untuk semua yang bertahan saat waktu habis.
 */
/**
 * Menaruh model mercon di petaknya. Mercon yang meluncur sudah pindah ke petak baru di
 * logic, tapi di layar digambar tertinggal: mulai dari petak sebelumnya, lalu menyusul
 * sampai tepat di petak baru saat slideTicks habis. Contoh: meluncur ke kanan, slideTicks
 * 6 dari 6 -> digambar 1 petak di kiri; slideTicks 3 -> setengah petak di kiri.
 */
function placeBomb(model: BombModel, bomb: BombState): void {
  const lag = bomb.slide === null ? 0 : bomb.slideTicks / SLIDE_TICKS_PER_TILE;
  const step = bomb.slide === null ? { x: 0, y: 0 } : SLIDE_STEP[bomb.slide];
  model.group.position.set(bomb.tileX - step.x * lag, 0, bomb.tileY - step.y * lag);
}

/** Langkah satu petak per arah, untuk menggambar mercon yang meluncur. */
const SLIDE_STEP: Record<Direction, { x: number; y: number }> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/**
 * Mengatur posisi dan animasi pocong.
 *
 * Pocong tidak berjalan, tapi melompat dengan kaki terikat: saat bergerak, badan naik
 * turun tinggi dan cepat (setengah gelombang sinus) dan sedikit memipih saat mendarat.
 * Saat diam, pocong bergoyang pelan ke kiri dan kanan. Selama POCONG_RISE_MS pertama,
 * pocong membesar dari tanah (efek bangkit).
 *
 * Input: state pemain sebelum dan sesudah tick (untuk interpolasi), alpha, waktu frame,
 * dan berapa ms sejak pocong pertama terlihat.
 */
function placePocong(
  pocong: Group,
  before: PlayerState,
  after: PlayerState,
  alpha: number,
  timeMs: number,
  sinceRiseMs: number,
): void {
  const x = before.x + (after.x - before.x) * alpha;
  const y = before.y + (after.y - before.y) * alpha;
  const isMoving = before.x !== after.x || before.y !== after.y;

  const phase = timeMs * 0.012 + after.id * 0.7;
  const hop = Math.abs(Math.sin(phase));
  const height = isMoving ? hop * 0.28 : 0;
  const squash = isMoving ? (1 - hop) ** 4 : 0;
  const rise = Math.min(1, sinceRiseMs / POCONG_RISE_MS);

  pocong.position.set(unitsToWorld(x), height - (1 - rise) * 0.6, unitsToWorld(y));
  pocong.rotation.y = FACING_ROTATION[after.facing];
  pocong.rotation.z = isMoving ? 0 : Math.sin(timeMs * 0.003 + after.id) * 0.06;
  const grow = 0.3 + rise * 0.7;
  pocong.scale.set(grow * (1 + squash * 0.12), grow * (1 - squash * 0.15), grow * (1 + squash * 0.12));
}

/**
 * Siapa yang merayakan setelah ronde selesai. Mode THR: pemegang amplop terbanyak (kalau
 * ada yang punya amplop). Bertahan Hidup: semua yang masih hidup.
 */
function isCelebrating(state: GameState, player: PlayerState): boolean {
  const result = state.result;
  if (result?.reason === "mostEnvelopes") {
    return player.envelopes > 0 && result.leaderIds.includes(player.id);
  }
  return true;
}

/**
 * Skala animasi muncul: dari 0 membesar sampai sedikit lewat 1, lalu kembali ke 1.
 * `progress` 0 = baru muncul, 1 = selesai. Contoh: 0,5 -> 0,85; 0,8 -> 1,08; 1 -> 1.
 */
function popScale(progress: number): number {
  if (progress >= 1) {
    return 1;
  }
  const t = Math.max(0, progress);
  return t < 0.7 ? (t / 0.7) * 1.1 : 1.1 - ((t - 0.7) / 0.3) * 0.1;
}

function celebrate(character: Group, player: PlayerState, timeMs: number): void {
  const jump = Math.abs(Math.sin(timeMs * 0.008 + player.id));
  character.position.set(unitsToWorld(player.x), jump * 0.35, unitsToWorld(player.y));
  character.rotation.y = FACING_ROTATION.down;
  character.scale.setScalar(1);
}

/**
 * Mengubah posisi logic (unit, 1 petak = 1200, titik tengah petak n = n * 1200 + 600)
 * menjadi posisi dunia 3D di dalam Group peta (titik tengah petak n = n).
 * Contoh: 1800 (tengah petak 1) -> 1800 / 1200 - 0,5 = 1.
 */
function unitsToWorld(units: number): number {
  return units / TILE_UNITS - 0.5;
}
