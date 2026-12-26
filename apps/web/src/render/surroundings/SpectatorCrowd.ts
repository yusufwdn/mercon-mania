import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
} from "three";
import type { GameEvent } from "@mercon-mania/game";
import { randomLook } from "../../character/look";
import { buildCharacter } from "../character/buildCharacter";
import { SIDE_ROTATION, type SpectatorPlan } from "./surroundingsPlan";

/** Lama satu lompatan reaksi, dalam milidetik. */
const HOP_MS = 420;
const HOP_HEIGHT = 0.3;
/** Ledakan sejauh ini (dalam petak) dari penonton membuatnya kaget dan melompat. */
const STARTLE_DISTANCE = 3.5;
/** Kecepatan jalan penonton yang mondar-mandir, dalam satuan per detik. */
const PACE_SPEED = 0.7;
/** Ketukan bedug: jeda antar ketukan (ms) dan pola pukul (1 = pukul, 0 = diam). */
const BEDUG_BEAT_MS = 380;
const BEDUG_PATTERN = [1, 1, 0, 1, 0, 1, 1, 0];
const SPARK_COUNT = 7;

/**
 * Satu penonton yang sedang ditampilkan.
 * - `anchor`: titik berdiri, diputar menghadap arena. Penonton mondar-mandir menggeser ini.
 * - `body`: karakter di dalam anchor. Animasi membal dan lompat mengubah posisi y-nya.
 * - `animateProp`: animasi barang yang dipegang (bedug, kembang api, obor), bisa kosong.
 */
interface Spectator {
  plan: SpectatorPlan;
  anchor: Group;
  body: Group;
  phase: number;
  animateProp: (timeMs: number) => void;
  /** Reaksi yang sedang berjalan: kapan mulai dan berapa kali lompat. */
  reactionStartMs: number;
  reactionHops: number;
}

/**
 * Material dan bentuk properti dipakai bersama semua penonton dalam satu ronde, supaya
 * 20 penonton tidak membuat 20 salinan material yang sama.
 */
interface PropKit {
  wood: MeshStandardMaterial;
  drumSkin: MeshStandardMaterial;
  bamboo: MeshStandardMaterial;
  spark: MeshBasicMaterial;
  flame: MeshBasicMaterial;
  stick: CylinderGeometry;
  sparkDot: SphereGeometry;
}

/**
 * Kerumunan penonton di gang luar arena. Murni pajangan: tidak dikenal logic game, tidak
 * menghalangi, tidak bisa kena ledakan.
 *
 * Dibuat GameView.showMatch() dari SurroundingsPlan.spectators. `root` dimasukkan ke
 * Group peta (koordinat petak). GameView meneruskan event lewat react() dan memanggil
 * animate() setiap frame.
 */
export class SpectatorCrowd {
  readonly root = new Group();
  private readonly members: Spectator[] = [];

  constructor(plans: readonly SpectatorPlan[]) {
    const kit = createPropKit();
    for (const plan of plans) {
      const spectator = buildSpectator(plan, kit);
      this.root.add(spectator.anchor);
      this.members.push(spectator);
    }
  }

  /**
   * Penonton bereaksi ke kejadian di arena:
   * - mercon meledak di dekatnya -> kaget, lompat sekali;
   * - ada pemain gosong -> semua bersorak, lompat dua kali;
   * - ronde selesai -> semua bersorak, lompat tiga kali.
   * Reaksi yang lebih besar menimpa yang lebih kecil, bukan sebaliknya.
   * Dipanggil GameView.applyEvents() dengan waktu frame terakhir.
   */
  react(events: readonly GameEvent[], timeMs: number): void {
    for (const event of events) {
      if (event.type === "roundEnded") {
        this.members.forEach((member) => startReaction(member, 3, timeMs));
      } else if (event.type === "playerBurned") {
        this.members.forEach((member) => startReaction(member, 2, timeMs));
      } else if (event.type === "bombExploded") {
        for (const member of this.members) {
          const distance = Math.hypot(member.anchor.position.x - event.tileX, member.anchor.position.z - event.tileY);
          if (distance <= STARTLE_DISTANCE) {
            startReaction(member, 1, timeMs);
          }
        }
      }
    }
  }

  /**
   * Penonton terdekat dari petak (tileX, tileY) melempar mercon: ia melompat kecil
   * seperti sedang mengayun. Output: titik awal lemparan (kira-kira tangan penonton,
   * koordinat petak), atau null kalau tidak ada penonton.
   * Dipanggil GameView saat lemparan baru terlihat di state.
   */
  throwFrom(tileX: number, tileY: number, timeMs: number): { x: number; y: number; z: number } | null {
    let nearest: Spectator | null = null;
    let nearestDistance = Infinity;
    for (const member of this.members) {
      const distance = Math.hypot(member.anchor.position.x - tileX, member.anchor.position.z - tileY);
      if (distance < nearestDistance) {
        nearest = member;
        nearestDistance = distance;
      }
    }
    if (nearest === null) {
      return null;
    }
    startReaction(nearest, 1, timeMs);
    return { x: nearest.anchor.position.x, y: 1.1 * nearest.plan.scale, z: nearest.anchor.position.z };
  }

  /** Menggerakkan semua penonton untuk satu frame. Dipanggil GameView.draw(). */
  animate(timeMs: number): void {
    for (const member of this.members) {
      if (member.plan.activity === "pace") {
        walkBackAndForth(member, timeMs);
      } else {
        breathe(member, timeMs);
      }
      member.body.position.y += hopHeight(member, timeMs);
      member.animateProp(timeMs);
    }
  }
}

/** Memulai reaksi, kecuali penonton sedang menjalani reaksi yang sama besar atau lebih besar. */
function startReaction(member: Spectator, hops: number, timeMs: number): void {
  const elapsed = timeMs - member.reactionStartMs;
  const stillReacting = elapsed < member.reactionHops * HOP_MS;
  if (stillReacting && member.reactionHops >= hops) {
    return;
  }
  member.reactionStartMs = timeMs;
  member.reactionHops = hops;
}

/** Tinggi lompatan reaksi saat ini: setengah gelombang sinus per lompatan, 0 kalau tidak bereaksi. */
function hopHeight(member: Spectator, timeMs: number): number {
  const elapsed = timeMs - member.reactionStartMs;
  if (elapsed < 0 || elapsed >= member.reactionHops * HOP_MS) {
    return 0;
  }
  return Math.abs(Math.sin((Math.PI * elapsed) / HOP_MS)) * HOP_HEIGHT;
}

/** Diam di tempat: naik turun pelan seperti bernapas, dengan fase berbeda per penonton. */
function breathe(member: Spectator, timeMs: number): void {
  const wave = Math.sin(timeMs * 0.003 + member.phase);
  member.body.position.y = 0;
  member.body.scale.set(1, 1 + wave * 0.02, 1);
}

/**
 * Mondar-mandir sepanjang gang. Posisi mengikuti gelombang segitiga: dari -paceRange ke
 * +paceRange lalu balik, dengan kecepatan tetap PACE_SPEED. Karakter menoleh ke arah
 * jalannya dan membal seperti pemain yang berjalan.
 *
 * Contoh: paceRange 1, PACE_SPEED 0,7 -> satu putaran (pergi dan pulang) 4 / 0,7 = 5,7 detik.
 */
function walkBackAndForth(member: Spectator, timeMs: number): void {
  const range = member.plan.paceRange;
  const loopLength = range * 4;
  const travelled = ((timeMs / 1000) * PACE_SPEED + member.phase) % loopLength;
  const goingForward = travelled < range * 2;
  const offset = goingForward ? travelled - range : range * 3 - travelled;

  // Sumbu gang: utara dan selatan memanjang ke x, barat dan timur ke z.
  const alongX = member.plan.side === "north" || member.plan.side === "south";
  member.anchor.position.set(
    member.plan.x + (alongX ? offset : 0),
    0,
    member.plan.z + (alongX ? 0 : offset),
  );
  // Menghadap ke arah jalan: +x berarti rotasi pi/2, +z berarti 0 (lihat SIDE_ROTATION).
  const forwardRotation = alongX ? Math.PI / 2 : 0;
  member.anchor.rotation.y = goingForward ? forwardRotation : forwardRotation + Math.PI;

  const bounce = Math.abs(Math.sin(timeMs * 0.016 + member.phase));
  member.body.position.y = bounce * 0.08;
  member.body.scale.set(1, 1, 1);
}

/**
 * Membangun satu penonton: karakter berbaju acak (dari lookSeed), menghadap arena, dan
 * barang sesuai aktivitasnya. Bayangan dimatikan supaya puluhan penonton tidak membebani
 * pass bayangan.
 */
function buildSpectator(plan: SpectatorPlan, kit: PropKit): Spectator {
  const anchor = new Group();
  anchor.position.set(plan.x, 0, plan.z);
  anchor.rotation.y = SIDE_ROTATION[plan.side];
  anchor.scale.setScalar(plan.scale);

  const body = buildCharacter(randomLook(plan.lookSeed, 0));
  body.traverse((part) => {
    part.castShadow = false;
  });
  anchor.add(body);

  return {
    plan,
    anchor,
    body,
    phase: (plan.lookSeed % 97) * 0.37,
    animateProp: addProp(plan, anchor, body, kit),
    reactionStartMs: -Infinity,
    reactionHops: 0,
  };
}

/** Memasang barang untuk aktivitas penonton dan mengembalikan fungsi animasinya. */
function addProp(plan: SpectatorPlan, anchor: Group, body: Group, kit: PropKit): (timeMs: number) => void {
  switch (plan.activity) {
    case "bedug":
      return addBedug(anchor, body, kit);
    case "sparkler":
      return addSparkler(body, kit);
    case "torch":
      return addTorch(body, kit);
    case "watch":
    case "pace":
      return () => {};
  }
}

/**
 * Bedug di samping kanan penabuh, dengan pemukul di tangan. Bedug ditaruh di samping,
 * bukan di depan, supaya tidak menutupi penabuh dari kamera.
 *
 * Penabuh memukul mengikuti BEDUG_PATTERN: setiap ketukan bernilai 1, pemukul diayunkan
 * cepat lalu kembali pelan, dan badan ikut sedikit condong.
 */
function addBedug(anchor: Group, body: Group, kit: PropKit): (timeMs: number) => void {
  const drum = new Group();
  drum.position.set(0.62, 0, 0.1);
  // Urutan material CylinderGeometry: selimut, tutup atas, tutup bawah.
  const barrel = new Mesh(new CylinderGeometry(0.26, 0.26, 0.5, 16), [kit.wood, kit.drumSkin, kit.drumSkin]);
  barrel.rotation.z = Math.PI / 2;
  barrel.position.y = 0.48;
  drum.add(barrel);
  for (const side of [-1, 1]) {
    const leg = new Mesh(new BoxGeometry(0.06, 0.26, 0.4), kit.wood);
    leg.position.set(side * 0.18, 0.13, 0);
    drum.add(leg);
  }
  anchor.add(drum);
  // Penabuh sedikit menoleh ke bedug.
  body.rotation.y = 0.5;

  const stick = new Group();
  stick.position.set(0.24, 0.62, 0.12);
  const rod = new Mesh(kit.stick, kit.wood);
  rod.rotation.z = Math.PI / 2;
  rod.position.x = 0.18;
  stick.add(rod);
  body.add(stick);

  return (timeMs) => {
    const beat = timeMs / BEDUG_BEAT_MS;
    const isHit = BEDUG_PATTERN[Math.floor(beat) % BEDUG_PATTERN.length] === 1;
    const progress = beat - Math.floor(beat);
    // Pemukul terangkat lalu menghantam di awal ketukan: sudut terbesar tepat sebelum pukulan.
    const swing = isHit ? (1 - progress) ** 3 : 0;
    stick.rotation.z = 0.9 - swing * 0.9;
    body.rotation.x = swing * 0.12;
  };
}

/**
 * Kembang api lidi diangkat di tangan kanan. Percikannya titik-titik terang yang
 * posisinya diacak ulang setiap frame di sekitar ujung lidi, jadi terlihat memercik.
 * Acak di sini memakai Math.random karena murni tampilan, tidak memengaruhi game.
 */
function addSparkler(body: Group, kit: PropKit): (timeMs: number) => void {
  const holder = new Group();
  holder.position.set(0.26, 0.6, 0.12);
  holder.rotation.z = -0.5;
  const rod = new Mesh(kit.stick, kit.bamboo);
  rod.position.y = 0.2;
  holder.add(rod);

  const sparks: Mesh[] = [];
  for (let i = 0; i < SPARK_COUNT; i++) {
    const spark = new Mesh(kit.sparkDot, kit.spark);
    holder.add(spark);
    sparks.push(spark);
  }
  body.add(holder);

  return () => {
    for (const spark of sparks) {
      const reach = 0.04 + Math.random() * 0.14;
      const angle = Math.random() * Math.PI * 2;
      const tilt = (Math.random() - 0.5) * Math.PI;
      spark.position.set(Math.cos(angle) * Math.cos(tilt) * reach, 0.4 + Math.sin(tilt) * reach, Math.sin(angle) * reach);
      spark.scale.setScalar(0.5 + Math.random());
    }
  };
}

/** Obor bambu, nyala apinya bergoyang dan membesar-mengecil seperti api yang tertiup angin. */
function addTorch(body: Group, kit: PropKit): (timeMs: number) => void {
  const holder = new Group();
  holder.position.set(0.26, 0.45, 0.14);
  const pole = new Mesh(new CylinderGeometry(0.03, 0.03, 0.75, 8), kit.bamboo);
  pole.position.y = 0.3;
  holder.add(pole);

  const flame = new Mesh(new ConeGeometry(0.08, 0.22, 10), kit.flame);
  flame.position.y = 0.78;
  holder.add(flame);
  body.add(holder);

  const seed = Math.random() * 10;
  return (timeMs) => {
    const t = timeMs * 0.001 + seed;
    const flicker = 1 + Math.sin(t * 17) * 0.12 + Math.sin(t * 29) * 0.08;
    flame.scale.set(1, flicker, 1);
    flame.rotation.z = Math.sin(t * 5) * 0.15;
  };
}

/** Membuat material dan bentuk bersama untuk properti penonton. */
function createPropKit(): PropKit {
  return {
    wood: new MeshStandardMaterial({ color: 0x8a4b2a, roughness: 0.8 }),
    drumSkin: new MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.9 }),
    bamboo: new MeshStandardMaterial({ color: 0xc9a862, roughness: 0.8 }),
    spark: new MeshBasicMaterial({ color: 0xfff2a8 }),
    flame: new MeshBasicMaterial({ color: 0xff9a2e }),
    stick: new CylinderGeometry(0.015, 0.015, 0.4, 6),
    sparkDot: new SphereGeometry(0.018, 6, 4),
  };
}
