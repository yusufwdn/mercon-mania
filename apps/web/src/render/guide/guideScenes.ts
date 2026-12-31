import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import {
  BLAST_POWER_UPS,
  CABE_RAWIT_RANGE,
  computeBlastArea,
  POWER_UP_KINDS,
  THROWN_RANGE,
  type BlastAxis,
  type BlastType,
  type GameMap,
  type PowerUpKind,
  type TileKind,
} from "@mercon-mania/game";
import { defaultLook, type CharacterLook } from "../../character/look";
import { BOMB_TIERS, bombTier, type BombTier } from "../bombTiers";
import { applyGosong, buildCharacter } from "../character/buildCharacter";
import { buildPocong } from "../character/buildPocong";
import {
  buildBomb,
  buildCabeRawit,
  buildFlame,
  buildPowerUp,
  buildThrowMarker,
  POWER_UP_ICON_BOB,
  POWER_UP_ICON_HEIGHT,
  type BombModel,
  type PowerUpModel,
} from "../effects";
import { buildEnvelopePile, MAX_DRAWN_ENVELOPES, type EnvelopePileModel } from "../envelopeModel";
import { buildMotorcadeBike, buildWarningStripe } from "../hazards/hazardModels";
import { COLORS } from "../palette";

// Adegan pendek yang berulang untuk setiap halaman Cara main. Semua model diambil dari
// pembuat model yang sama dengan arena (karakter, mercon, power-up, pocong, motor), jadi
// yang terlihat di Cara main persis sama dengan yang ada di permainan.
//
// Koordinat sama dengan arena: 1 unit = 1 petak, x ke kanan, z ke arah kamera. Lantai
// panggung 7 x 5 petak dengan petak tengah di (0, 0), jadi x -3..3 dan z -2..2.

/** Halaman Cara main yang punya adegan. Urutannya mengikuti urutan halaman. */
export type GuideSceneId =
  | "goal"
  | "mode"
  | "controls"
  | "powerUps"
  | "blastTypes"
  | "bombs"
  | "pocong"
  | "throws"
  | "hazards"
  | "champion";

/**
 * Satu adegan: kumpulan model dan fungsi animasinya.
 * update() dipanggil GuideStage setiap frame dengan waktu dalam detik sejak halaman
 * dibuka; adegan sendiri yang mengulang dirinya (waktu dimodulo panjang adegan).
 */
export interface GuideScene {
  readonly root: Group;
  update(seconds: number): void;
}

/** Satu titik jalur gerak: pada detik ke-`t` (sejak awal adegan) karakter ada di (x, z). */
type PathKey = readonly [t: number, x: number, z: number];

/** Lama api setelah mercon meledak, sama dengan kesan di arena (sekitar setengah detik). */
const FLAME_SECONDS = 0.6;
/**
 * Pembesaran model di halaman yang memajang benda kecil (power-up dan mercon), supaya
 * detailnya terlihat. Di arena benda ini kecil karena dilihat bersama seluruh peta.
 */
const SHOWCASE_SCALE = 1.7;
/** Lompatan kecil karakter saat berjalan, dan berapa kali per detik. */
const WALK_BOB_HEIGHT = 0.06;
const WALK_BOBS_PER_SEC = 4;

const crateGeometry = new BoxGeometry(0.82, 0.6, 0.82);
const podiumGeometry = new BoxGeometry(0.9, 1, 0.9);

/**
 * Membuat adegan untuk satu halaman. `look` = baju pemain (P1), supaya karakter di
 * Cara main adalah karakter pemain sendiri. Dipanggil GuideStage saat halaman berganti.
 */
export function buildGuideScene(id: GuideSceneId, look: CharacterLook): GuideScene {
  switch (id) {
    case "goal":
      return goalScene(look);
    case "mode":
      return modeScene(look);
    case "controls":
      return controlsScene(look);
    case "powerUps":
      return powerUpsScene();
    case "blastTypes":
      return blastTypesScene();
    case "bombs":
      return bombsScene();
    case "pocong":
      return pocongScene(look);
    case "throws":
      return throwsScene(look);
    case "hazards":
      return hazardsScene(look);
    case "champion":
      return championScene(look);
  }
}

/**
 * Tujuan: karakter menaruh mercon di samping kardus, menghindar ke samping (keluar dari
 * garis ledakan), mercon meledak, kardus hancur, dan power-up muncul dari dalamnya.
 */
function goalScene(look: CharacterLook): GuideScene {
  const period = 4.6;
  const root = new Group();
  const hero = addCharacter(root, look);
  const crate = addCrate(root, 1, 0);
  addCrate(root, 2, 1);
  const bomb = addBomb(root, 2, 0, 0);
  const flames = addFlames(root, crossTiles(0, 0, 2, [{ x: 1, z: 0 }]));
  const prize = addPowerUp(root, "range", 1, 0);
  const walk: PathKey[] = [
    [0, 0, 0],
    [0.5, 0, 0],
    [1.0, -1, 0],
    [1.4, -1, -1],
  ];
  return {
    root,
    update(seconds) {
      const t = seconds % period;
      moveAlongPath(hero, walk, t);
      const exploded = t >= 2.8;
      showBomb(bomb, t >= 0.3 && !exploded, seconds, (t - 0.3) / 2.5);
      flames.visible = exploded && t < 2.8 + FLAME_SECONDS;
      crate.visible = !exploded;
      prize.group.visible = t >= 3.0;
      spinPowerUp(prize, seconds, 0);
    },
  };
}

/**
 * Mode: kiri Bertahan Hidup (satu bertahan, yang lain gosong), kanan THR (tumpukan amplop
 * yang terus bertambah di depan karakter).
 */
function modeScene(look: CharacterLook): GuideScene {
  const root = new Group();
  const winner = addCharacter(root, look);
  winner.position.set(-2, 0, 0);
  const loser = addCharacter(root, defaultLook(1));
  loser.position.set(-1, 0, 0.4);
  applyGosong(loser);
  const collector = addCharacter(root, defaultLook(2));
  collector.position.set(1, 0, 0);
  collector.rotation.y = Math.PI / 2;
  let pile: EnvelopePileModel | null = null;
  return {
    root,
    update(seconds) {
      winner.position.y = hop(seconds, 2.2, 0.18);
      const amount = 1 + (Math.floor(seconds / 0.8) % MAX_DRAWN_ENVELOPES);
      if (pile === null || pile.amount !== amount) {
        if (pile !== null) {
          root.remove(pile.group);
        }
        pile = buildEnvelopePile(amount);
        pile.group.position.set(2, 0, 0);
        root.add(pile.group);
      }
      pile.stack.rotation.y = seconds * 1.2;
    },
  };
}

/** Tombol: karakter berjalan ke kanan, menaruh mercon, lalu lari kembali ke kiri sebelum meledak. */
function controlsScene(look: CharacterLook): GuideScene {
  const period = 5.2;
  const root = new Group();
  const hero = addCharacter(root, look);
  const bomb = addBomb(root, 2, 1, 0);
  const flames = addFlames(root, crossTiles(1, 0, 2, []));
  const walk: PathKey[] = [
    [0, -2, 0],
    [0.4, -2, 0],
    [1.6, 1, 0],
    [1.9, 1, 0],
    [3.1, -2, 0],
  ];
  return {
    root,
    update(seconds) {
      const t = seconds % period;
      moveAlongPath(hero, walk, t);
      const exploded = t >= 4.1;
      showBomb(bomb, t >= 1.7 && !exploded, seconds, (t - 1.7) / 2.4);
      flames.visible = exploded && t < 4.1 + FLAME_SECONDS;
    },
  };
}

/**
 * Power-up statistik (bukan jenis mercon), dipajang di halaman Power-up. Jenis mercon
 * punya halaman sendiri (blastTypesScene).
 */
export const STAT_POWER_UPS: readonly PowerUpKind[] = POWER_UP_KINDS.filter((kind) => BLAST_POWER_UPS[kind] === undefined);

/** Power-up: keempat power-up statistik berjejer, melayang dan berputar seperti di arena. */
function powerUpsScene(): GuideScene {
  const root = new Group();
  const items = STAT_POWER_UPS.map((kind, index) => {
    const item = addPowerUp(root, kind, (index - 1.5) * 1.5, 0);
    item.group.scale.setScalar(SHOWCASE_SCALE);
    return item;
  });
  return {
    root,
    update(seconds) {
      items.forEach((item, index) => spinPowerUp(item, seconds, index));
    },
  };
}

/**
 * Satu contoh di adegan jenis mercon: bentuk, sumbu, serta tiang dan kardus di panggung
 * (koordinat panggung, petak tengah di (0, 0)).
 */
interface BlastDemo {
  powerUp: PowerUpKind;
  blastType: BlastType;
  axis: BlastAxis;
  walls: readonly { x: number; z: number }[];
  crates: readonly { x: number; z: number }[];
}

/**
 * Tiga contoh yang bergantian, semuanya jangkauan 2 dari petak tengah:
 * - roket: garis 4 petak ke kiri dan kanan (terpotong tepi panggung di 3).
 * - kincir: empat tiang di sekeliling, api melompatinya ke empat diagonal.
 * - tembus: tiga kardus di sekeliling, api menembusnya.
 */
const BLAST_DEMOS: readonly BlastDemo[] = [
  { powerUp: "roket", blastType: "roket", axis: "horizontal", walls: [], crates: [] },
  {
    powerUp: "kincir",
    blastType: "kincir",
    axis: "horizontal",
    walls: [
      { x: -1, z: -1 },
      { x: 1, z: -1 },
      { x: -1, z: 1 },
      { x: 1, z: 1 },
    ],
    crates: [],
  },
  {
    powerUp: "tembus",
    blastType: "tembus",
    axis: "horizontal",
    walls: [],
    crates: [
      { x: 1, z: 0 },
      { x: -1, z: 0 },
      { x: 0, z: 1 },
    ],
  },
];

/** Lama satu contoh, dan detik mercon meledak di dalamnya. */
const BLAST_DEMO_SECONDS = 3.2;
const BLAST_DEMO_EXPLODE_AT = 2;

const demoWallMaterial = new MeshStandardMaterial({ color: COLORS.pillarBrick, roughness: 0.9 });
const demoWallGeometry = new BoxGeometry(0.9, 0.8, 0.9);

/**
 * Jenis mercon: roket, kincir, dan tembus bergantian ditaruh di tengah panggung lalu
 * meledak. Power-up jenis itu melayang di pojok kiri belakang panggung.
 * Petak apinya dihitung computeBlastArea dari game (bukan salinan aturan), jadi
 * yang terlihat di sini pasti sama dengan di arena.
 */
function blastTypesScene(): GuideScene {
  const root = new Group();
  const demos = BLAST_DEMOS.map((demo) => buildBlastDemo(root, demo));
  return {
    root,
    update(seconds) {
      const slot = Math.floor(seconds / BLAST_DEMO_SECONDS) % demos.length;
      const t = seconds % BLAST_DEMO_SECONDS;
      const exploded = t >= BLAST_DEMO_EXPLODE_AT;
      demos.forEach((demo, index) => {
        const active = index === slot;
        demo.group.visible = active;
        showBomb(demo.bomb, active && !exploded, seconds, t / BLAST_DEMO_EXPLODE_AT);
        demo.flames.visible = active && exploded && t < BLAST_DEMO_EXPLODE_AT + FLAME_SECONDS;
        demo.crates.forEach((crate) => {
          crate.visible = !exploded;
        });
        spinPowerUp(demo.powerUp, seconds, index);
      });
    },
  };
}

/** Model satu contoh jenis mercon. Dipanggil sekali per contoh dari blastTypesScene. */
function buildBlastDemo(
  root: Group,
  demo: BlastDemo,
): { group: Group; bomb: BombModel; flames: Group; crates: Mesh[]; powerUp: PowerUpModel } {
  const group = new Group();
  root.add(group);
  for (const wall of demo.walls) {
    const block = new Mesh(demoWallGeometry, demoWallMaterial);
    block.position.set(wall.x, 0.4, wall.z);
    group.add(block);
  }
  const crates = demo.crates.map((crate) => addCrate(group, crate.x, crate.z));
  const bomb = buildBomb(2, demo.blastType, demo.axis);
  group.add(bomb.group);

  const map = stageMap(demo);
  const area = computeBlastArea(map, {
    id: 0,
    ownerId: 0,
    kind: "mercon",
    tileX: STAGE_OFFSET_X,
    tileY: STAGE_OFFSET_Z,
    fuseTicks: 0,
    range: 2,
    blastType: demo.blastType,
    axis: demo.axis,
    slide: null,
    slideTicks: 0,
  });
  const tiles = area.flameTiles.map((tile) => ({ x: tile.x - STAGE_OFFSET_X, z: tile.y - STAGE_OFFSET_Z }));
  const flames = addFlames(group, tiles);
  const powerUp = addPowerUp(group, demo.powerUp, -3, -2);
  return { group, bomb, flames, crates, powerUp };
}

/** Geser dari koordinat panggung (-3..3, -2..2) ke petak peta kecil 9 x 7 berpagar. */
const STAGE_OFFSET_X = 4;
const STAGE_OFFSET_Z = 3;

/**
 * Peta game seukuran panggung plus pagar: 9 x 7 petak, pagar di pinggir, dinding dan
 * kardus dari contoh. Dipakai supaya computeBlastArea bisa menghitung api contoh itu.
 */
function stageMap(demo: BlastDemo): GameMap {
  const width = 9;
  const height = 7;
  const tiles: TileKind[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const stage = { x: x - STAGE_OFFSET_X, z: y - STAGE_OFFSET_Z };
      const border = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      const isWall = border || demo.walls.some((wall) => wall.x === stage.x && wall.z === stage.z);
      const isCrate = demo.crates.some((crate) => crate.x === stage.x && crate.z === stage.z);
      tiles.push(isWall ? "wall" : isCrate ? "crate" : "floor");
    }
  }
  return { id: "gangKampung", width, height, tiles, spawns: [] };
}

/** Tingkat mercon: biasa, kuat, dan dahsyat berjejer, berdenyut dengan sumbu menyala. */
function bombsScene(): GuideScene {
  const root = new Group();
  // Setiap mercon dibungkus Group supaya pembesaran tidak tertimpa animasi denyut showBomb().
  const bombs = BOMB_TIERS.map((tier, index) => {
    const holder = new Group();
    holder.position.x = (index - 1) * 1.8;
    holder.scale.setScalar(SHOWCASE_SCALE);
    root.add(holder);
    return addBomb(holder, smallestRangeOf(tier), 0, 0);
  });
  return {
    root,
    update(seconds) {
      bombs.forEach((bomb) => showBomb(bomb, true, seconds, 0));
    },
  };
}

/**
 * Pocong: pocong menaruh cabe rawit, melompat menjauh, lalu cabe meledak 1 petak ke empat
 * arah. Pocong memakai warna kulit pemain, sama seperti di arena.
 */
function pocongScene(look: CharacterLook): GuideScene {
  const period = 4;
  const root = new Group();
  const pocong = buildPocong(look.skin);
  root.add(pocong);
  const cabe = buildCabeRawit();
  cabe.group.position.set(1, 0, 0);
  root.add(cabe.group);
  const flames = addFlames(root, crossTiles(1, 0, CABE_RAWIT_RANGE, []));
  const walk: PathKey[] = [
    [0, 1, 0],
    [0.5, 1, 0],
    [1.5, -1, 0],
    [1.9, -1, 0],
  ];
  return {
    root,
    update(seconds) {
      const t = seconds % period;
      moveAlongPath(pocong, walk, t);
      // Pocong selalu melompat-lompat kecil, juga saat diam.
      pocong.position.y = hop(seconds, 2.5, 0.12);
      const exploded = t >= 2.6;
      showBomb(cabe, t >= 0.4 && !exploded, seconds, (t - 0.4) / 2.2);
      flames.visible = exploded && t < 2.6 + FLAME_SECONDS;
    },
  };
}

/**
 * Lemparan penonton: cincin merah menandai petak tujuan, mercon jatuh dari atas, lalu
 * meledak dengan jangkauan mercon lemparan. Karakter menonton dari luar jangkauan.
 */
function throwsScene(look: CharacterLook): GuideScene {
  const period = 4;
  const root = new Group();
  const watcher = addCharacter(root, look);
  watcher.position.set(-2.5, 0, -1);
  watcher.rotation.y = Math.PI / 2;
  const marker = buildThrowMarker();
  marker.position.x = 1;
  root.add(marker);
  const bomb = addBomb(root, THROWN_RANGE, 1, 0);
  const flames = addFlames(root, crossTiles(1, 0, THROWN_RANGE, []));
  return {
    root,
    update(seconds) {
      const t = seconds % period;
      marker.visible = t < 1.0;
      marker.scale.setScalar(1 + Math.sin(seconds * 12) * 0.12);
      const falling = Math.min(1, t / 1.0);
      const exploded = t >= 2.5;
      showBomb(bomb, !exploded, seconds, (t - 1.0) / 1.5);
      // Mercon jatuh dari ketinggian 4 ke lantai selama 1 detik (seperti lama terbangnya di game).
      bomb.group.position.y = 4 * (1 - falling) * (1 - falling);
      flames.visible = exploded && t < 2.5 + FLAME_SECONDS;
    },
  };
}

/** Bahaya arena: garis merah berkedip memperingatkan lorong, lalu motor rombongan takbir melintas. */
function hazardsScene(look: CharacterLook): GuideScene {
  const period = 4.2;
  const root = new Group();
  const watcher = addCharacter(root, look);
  watcher.position.set(-1, 0, -1);
  const stripe = buildWarningStripe(7);
  root.add(stripe);
  const bikes = [0, 1].map((index) => {
    const bike = buildMotorcadeBike(index);
    root.add(bike);
    return bike;
  });
  return {
    root,
    update(seconds) {
      const t = seconds % period;
      stripe.visible = t < 1.4 && Math.floor(t * 5) % 2 === 0;
      bikes.forEach((bike, index) => {
        // Motor kedua mengikuti 1,2 petak di belakang motor pertama.
        const x = -5 + (t - 1.4) * 4.5 - index * 1.2;
        bike.position.set(x, 0, 0);
        bike.visible = t >= 1.4 && x > -4 && x < 4;
      });
      watcher.rotation.y = t >= 1.4 ? Math.PI / 4 : 0;
    },
  };
}

/** Juara: podium tiga tingkat, karakter pemain di tengah melompat-lompat. */
function championScene(look: CharacterLook): GuideScene {
  const root = new Group();
  const spots = [
    { x: 0, height: 0.55, color: 0xffd166, look },
    { x: -1.1, height: 0.35, color: 0xc9c2d6, look: defaultLook(1) },
    { x: 1.1, height: 0.22, color: 0xcd8a4f, look: defaultLook(2) },
  ];
  const characters = spots.map((spot) => {
    const podium = new Mesh(podiumGeometry, new MeshStandardMaterial({ color: spot.color, roughness: 0.6 }));
    podium.scale.y = spot.height;
    podium.position.set(spot.x, spot.height / 2, 0);
    root.add(podium);
    const character = addCharacter(root, spot.look);
    character.position.set(spot.x, spot.height, 0);
    return { character, base: spot.height };
  });
  return {
    root,
    update(seconds) {
      characters.forEach(({ character, base }, index) => {
        if (index === 0) {
          character.position.y = base + hop(seconds, 2.4, 0.22);
          character.rotation.y = Math.sin(seconds * 3) * 0.3;
        } else {
          character.rotation.y = Math.sin(seconds * 0.9 + index) * 0.25;
        }
      });
    },
  };
}

// ---------------------------------------------------------------------------------------
// Pembantu

function addCharacter(root: Group, look: CharacterLook): Group {
  const character = buildCharacter(look);
  root.add(character);
  return character;
}

function addCrate(root: Group, x: number, z: number): Mesh {
  const crate = new Mesh(crateGeometry, new MeshStandardMaterial({ color: COLORS.crate, roughness: 0.8 }));
  crate.position.set(x, 0.3, z);
  root.add(crate);
  return crate;
}

function addBomb(root: Group, range: number, x: number, z: number): BombModel {
  const bomb = buildBomb(range);
  bomb.group.position.set(x, 0, z);
  root.add(bomb.group);
  return bomb;
}

function addPowerUp(root: Group, kind: PowerUpKind, x: number, z: number): PowerUpModel {
  const item = buildPowerUp(kind);
  item.group.position.set(x, 0, z);
  root.add(item.group);
  return item;
}

/** Satu Group berisi api di setiap petak `tiles`, supaya bisa dinyalakan dan dimatikan sekaligus. */
function addFlames(root: Group, tiles: readonly { x: number; z: number }[]): Group {
  const group = new Group();
  for (const tile of tiles) {
    const flame = buildFlame();
    flame.position.x = tile.x;
    flame.position.z = tile.z;
    group.add(flame);
  }
  group.visible = false;
  root.add(group);
  return group;
}

/**
 * Petak yang kena ledakan dari (x, z) dengan jangkauan `range`: petak itu sendiri lalu
 * lurus ke empat arah, berhenti setelah kardus (kardusnya ikut kena) atau di tepi lantai
 * panggung. Aturannya sama dengan ledakan di game, disederhanakan untuk panggung kecil.
 * Contoh: crossTiles(0, 0, 2, [kardus di (1, 0)]) -> (0,0), (1,0), (-1,0), (-2,0), (0,1), (0,2), (0,-1), (0,-2).
 */
function crossTiles(
  x: number,
  z: number,
  range: number,
  crates: readonly { x: number; z: number }[],
): { x: number; z: number }[] {
  const tiles = [{ x, z }];
  const directions = [
    { dx: 1, dz: 0 },
    { dx: -1, dz: 0 },
    { dx: 0, dz: 1 },
    { dx: 0, dz: -1 },
  ];
  for (const { dx, dz } of directions) {
    for (let step = 1; step <= range; step++) {
      const tile = { x: x + dx * step, z: z + dz * step };
      if (Math.abs(tile.x) > 3 || Math.abs(tile.z) > 2) {
        break;
      }
      tiles.push(tile);
      if (crates.some((crate) => crate.x === tile.x && crate.z === tile.z)) {
        break;
      }
    }
  }
  return tiles;
}

/**
 * Menggeser karakter sepanjang jalur pada detik `t`: posisi di antara dua titik jalur
 * dihitung lurus (interpolasi linear). Selama bergerak karakter menghadap arah geraknya
 * dan sedikit melompat; saat diam ia menghadap kamera.
 */
function moveAlongPath(character: Group, path: readonly PathKey[], t: number): void {
  const first = path[0];
  if (first === undefined) {
    return;
  }
  let x = first[1];
  let z = first[2];
  let moving = false;
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1];
    const to = path[i];
    if (from === undefined || to === undefined) {
      continue;
    }
    if (t >= to[0]) {
      x = to[1];
      z = to[2];
      continue;
    }
    if (t >= from[0]) {
      const progress = (t - from[0]) / (to[0] - from[0]);
      x = from[1] + (to[1] - from[1]) * progress;
      z = from[2] + (to[2] - from[2]) * progress;
      const dx = to[1] - from[1];
      const dz = to[2] - from[2];
      moving = dx !== 0 || dz !== 0;
      if (moving) {
        // Model menghadap +z saat rotasi 0: kanan (+x) = PI/2, atas (-z) = PI.
        character.rotation.y = Math.atan2(dx, dz);
      }
    }
    break;
  }
  character.position.x = x;
  character.position.z = z;
  character.position.y = moving ? hop(t, WALK_BOBS_PER_SEC, WALK_BOB_HEIGHT) : 0;
  if (!moving) {
    character.rotation.y = 0;
  }
}

/**
 * Menampilkan mercon yang berdenyut makin cepat mendekati ledakan, seperti di GameView.
 * `urgency` 0 (baru ditaruh) sampai 1 (hampir meledak).
 */
function showBomb(bomb: BombModel, visible: boolean, seconds: number, urgency: number): void {
  bomb.group.visible = visible;
  if (!visible) {
    return;
  }
  const level = Math.min(1, Math.max(0, urgency));
  const pulse = Math.sin(seconds * 1000 * (0.008 + level * 0.03));
  bomb.group.scale.setScalar(1 + pulse * (0.05 + level * 0.07));
  bomb.spark.scale.setScalar(0.8 + Math.abs(Math.sin(seconds * 50)) * 0.6);
}

/** Ikon power-up berputar dan naik turun pelan; `index` membuat fasenya beda-beda. */
function spinPowerUp(item: PowerUpModel, seconds: number, index: number): void {
  item.icon.rotation.y = seconds * 2 + index;
  item.icon.position.y = POWER_UP_ICON_HEIGHT + Math.sin(seconds * 3 + index) * POWER_UP_ICON_BOB;
}

/** Tinggi lompatan berulang: 0 di lantai sampai `height` di puncak, `perSecond` kali per detik. */
function hop(seconds: number, perSecond: number, height: number): number {
  return Math.abs(Math.sin(seconds * Math.PI * perSecond)) * height;
}

/** Jangkauan terkecil yang masuk tingkat `tier`, untuk membuat contoh mercon tingkat itu. */
function smallestRangeOf(tier: BombTier): number {
  for (let range = 1; range <= 20; range++) {
    if (bombTier(range) === tier) {
      return range;
    }
  }
  throw new Error(`No range belongs to bomb tier ${tier}`);
}
