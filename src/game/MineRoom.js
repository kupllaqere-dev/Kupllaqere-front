import Phaser from "phaser";
import { bakeGraphics } from "./bakeGraphics";

/**
 * The Mine's scenery: a glittering cave cut deep into violet-dark rock, its
 * walls, ceiling and floor bristling with glowing nectar crystal, with tiny
 * flecks of Lis crystal twinkling in between. A rail line, an old timber frame
 * or two and a loaded minecart say "mine". Drawn in code rather than loaded
 * from an image, like the Farm's greenhouse (GreenhouseRoom).
 *
 * Layers:
 *   - the cave shell (back wall, ceiling, wall crystals, floor, rails) is one
 *     baked texture behind everything;
 *   - every prop standing on the floor (crystal clusters, stalagmites, the
 *     minecart) is its own baked texture at the depth of its base, so players
 *     walking in front of it are drawn over it;
 *   - glows are additive gradient sprites that pulse out of step; Lis flecks
 *     twinkle; motes of nectar dust drift up through the air;
 *   - a screen-fixed vignette darkens the edges so it reads as underground.
 *
 * It also draws the mining feedback for the local player — a swinging pick
 * over their head while a session runs, and "+N" floaters on each payout —
 * since both only exist on this map.
 *
 * Every random choice comes from a fixed seed, so the Mine looks the same on
 * every visit.
 */

// ── Palette ──────────────────────────────────────────────────────────
const CAVE_TOP    = 0x120d22;
const CAVE_LOW    = 0x2c2046;
const ROCK_TONES  = [0x2a1f42, 0x33264f, 0x3b2d5a, 0x2f2349, 0x251b3b];
const ROCK_EDGE   = 0x0e0a1a;
const ROCK_RIM    = 0x6a52a0;
const CEILING     = 0x0b0815;
const FLOOR_TOP   = 0x3a2b52;
const FLOOR_LOW   = 0x1a1329;
const PEBBLE      = 0x55457a;
const GOLD_DUST   = 0xffcf4a;
const TIMBER      = 0x7a4f2a;
const TIMBER_LIT  = 0xa56e3b;
const TIMBER_DARK = 0x40280f;
const IRON        = 0x5d5a6e;
const IRON_LIT    = 0x9d99b3;
const SLEEPER     = 0x4a3222;
const LANTERN     = 0xffc66b;
const CART        = 0x55536a;
const CART_LIT    = 0x8c89a6;
const CART_DARK   = 0x2e2c3d;

/** Nectar crystal: saturated honey gold. */
const NECTAR = { dark: 0xa85c00, mid: 0xffa915, lit: 0xffd24a, glint: 0xfff7d0, glow: 0xffb52e };
/** Lis crystal: the violet of the Lis gem. */
const LIS    = { dark: 0x4a17a0, mid: 0x9147ff, lit: 0xc597ff, glint: 0xf6ecff, glow: 0xa463ff };

const FONT = "Quicksand, Nunito, Poppins, sans-serif";

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mixes two packed RGB colours; t=0 returns `a`. */
function mix(a, b, t) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (
    (((ar + (br - ar) * t) | 0) << 16) |
    (((ag + (bg - ag) * t) | 0) << 8) |
    ((ab + (bb - ab) * t) | 0)
  );
}

const P = (x, y) => new Phaser.Geom.Point(x, y);

/** Soft glow, sparkle and vignette textures, made once per game. */
function ensureTextures(scene) {
  const canvas = (key, w, h, paint) => {
    if (scene.textures.exists(key)) return;
    const tex = scene.textures.createCanvas(key, w, h);
    paint(tex.getContext(), w, h);
    tex.refresh();
  };

  canvas("mine-glow", 256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(255,255,255,0.9)");
    g.addColorStop(0.22, "rgba(255,255,255,0.42)");
    g.addColorStop(0.55, "rgba(255,255,255,0.12)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  });

  // Four-pointed star for the twinkles.
  canvas("mine-sparkle", 32, 32, (ctx) => {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.quadraticCurveTo(17.5, 14.5, 32, 16);
    ctx.quadraticCurveTo(17.5, 17.5, 16, 32);
    ctx.quadraticCurveTo(14.5, 17.5, 0, 16);
    ctx.quadraticCurveTo(14.5, 14.5, 16, 0);
    ctx.fill();
  });

  canvas("mine-mote", 16, 16, (ctx) => {
    const g = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 16, 16);
  });

  canvas("mine-vignette", 960, 540, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h * 0.55, h * 0.35, w / 2, h * 0.55, w * 0.62);
    g.addColorStop(0, "rgba(6,3,14,0)");
    g.addColorStop(1, "rgba(6,3,14,0.78)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

// ── Crystal drawing ──────────────────────────────────────────────────

/**
 * One faceted crystal shard growing from (bx, by) along angle `lean`
 * (0 = straight up, PI = straight down), `h` long and `w` half-wide.
 */
function drawShard(g, bx, by, h, w, lean, pal) {
  const dx = Math.sin(lean), dy = -Math.cos(lean); // along the shard
  const nx = Math.cos(lean), ny = Math.sin(lean);  // across it
  const at = (along, across) => P(bx + dx * along + nx * across, by + dy * along + ny * across);

  const baseL = at(0, -w), baseR = at(0, w), baseC = at(0, 0);
  const shL = at(h * 0.76, -w * 0.9), shR = at(h * 0.76, w * 0.9), shC = at(h * 0.76, 0);
  const tip = at(h, 0);

  g.fillStyle(pal.dark, 1);
  g.fillPoints([baseL, shL, tip, shR, baseR], true);
  g.fillStyle(pal.lit, 1);
  g.fillPoints([at(0, -w * 0.82), at(h * 0.76, -w * 0.74), tip, shC, baseC], true);
  g.fillStyle(pal.mid, 1);
  g.fillPoints([baseC, shC, tip, at(h * 0.76, w * 0.74), at(0, w * 0.82)], true);
  // The facet line at the shoulder, and a bright streak down the lit face.
  g.lineStyle(Math.max(1, w * 0.12), pal.glint, 0.55);
  g.lineBetween(shL.x, shL.y, shC.x, shC.y);
  g.lineStyle(Math.max(1.5, w * 0.22), pal.glint, 0.8);
  const s0 = at(h * 0.12, -w * 0.5), s1 = at(h * 0.66, -w * 0.48);
  g.lineBetween(s0.x, s0.y, s1.x, s1.y);
  g.fillStyle(pal.glint, 0.95);
  g.fillCircle(tip.x - dx * h * 0.06, tip.y - dy * h * 0.06, Math.max(1.2, w * 0.22));
}

/**
 * A cluster of shards fanning out from (x, y). `dir` is the angle the
 * cluster grows toward; `spread` how far the shards fan either side of it.
 */
function drawCluster(g, x, y, size, pal, rand, { dir = 0, spread = 0.9, socket = true } = {}) {
  const count = Math.max(3, Math.round(3 + size / 18 + rand() * 3));
  // Back row first (shorter, darker), the hero shard last so it sits on top.
  const shards = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
    shards.push({
      off: t * size * 0.42 + (rand() - 0.5) * size * 0.12,
      lean: dir + t * spread * 0.5 + (rand() - 0.5) * 0.25,
      h: size * (0.45 + rand() * 0.45) * (1 - Math.abs(t) * 0.35),
      w: size * (0.09 + rand() * 0.06),
    });
  }
  shards.push({ off: 0, lean: dir + (rand() - 0.5) * 0.2, h: size * 1.05, w: size * 0.17 });
  shards.sort((a, b) => a.h - b.h);

  if (socket === "floor") {
    // A soft contact shadow on the ground.
    g.fillStyle(ROCK_EDGE, 0.45);
    g.fillEllipse(x, y + 2, size * 1.2, size * 0.2);
  } else if (socket) {
    // A rough lip of rock the crystals push out of, behind their bases.
    for (let i = 0; i < 5; i++) {
      g.fillStyle(mix(ROCK_TONES[(rand() * ROCK_TONES.length) | 0], ROCK_RIM, 0.15), 1);
      g.fillEllipse(x + (rand() - 0.5) * size * 0.7, y + 2 + rand() * 4, size * (0.25 + rand() * 0.25), size * (0.12 + rand() * 0.08));
    }
  }

  const nx = Math.cos(dir), ny = Math.sin(dir);
  for (const s of shards) drawShard(g, x + nx * s.off, y + ny * s.off, s.h, s.w, s.lean, pal);
}

export default class MineRoom {
  /**
   * @param {Phaser.Scene} scene
   * @param {object} opts
   * @param {number} opts.width   world width
   * @param {number} opts.height  world height
   * @param {number} opts.floorY  where the back wall meets the floor
   */
  constructor(scene, { width, height, floorY }) {
    this.scene = scene;
    this.objects = [];
    this.width = width;
    this.height = height;
    this.floorY = floorY;
    this.pick = null;
    // Where the light sources are, filled in while the shell is drawn:
    // { x, y, size, pal } for every crystal cluster that should glow.
    this.lights = [];
    this.lisFlecks = [];
    // Light spilled on the floor around crystal outcrops: { x, y, size }.
    this.pools = [];

    ensureTextures(scene);

    const rand = mulberry32(0x6d1e);
    this.frameXs = [Math.round(width * 0.3), Math.round(width * 0.8)];

    this.objects.push(
      bakeGraphics(scene, (g) => this.drawShell(g, rand), { x: 0, y: 0, width, height }, -10),
    );

    this.addFloorProps(rand);
    this.addCart(Math.round(width * 0.12), floorY + 150);
    this.addGlows(rand);
    this.addLanterns();
    this.addTwinkles(rand);
    this.addMotes();
    this.addVignette();
  }

  // ── The cave shell ──────────────────────────────────────────────────

  drawShell(g, rand) {
    const { width, height, floorY } = this;

    // Back wall: dark at the roof, warmer toward the floor.
    const bands = 30;
    for (let i = 0; i < bands; i++) {
      g.fillStyle(mix(CAVE_TOP, CAVE_LOW, i / (bands - 1)), 1);
      g.fillRect(0, (floorY * i) / bands, width, floorY / bands + 2);
    }

    // Deep hollows in the rock — darker pockets that give the wall depth.
    for (let i = 0; i < 9; i++) {
      const hx = rand() * width;
      const hy = floorY * (0.3 + rand() * 0.5);
      const rx = 120 + rand() * 180;
      for (let k = 6; k > 0; k--) {
        g.fillStyle(mix(CAVE_LOW, ROCK_EDGE, 1 - k / 7), 0.35);
        g.fillEllipse(hx, hy, rx * (k / 6) * 2, rx * (k / 6) * 1.1);
      }
    }

    // Faceted stones with rims catching the crystal light.
    for (let i = 0; i < 380; i++) {
      const cx = rand() * width;
      const cy = 60 + rand() * (floorY - 40);
      const r = 26 + rand() * 64;
      const tone = ROCK_TONES[(rand() * ROCK_TONES.length) | 0];
      const shade = mix(tone, ROCK_EDGE, Math.max(0, 0.5 - cy / floorY) + rand() * 0.15);
      const sides = 5 + ((rand() * 3) | 0);
      const pts = [];
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2 + rand() * 0.4;
        const rr = r * (0.7 + rand() * 0.35);
        pts.push(P(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.7));
      }
      g.fillStyle(shade, 0.92);
      g.fillPoints(pts, true);
      g.lineStyle(2, mix(shade, ROCK_RIM, 0.55), 0.55);
      g.beginPath();
      g.moveTo(pts[sides - 1].x, pts[sides - 1].y);
      for (let s = 0; s < Math.ceil(sides / 2); s++) g.lineTo(pts[s].x, pts[s].y);
      g.strokePath();
    }

    // Gold dust glittering in the rock face.
    for (let i = 0; i < 500; i++) {
      g.fillStyle(rand() < 0.85 ? GOLD_DUST : LIS.lit, 0.35 + rand() * 0.5);
      g.fillCircle(rand() * width, 80 + rand() * (floorY - 80), 0.8 + rand() * 1.6);
    }

    // Timber frames shoring up the roof, behind the crystals.
    for (const fx of this.frameXs) this.drawFrame(g, fx, rand);

    // Wall crystals: a few big hero clusters, many medium ones.
    const wallCluster = (x, y, size) => {
      const dir = (rand() - 0.5) * 0.8;
      drawCluster(g, x, y, size, NECTAR, rand, { dir, spread: 1.1 });
      this.lights.push({ x, y: y - size * 0.45, size, pal: NECTAR });
    };
    for (let x = 60; x < width; x += 70 + rand() * 90) {
      const big = rand() < 0.22;
      wallCluster(x, floorY * (0.3 + rand() * 0.55), big ? 90 + rand() * 50 : 34 + rand() * 34);
    }
    // Small ones sprouting sideways between them.
    for (let i = 0; i < 26; i++) {
      const x = rand() * width;
      const y = floorY * (0.25 + rand() * 0.65);
      const size = 18 + rand() * 16;
      drawCluster(g, x, y, size, NECTAR, rand, { dir: (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 0.6), spread: 0.9 });
      this.lights.push({ x, y: y - size * 0.3, size, pal: NECTAR });
    }

    // The ceiling: a jagged roof line with stalactites, some of them crystal.
    const ceil = [];
    for (let x = -40; x <= width + 40; x += 36) ceil.push(P(x, 50 + rand() * 70));
    g.fillStyle(CEILING, 1);
    g.fillPoints([P(-40, -10), ...ceil, P(width + 40, -10)], true);
    g.lineStyle(3, mix(CEILING, ROCK_RIM, 0.4), 0.7);
    g.strokePoints(ceil, false);
    for (let i = 0; i < 46; i++) {
      const x = rand() * width;
      const base = ceil[Math.max(0, Math.min(ceil.length - 1, Math.round((x + 40) / 36)))].y;
      if (rand() < 0.38) {
        const size = 30 + rand() * 50;
        drawCluster(g, x, base - 4, size, NECTAR, rand, { dir: Math.PI, spread: 0.8, socket: false });
        this.lights.push({ x, y: base + size * 0.5, size, pal: NECTAR });
      } else {
        const w = 10 + rand() * 22;
        const len = 40 + rand() * 120;
        const tipX = x + (rand() - 0.5) * 10;
        g.fillStyle(CEILING, 1);
        g.fillTriangle(x - w, base - 6, x + w, base - 6, tipX, base + len);
        g.fillStyle(mix(CEILING, ROCK_RIM, 0.35), 1);
        g.fillTriangle(x - w * 0.6, base - 2, x - w * 0.15, base, tipX - 1, base + len * 0.92);
      }
    }

    // Tiny Lis crystals, tucked into the rock: two or three little violet
    // shards, much smaller than the nectar around them.
    for (let i = 0; i < 34; i++) {
      const x = 30 + rand() * (width - 60);
      const y = 150 + rand() * (floorY - 170);
      const size = 9 + rand() * 9;
      drawCluster(g, x, y, size, LIS, rand, { dir: (rand() - 0.5) * 1.2, spread: 1.2, socket: false });
      this.lisFlecks.push({ x, y: y - size * 0.5, size });
    }

    // Floor: packed earth, darker toward the camera, glinting with dust.
    const floorH = height - floorY;
    const steps = 26;
    for (let i = 0; i < steps; i++) {
      g.fillStyle(mix(FLOOR_TOP, FLOOR_LOW, i / (steps - 1)), 1);
      g.fillRect(0, floorY + (floorH * i) / steps, width, floorH / steps + 2);
    }
    // Rubble where wall meets floor.
    for (let x = -20; x < width + 20; x += 18 + rand() * 26) {
      g.fillStyle(mix(ROCK_TONES[(rand() * ROCK_TONES.length) | 0], ROCK_EDGE, 0.3), 1);
      g.fillEllipse(x, floorY + 2 + rand() * 8, 30 + rand() * 50, 16 + rand() * 18);
    }
    for (let i = 0; i < 650; i++) {
      const px = rand() * width;
      const py = floorY + 20 + rand() * (floorH - 20);
      g.fillStyle(mix(PEBBLE, FLOOR_LOW, rand() * 0.6), 0.85);
      g.fillEllipse(px, py, 4 + rand() * 10, 3 + rand() * 5);
    }
    for (let i = 0; i < 420; i++) {
      g.fillStyle(rand() < 0.8 ? GOLD_DUST : LIS.lit, 0.3 + rand() * 0.55);
      g.fillCircle(rand() * width, floorY + 20 + rand() * (floorH - 20), 0.8 + rand() * 1.8);
    }
    // Tiny Lis chips scattered on the floor too.
    for (let i = 0; i < 14; i++) {
      const x = rand() * width;
      const y = floorY + 60 + rand() * (floorH - 90);
      const s = 5 + rand() * 4;
      drawShard(g, x, y, s * 1.8, s * 0.5, (rand() - 0.5) * 1.4, LIS);
      this.lisFlecks.push({ x, y: y - s, size: s * 1.4 });
    }

    // Rail line running the length of the cave.
    const railY = floorY + 120;
    for (let x = -20; x < width + 40; x += 46) {
      g.fillStyle(SLEEPER, 1);
      g.fillRect(x, railY - 12, 30, 58);
      g.fillStyle(TIMBER_DARK, 0.6);
      g.fillRect(x, railY + 40, 30, 6);
    }
    for (const ry of [railY - 4, railY + 34]) {
      g.fillStyle(IRON, 1);
      g.fillRect(0, ry, width, 7);
      g.fillStyle(IRON_LIT, 1);
      g.fillRect(0, ry, width, 2);
    }
  }

  drawFrame(g, fx, rand) {
    const { floorY } = this;
    for (const px of [fx - 150, fx + 150]) {
      g.fillStyle(TIMBER_DARK, 1);
      g.fillRect(px - 22, 110, 44, floorY - 100);
      g.fillStyle(TIMBER, 1);
      g.fillRect(px - 18, 110, 36, floorY - 104);
      g.fillStyle(TIMBER_LIT, 1);
      g.fillRect(px - 18, 110, 7, floorY - 104);
      g.lineStyle(2, TIMBER_DARK, 0.45);
      for (let k = 0; k < 3; k++) {
        const gx = px - 8 + k * 8;
        g.lineBetween(gx, 130 + rand() * 40, gx + (rand() - 0.5) * 6, floorY - 30);
      }
    }
    g.fillStyle(TIMBER_DARK, 1);
    g.fillRect(fx - 200, 92, 400, 44);
    g.fillStyle(TIMBER, 1);
    g.fillRect(fx - 196, 96, 392, 34);
    g.fillStyle(TIMBER_LIT, 1);
    g.fillRect(fx - 196, 96, 392, 6);
    g.fillStyle(IRON_LIT, 1);
    for (const bx of [fx - 150, fx + 150]) g.fillCircle(bx, 113, 5);
  }

  // ── Floor props ─────────────────────────────────────────────────────

  /** Crystal clusters and stalagmites standing on the floor, depth-sorted. */
  addFloorProps(rand) {
    const { floorY, width, height } = this;

    const prop = (x, baseY, size, draw) => {
      const pad = size * 1.4;
      this.objects.push(
        bakeGraphics(this.scene, draw, { x: x - pad, y: baseY - size * 1.5, width: pad * 2, height: size * 1.5 + 24 }, baseY),
      );
    };

    // Against the back wall, just behind the walkable floor.
    for (let x = 120; x < width - 60; x += 170 + rand() * 170) {
      const baseY = floorY + 30 + rand() * 25;
      if (rand() < 0.7) {
        const size = 50 + rand() * 60;
        prop(x, baseY, size, (g) => drawCluster(g, x, baseY, size, NECTAR, rand, { spread: 1.2, socket: "floor" }));
        this.lights.push({ x, y: baseY - size * 0.45, size, pal: NECTAR });
        // A Lis fleck nestled at the foot of some of them.
        if (rand() < 0.5) {
          const lx = x + (rand() < 0.5 ? -1 : 1) * size * 0.55;
          const ls = 10 + rand() * 6;
          prop(lx, baseY + 4, ls, (g) => drawCluster(g, lx, baseY + 4, ls, LIS, rand, { spread: 1.3, socket: false }));
          this.lisFlecks.push({ x: lx, y: baseY - ls * 0.4, size: ls });
        }
      } else {
        const w = 20 + rand() * 18;
        const h = 70 + rand() * 90;
        prop(x, baseY, h, (g) => {
          g.fillStyle(ROCK_TONES[1], 1);
          g.fillTriangle(x - w, baseY, x + w, baseY, x + (rand() - 0.5) * 8, baseY - h);
          g.fillStyle(mix(ROCK_TONES[2], ROCK_RIM, 0.35), 1);
          g.fillTriangle(x - w * 0.8, baseY, x - w * 0.2, baseY, x - 1, baseY - h * 0.95);
          g.fillStyle(ROCK_EDGE, 0.8);
          g.fillEllipse(x, baseY, w * 2.4, 12);
        });
      }
    }

    // Low crystal outcrops dotted across the walkable floor, each casting a
    // warm pool of light around it.
    for (let i = 0; i < 9; i++) {
      const x = 160 + (i / 8) * (width - 320) + (rand() - 0.5) * 140;
      const baseY = floorY + 210 + rand() * (height - floorY - 260);
      const size = 26 + rand() * 22;
      prop(x, baseY, size, (g) => drawCluster(g, x, baseY, size, NECTAR, rand, { spread: 1.3, socket: "floor" }));
      this.lights.push({ x, y: baseY - size * 0.35, size, pal: NECTAR });
      this.pools.push({ x, y: baseY, size });
      if (rand() < 0.45) {
        const lx = x + size * 0.7;
        const ls = 8 + rand() * 5;
        prop(lx, baseY + 3, ls, (g) => drawCluster(g, lx, baseY + 3, ls, LIS, rand, { spread: 1.3, socket: false }));
        this.lisFlecks.push({ x: lx, y: baseY - ls * 0.4, size: ls });
      }
    }

    // Two big hero formations in the foreground corners, drawn over anyone
    // walking right at the edge — frames the cave.
    for (const [x, size] of [[90, 150], [width - 110, 170]]) {
      const baseY = height + 10;
      prop(x, baseY, size, (g) => drawCluster(g, x, baseY, size, NECTAR, rand, { spread: 1.0, socket: "floor" }));
      this.lights.push({ x, y: baseY - size * 0.5, size: size * 1.2, pal: NECTAR });
    }
  }

  /** A minecart heaped with nectar crystal, standing on the rails. */
  addCart(x, baseY) {
    const w = 210;
    const h = 120;
    const rand = mulberry32(0xca27);
    this.objects.push(
      bakeGraphics(
        this.scene,
        (g) => {
          for (let i = 0; i < 9; i++) {
            const cx = x - w / 2 + 34 + rand() * (w - 68);
            drawShard(g, cx, baseY - h + 40, 26 + rand() * 26, 7 + rand() * 4, (rand() - 0.5) * 0.9, NECTAR);
          }
          drawShard(g, x + 30, baseY - h + 40, 22, 5, 0.5, LIS);
          g.fillStyle(CART_DARK, 1);
          g.fillPoints([P(x - w / 2 - 6, baseY - h + 20), P(x + w / 2 + 6, baseY - h + 20), P(x + w / 2 - 18, baseY - 30), P(x - w / 2 + 18, baseY - 30)], true);
          g.fillStyle(CART, 1);
          g.fillPoints([P(x - w / 2, baseY - h + 26), P(x + w / 2, baseY - h + 26), P(x + w / 2 - 22, baseY - 36), P(x - w / 2 + 22, baseY - 36)], true);
          g.fillStyle(CART_LIT, 1);
          g.fillRect(x - w / 2 - 6, baseY - h + 16, w + 12, 8);
          g.fillStyle(CART_DARK, 1);
          g.fillRect(x - w / 2 + 10, baseY - 76, w - 20, 6);
          g.fillStyle(CART_LIT, 1);
          for (let rx = x - w / 2 + 24; rx < x + w / 2 - 16; rx += 26) g.fillCircle(rx, baseY - 73, 3);
          for (const wx of [x - w / 2 + 44, x + w / 2 - 44]) {
            g.fillStyle(CART_DARK, 1);
            g.fillCircle(wx, baseY - 18, 20);
            g.fillStyle(IRON_LIT, 1);
            g.fillCircle(wx, baseY - 18, 8);
          }
        },
        { x: x - w / 2 - 30, y: baseY - h - 50, width: w + 60, height: h + 54 },
        baseY,
      ),
    );
    this.lights.push({ x, y: baseY - h + 20, size: 90, pal: NECTAR });
  }

  // ── Light ───────────────────────────────────────────────────────────

  glow(x, y, radius, color, alpha, depth = -9) {
    const img = this.scene.add
      .image(x, y, "mine-glow")
      .setTint(color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale(radius / 128)
      .setAlpha(alpha)
      .setDepth(depth);
    this.objects.push(img);
    return img;
  }

  /** A pulsing halo on every crystal cluster, out of step with each other. */
  addGlows(rand) {
    // A broad warm wash low in the cave, so the whole place feels lit from within.
    for (let x = 0; x <= this.width; x += 380) {
      this.glow(x, this.floorY - 40, 420, NECTAR.glow, 0.16);
    }

    for (const { x, y, size, pal } of this.lights) {
      const halo = this.glow(x, y, size * 2.2, pal.glow, 0.55);
      const core = this.glow(x, y, size * 0.8, pal.lit, 0.4);
      this.objects.push(
        this.scene.tweens.add({
          targets: [halo, core],
          alpha: { from: 0.28, to: 0.62 },
          duration: 1400 + rand() * 1800,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
          delay: rand() * 2000,
        }),
      );
    }

    // Squashed light pools on the floor, so the outcrops light the ground.
    for (const { x, y, size } of this.pools) {
      this.glow(x, y, size * 3.2, NECTAR.glow, 0.32).setScale((size * 3.2) / 128, (size * 1.1) / 128);
    }

    for (const { x, y, size } of this.lisFlecks) {
      this.glow(x, y, size * 3, LIS.glow, 0.5);
    }
  }

  /** A lantern hanging from each timber frame, with a flickering warm glow. */
  addLanterns() {
    const { scene } = this;
    this.frameXs.forEach((fx, i) => {
      const lx = fx + (i % 2 === 0 ? 90 : -90);
      const ly = 190;

      const body = scene.add.graphics().setDepth(-9);
      body.lineStyle(2, IRON, 1);
      body.lineBetween(lx, 136, lx, ly - 22);
      body.fillStyle(IRON, 1);
      body.fillRect(lx - 12, ly - 24, 24, 6);
      body.fillRect(lx - 12, ly + 18, 24, 6);
      body.fillStyle(LANTERN, 1);
      body.fillRoundedRect(lx - 10, ly - 18, 20, 36, 5);
      body.fillStyle(0xfff3cf, 1);
      body.fillRoundedRect(lx - 4, ly - 10, 8, 20, 3);
      this.objects.push(body);

      const glow = this.glow(lx, ly, 230, LANTERN, 0.5);
      this.objects.push(
        scene.tweens.add({
          targets: glow,
          alpha: { from: 0.4, to: 0.55 },
          duration: 160 + i * 41,
          yoyo: true,
          repeat: -1,
          ease: "Stepped",
          easeParams: [3],
        }),
      );
    });
  }

  /** Little stars that blink on and off over the Lis flecks and crystal tips. */
  addTwinkles(rand) {
    const spots = [
      ...this.lisFlecks.map((f) => ({ ...f, color: LIS.glint })),
      ...this.lights.filter(() => rand() < 0.5).map((l) => ({ x: l.x, y: l.y - l.size * 0.3, size: l.size * 0.4, color: NECTAR.glint })),
    ];
    for (const s of spots) {
      const star = this.scene.add
        .image(s.x + (rand() - 0.5) * s.size * 0.6, s.y + (rand() - 0.5) * s.size * 0.4, "mine-sparkle")
        .setTint(s.color)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(-8)
        .setScale(0)
        .setAngle(rand() * 45);
      const peak = Math.min(1.1, 0.45 + s.size / 60);
      this.objects.push(star);
      this.objects.push(
        this.scene.tweens.add({
          targets: star,
          scale: { from: 0, to: peak },
          angle: `+=${45 + rand() * 45}`,
          duration: 380 + rand() * 260,
          yoyo: true,
          repeat: -1,
          repeatDelay: 1200 + rand() * 4200,
          delay: rand() * 5000,
          ease: "Sine.easeOut",
        }),
      );
    }
  }

  /** Nectar dust (and the odd fleck of Lis) drifting up through the cave. */
  addMotes() {
    const emitter = this.scene.add.particles(0, 0, "mine-mote", {
      x: { min: 0, max: this.width },
      y: { min: this.floorY - 120, max: this.height },
      speedY: { min: -26, max: -8 },
      speedX: { min: -10, max: 10 },
      lifespan: { min: 4000, max: 8000 },
      scale: { start: 0.55, end: 0.1 },
      // Fade each mote in and out rather than popping.
      alpha: { onEmit: () => 0, onUpdate: (particle, key, t) => Math.sin(t * Math.PI) * 0.75 },
      tint: [NECTAR.lit, NECTAR.glow, NECTAR.glint, LIS.lit],
      blendMode: "ADD",
      frequency: 90,
      quantity: 1,
    });
    emitter.setDepth(-7);
    this.objects.push(emitter);
  }

  /** Darkened screen edges — pinned to the camera so it frames every view. */
  addVignette() {
    const img = this.scene.add
      .image(960, 540, "mine-vignette")
      .setDisplaySize(1920, 1080)
      .setScrollFactor(0)
      .setDepth(99990);
    this.objects.push(img);
  }

  // ── Mining feedback ─────────────────────────────────────────────────

  /** Shows or hides the swinging pick over the local player. */
  setMining(on) {
    if (on && !this.pick) {
      const pick = this.scene.add
        .text(0, 0, "⛏", { fontFamily: FONT, fontSize: "40px" })
        .setOrigin(0.2, 0.8)
        .setDepth(100000);
      const swing = this.scene.tweens.add({
        targets: pick,
        angle: { from: -40, to: 25 },
        duration: 420,
        yoyo: true,
        repeat: -1,
        ease: "Quad.easeIn",
      });
      this.pick = { pick, swing };
    } else if (!on && this.pick) {
      this.pick.swing.remove();
      this.pick.pick.destroy();
      this.pick = null;
    }
  }

  /** Called every frame with the local player's sprite to keep the pick on them. */
  update(sprite) {
    if (!this.pick || !sprite) return;
    this.pick.pick.setPosition(sprite.x + 34, sprite.y - sprite.displayHeight * 0.95);
  }

  /** A "+N" floater rising off the player when a payout lands. */
  showPayout(sprite, amount) {
    if (!sprite) return;
    const label = this.scene.add
      .text(sprite.x, sprite.y - sprite.displayHeight * 1.05, `+${amount} nectar`, {
        fontFamily: FONT,
        fontSize: "28px",
        fontStyle: "bold",
        color: "#ffd66b",
        stroke: "#2a1a08",
        strokeThickness: 5,
      })
      .setOrigin(0.5, 1)
      .setDepth(100001);
    this.scene.tweens.add({
      targets: label,
      y: label.y - 70,
      alpha: { from: 1, to: 0 },
      duration: 1600,
      ease: "Cubic.easeOut",
      onComplete: () => label.destroy(),
    });
  }

  destroy() {
    this.setMining(false);
    for (const obj of this.objects) {
      if (obj instanceof Phaser.Tweens.Tween) obj.remove();
      else obj.destroy();
    }
    this.objects = [];
  }
}
