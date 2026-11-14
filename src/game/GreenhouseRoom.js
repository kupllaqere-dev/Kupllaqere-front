import Phaser from "phaser";
import { bakeGraphics } from "./bakeGraphics";

/**
 * The Farm's scenery: the inside of a cosy wooden greenhouse, drawn in code
 * instead of loaded from an image. The planting shelf (PlanterSystem) stands
 * against the middle of the back wall; this paints everything around it.
 *
 * It is built in layers so players sort against it properly:
 *   - the room itself (plank walls, wainscot, beams, windows, the door,
 *     floorboards, the rug) is one baked texture behind everything;
 *   - each prop standing on the floor (hay bales, fertilizer sacks, the
 *     armchair and side table) is its own baked texture at the depth of its
 *     base, so someone walking in front of it is drawn over it;
 *   - the lamps' glow, the window light and the string lights sit just above
 *     the shelf but below anyone walking on the floor, added on top of the
 *     colours so the room reads as warmly lit.
 *
 * Every random choice comes from a fixed seed, so the room is the same on
 * every visit.
 */

// ── Palette ──────────────────────────────────────────────────────────
const PLANK_TONES = [0x7a5232, 0x84593a, 0x6f4a2c, 0x7f5534];
const WALL_SEAM   = 0x3c2512;
const WAINSCOT    = 0x5e3d22;
const RAIL        = 0x9c6b3e;
const RAIL_EDGE   = 0xd29a5c;
const BEAM        = 0x4a2e17;
const BEAM_LIT    = 0x6b4424;
const FLOOR_TONES = [0x8a5d36, 0x7f5431, 0x93653c, 0x845833];
const FLOOR_SEAM  = 0x3f2713;
const FRAME       = 0x5a3a1f;
const FRAME_LIT   = 0x8f6038;
const SKY_TOP     = 0xa9d8ef;
const SKY_LOW     = 0xe6f3df;
const HILL        = 0x86b86a;
const BUSH        = 0x5e9a4b;
const BUSH_DARK   = 0x3f7536;
const DOOR        = 0x6b4325;
const DOOR_LIT    = 0x85593a;
const BRASS       = 0xd8b05a;
const HAY         = 0xdbb45a;
const HAY_LIT     = 0xf0d483;
const HAY_DARK    = 0xa98336;
const TWINE       = 0x7a5a2a;
const BURLAP      = 0xc8a878;
const BURLAP_DARK = 0x9c7f53;
const BURLAP_LIT  = 0xdcc196;
const RUG         = 0x9b3b2e;
const RUG_DARK    = 0x6f261d;
const RUG_GOLD    = 0xd6a94a;
const CUSHION     = 0x3f6e5a;
const LEAF        = 0x4f8a3a;
const LEAF_LIT    = 0x74b052;
const TERRACOTTA  = 0xc0653a;
const WARM        = 0xffc278; // lamp light
const DAYLIGHT    = 0xfff3d6; // window light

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

/**
 * Soft round glow: many faint circles, brightest in the middle. Enough steps
 * that the edges between them don't show as rings.
 */
function glow(g, x, y, radius, color, strength = 1) {
  const steps = 40;
  for (let i = 0; i < steps; i++) {
    g.fillStyle(color, 0.012 * strength);
    g.fillCircle(x, y, radius * (1 - i / steps));
  }
}

export default class GreenhouseRoom {
  /**
   * @param {Phaser.Scene} scene
   * @param {object} opts
   * @param {number} opts.width       map width
   * @param {number} opts.height      map height
   * @param {number} opts.floorY      where the back wall meets the floor
   * @param {number} opts.shelfLeft   the shelf's left edge — props keep clear of it
   * @param {number} opts.shelfRight  the shelf's right edge
   */
  constructor(scene, { width, height, floorY, shelfLeft, shelfRight }) {
    this.scene  = scene;
    this.W      = width;
    this.H      = height;
    this.floorY = floorY;
    this.objects = [];

    // Where things stand along the walls.
    this.leftWindow  = { x: 40, y: 130, w: Math.min(250, shelfLeft - 80), h: 400 };
    this.rightWindow = { x: shelfRight + 70, y: 130, w: 250, h: 380 };
    this.door        = { x: width - 250, y: floorY - 540, w: 220, h: 540 };

    const all = { x: 0, y: 0, width, height };
    this.objects.push(bakeGraphics(scene, (g) => this._drawRoom(g), all, -9));

    // Along the right wall, left to right: the sacks, the armchair and its
    // table, then the door.
    this._prop((g) => this._drawHay(g, 18, floorY + 22), { x: 0, y: floorY - 200, width: 340, height: 240 }, floorY + 22);
    this._prop((g) => this._drawSacks(g, shelfRight + 14, floorY + 18), { x: shelfRight, y: floorY - 150, width: 190, height: 180 }, floorY + 18);
    this._sackLabels(scene, shelfRight + 14, floorY + 18);
    const chairX = shelfRight + 245;
    this._prop((g) => this._drawChairAndTable(g, chairX, floorY + 20), { x: chairX - 90, y: floorY - 230, width: 270, height: 270 }, floorY + 20);

    const lights = bakeGraphics(scene, (g) => this._drawLight(g), all, floorY + 1);
    lights.setBlendMode(Phaser.BlendModes.ADD);
    this.objects.push(lights);
    this.objects.push(bakeGraphics(scene, (g) => this._drawStringLights(g), { x: 0, y: 0, width, height: 120 }, floorY + 1.1));
  }

  _prop(draw, bounds, depth) {
    this.objects.push(bakeGraphics(this.scene, draw, bounds, depth));
  }

  // ── The room ───────────────────────────────────────────────────────

  _drawRoom(g) {
    const rand = mulberry32(0x6ee5);
    const { W, H, floorY } = this;
    const railY = floorY - 250;

    // Plank wall, floor to ceiling.
    let x = 0;
    while (x < W) {
      const w = 44 + Math.round(rand() * 18);
      g.fillStyle(PLANK_TONES[(rand() * PLANK_TONES.length) | 0], 1);
      g.fillRect(x, 0, w, floorY);
      for (let i = 0; i < 6; i++) {
        const gy = rand() * railY;
        const len = 60 + rand() * 180;
        g.lineStyle(1, WALL_SEAM, 0.12 + rand() * 0.12);
        g.lineBetween(x + 6 + rand() * (w - 12), gy, x + 6 + rand() * (w - 12), gy + len);
      }
      g.fillStyle(0xffffff, 0.04);
      g.fillRect(x + 2, 0, 3, floorY);
      g.lineStyle(2, WALL_SEAM, 0.7);
      g.lineBetween(x, 0, x, floorY);
      // Nail heads where the planks meet the beams.
      g.fillStyle(0x2a1a0c, 0.7);
      g.fillCircle(x + w / 2, 62, 2);
      g.fillCircle(x + w / 2, railY - 8, 2);
      x += w;
    }

    // Wainscot: horizontal boards under a chair rail.
    for (let y = railY; y < floorY; y += 36) {
      g.fillStyle(rand() < 0.5 ? WAINSCOT : 0x664328, 1);
      g.fillRect(0, y, W, 36);
      g.lineStyle(2, WALL_SEAM, 0.75);
      g.lineBetween(0, y, W, y);
      for (let sx = rand() * 300; sx < W; sx += 260 + rand() * 160) {
        g.lineBetween(sx, y, sx, y + 36);
      }
    }
    g.fillStyle(RAIL, 1);
    g.fillRect(0, railY - 10, W, 14);
    g.fillStyle(RAIL_EDGE, 0.7);
    g.fillRect(0, railY - 10, W, 2.5);
    g.fillStyle(WALL_SEAM, 0.8);
    g.fillRect(0, railY + 2, W, 2);

    // Ceiling beam and rafter ends.
    g.fillStyle(BEAM, 1);
    g.fillRect(0, 0, W, 50);
    g.fillStyle(BEAM_LIT, 1);
    g.fillRect(0, 44, W, 6);
    for (let rx = 60; rx < W; rx += 220) {
      g.fillStyle(0x3a2311, 1);
      g.fillRect(rx - 16, 50, 32, 22);
      g.fillStyle(BEAM_LIT, 0.8);
      g.fillRect(rx - 16, 50, 32, 3);
    }

    this._drawWindow(g, this.leftWindow, rand);
    this._drawWindow(g, this.rightWindow, rand);
    this._drawDoor(g);
    this._drawTools(g);
    // Hung low over the hay rather than in front of the window, whose glass
    // its glow would wash out.
    this._drawPendant(g, this.leftWindow.x + this.leftWindow.w / 2, 570);
    this._drawPendant(g, this.door.x - 50, 180);

    // Floorboards, getting deeper toward the camera.
    let y = floorY;
    let row = 0;
    while (y < H) {
      const h = 20 + row * 5;
      g.fillStyle(FLOOR_TONES[row % FLOOR_TONES.length], 1);
      g.fillRect(0, y, W, h);
      g.fillStyle(0xffffff, 0.05);
      g.fillRect(0, y + 1, W, 2);
      g.lineStyle(2, FLOOR_SEAM, 0.8);
      g.lineBetween(0, y, W, y);
      for (let sx = rand() * 240; sx < W; sx += 180 + rand() * 220) {
        g.lineBetween(sx, y, sx, y + h);
      }
      for (let i = 0; i < 10; i++) {
        g.lineStyle(1, FLOOR_SEAM, 0.18);
        const gx = rand() * W;
        g.lineBetween(gx, y + 4 + rand() * (h - 8), gx + 40 + rand() * 120, y + 4 + rand() * (h - 8));
      }
      y += h;
      row++;
    }

    // Skirting board and the shadow it throws on the floor.
    g.fillStyle(0x000000, 0.25);
    g.fillRect(0, floorY, W, 10);
    g.fillStyle(BEAM, 1);
    g.fillRect(0, floorY - 16, W, 16);
    g.fillStyle(BEAM_LIT, 0.9);
    g.fillRect(0, floorY - 16, W, 2.5);

    this._drawRug(g);
    this._drawDoormat(g);

    // Loose straw by the hay.
    g.lineStyle(1.5, HAY, 0.8);
    for (let i = 0; i < 60; i++) {
      const sx = 10 + rand() * 360;
      const sy = floorY + 14 + rand() * 50;
      const a = rand() * Math.PI;
      const l = 6 + rand() * 12;
      g.lineBetween(sx, sy, sx + Math.cos(a) * l, sy + Math.sin(a) * l * 0.4);
    }
  }

  /** A many-paned window looking out over the garden, with a planted sill. */
  _drawWindow(g, { x, y, w, h }, rand) {
    const border = 14;
    const gx = x + border, gy = y + border, gw = w - border * 2, gh = h - border * 2;

    // Sky, banded so it reads as a gradient.
    const bands = 12;
    for (let i = 0; i < bands; i++) {
      g.fillStyle(mix(SKY_TOP, SKY_LOW, i / (bands - 1)), 1);
      g.fillRect(gx, gy + (gh * i) / bands, gw, gh / bands + 1);
    }
    // The garden outside: a hill, then bushes along the bottom — all kept
    // inside the glass, since nothing clips the drawing to it.
    g.fillStyle(HILL, 1);
    g.fillEllipse(gx + gw * 0.45, gy + gh * 0.82, gw * 0.95, gh * 0.35);
    for (let i = 0; i < 9; i++) {
      const r = 18 + rand() * 22;
      const bx = gx + r + rand() * (gw - r * 2);
      for (const [dx, color] of [[4, BUSH_DARK], [0, BUSH]]) {
        g.fillStyle(color, 1);
        g.beginPath();
        g.slice(Math.min(bx + dx, gx + gw - r), gy + gh, r, Math.PI, Math.PI * 2, false);
        g.fillPath();
      }
    }

    // Glare streaks.
    g.fillStyle(0xffffff, 0.18);
    g.fillPoints([
      { x: gx + gw * 0.15, y: gy }, { x: gx + gw * 0.3, y: gy },
      { x: gx, y: gy + gh * 0.45 }, { x: gx, y: gy + gh * 0.2 },
    ], true);
    g.fillPoints([
      { x: gx + gw * 0.7, y: gy }, { x: gx + gw * 0.76, y: gy },
      { x: gx + gw * 0.3, y: gy + gh * 0.7 }, { x: gx + gw * 0.25, y: gy + gh * 0.7 },
    ], true);

    // Frame and muntins: 3 across, 4 down.
    g.fillStyle(FRAME, 1);
    g.fillRect(x, y, w, border);
    g.fillRect(x, y + h - border, w, border);
    g.fillRect(x, y, border, h);
    g.fillRect(x + w - border, y, border, h);
    for (let i = 1; i < 3; i++) g.fillRect(gx + (gw * i) / 3 - 3, gy, 6, gh);
    for (let i = 1; i < 4; i++) g.fillRect(gx, gy + (gh * i) / 4 - 3, gw, 6);
    g.lineStyle(2, FRAME_LIT, 0.8);
    g.strokeRect(x + 1, y + 1, w - 2, h - 2);
    g.lineStyle(2, WALL_SEAM, 0.8);
    g.strokeRect(gx, gy, gw, gh);

    // Sill with a row of little pots on it.
    const sillY = y + h;
    g.fillStyle(RAIL, 1);
    g.fillRect(x - 14, sillY, w + 28, 14);
    g.fillStyle(RAIL_EDGE, 0.7);
    g.fillRect(x - 14, sillY, w + 28, 2.5);
    g.fillStyle(0x000000, 0.25);
    g.fillRect(x - 10, sillY + 14, w + 20, 6);
    for (let px = x + 30; px < x + w - 20; px += 62) {
      this._smallPot(g, px, sillY, rand);
    }
  }

  _smallPot(g, cx, baseY, rand) {
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (rand() - 0.5) * 2.2;
      const l = 14 + rand() * 12;
      g.fillStyle(rand() < 0.5 ? LEAF : LEAF_LIT, 1);
      g.fillEllipse(cx + Math.cos(a) * l * 0.6, baseY - 20 + Math.sin(a) * l * 0.6, 10, 16);
    }
    g.fillStyle(TERRACOTTA, 1);
    g.fillPoints([
      { x: cx - 12, y: baseY - 20 }, { x: cx + 12, y: baseY - 20 },
      { x: cx + 9, y: baseY }, { x: cx - 9, y: baseY },
    ], true);
    g.fillStyle(0xcf7346, 1);
    g.fillRect(cx - 14, baseY - 22, 28, 5);
  }

  /** Plank door with a Z-brace, a round window and a brass handle. */
  _drawDoor(g) {
    const { x, y, w, h } = this.door;
    const trim = 16;
    g.fillStyle(FRAME, 1);
    g.fillRect(x - trim, y - trim, w + trim * 2, h + trim);
    g.fillStyle(FRAME_LIT, 0.8);
    g.fillRect(x - trim, y - trim, w + trim * 2, 3);

    const planks = 5;
    for (let i = 0; i < planks; i++) {
      g.fillStyle(i % 2 ? DOOR : DOOR_LIT, 1);
      g.fillRect(x + (w * i) / planks, y, w / planks, h);
      g.lineStyle(2, WALL_SEAM, 0.8);
      g.lineBetween(x + (w * i) / planks, y, x + (w * i) / planks, y + h);
    }
    // Z-brace.
    g.fillStyle(FRAME, 1);
    g.fillRect(x + 6, y + h * 0.3, w - 12, 18);
    g.fillRect(x + 6, y + h * 0.78, w - 12, 18);
    g.fillPoints([
      { x: x + 6, y: y + h * 0.78 }, { x: x + 30, y: y + h * 0.78 + 18 },
      { x: x + w - 6, y: y + h * 0.3 + 18 }, { x: x + w - 30, y: y + h * 0.3 },
    ], true);

    // Round window near the top.
    const cx = x + w / 2, cy = y + 90;
    g.fillStyle(FRAME, 1);
    g.fillCircle(cx, cy, 46);
    g.fillStyle(SKY_TOP, 1);
    g.fillCircle(cx, cy, 36);
    g.fillStyle(BUSH, 1);
    g.fillEllipse(cx, cy + 30, 70, 30);
    // Redraw the ring so the bush stays inside the glass.
    g.lineStyle(12, FRAME, 1);
    g.strokeCircle(cx, cy, 42);
    g.fillStyle(FRAME, 1);
    g.fillRect(cx - 3, cy - 36, 6, 72);
    g.fillRect(cx - 36, cy - 3, 72, 6);
    g.fillStyle(0xffffff, 0.2);
    g.fillEllipse(cx - 14, cy - 14, 18, 10);

    // Handle and hinges.
    g.fillStyle(BRASS, 1);
    g.fillCircle(x + w - 30, y + h * 0.56, 9);
    g.fillStyle(0x8a6a2a, 1);
    g.fillCircle(x + w - 30, y + h * 0.56, 4);
    g.fillStyle(0x2a1a0c, 1);
    for (const hy of [y + 40, y + h - 70]) g.fillRect(x - 4, hy, 34, 10);
  }

  /** A rake and a spade hung on pegs beside the door. */
  _drawTools(g) {
    const x = this.door.x + this.door.w + 50;
    if (x > this.W - 20) return;
    const top = this.floorY - 470;
    g.fillStyle(FRAME, 1);
    g.fillRect(x - 30, top, 70, 14);
    for (const [tx, kind] of [[x - 12, "rake"], [x + 22, "spade"]]) {
      g.fillStyle(0x8a6239, 1);
      g.fillRect(tx - 3, top + 10, 6, 250);
      g.fillStyle(0x7d8a8f, 1);
      if (kind === "rake") {
        g.fillRect(tx - 18, top + 256, 36, 6);
        for (let i = 0; i < 6; i++) g.fillRect(tx - 17 + i * 6.5, top + 262, 3, 16);
      } else {
        g.fillRoundedRect(tx - 14, top + 256, 28, 44, 8);
      }
    }
  }

  /** A pendant lamp on a cord from the ceiling beam. Its glow is in _drawLight. */
  _drawPendant(g, x, drop) {
    g.lineStyle(2, 0x1c120a, 1);
    g.lineBetween(x, 50, x, drop);
    g.fillStyle(0x2f4a3a, 1);
    g.fillPoints([
      { x: x - 10, y: drop }, { x: x + 10, y: drop },
      { x: x + 34, y: drop + 36 }, { x: x - 34, y: drop + 36 },
    ], true);
    g.fillStyle(0x4a6b56, 1);
    g.fillRect(x - 10, drop - 4, 20, 6);
    g.fillStyle(0xfff1c4, 1);
    g.fillEllipse(x, drop + 38, 26, 10);
    (this.lamps ??= []).push({ x, y: drop + 38 });
  }

  /** A big woven rug in front of the shelf, where everyone gathers. */
  _drawRug(g) {
    const cx = this.W * 0.42, cy = this.floorY + (this.H - this.floorY) * 0.55;
    const w = 900, h = (this.H - this.floorY) * 0.62;
    g.fillStyle(0x000000, 0.2);
    g.fillRoundedRect(cx - w / 2 + 6, cy - h / 2 + 6, w, h, 18);
    g.fillStyle(RUG_DARK, 1);
    g.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 18);
    g.fillStyle(RUG, 1);
    g.fillRoundedRect(cx - w / 2 + 10, cy - h / 2 + 8, w - 20, h - 16, 14);
    g.lineStyle(3, RUG_GOLD, 0.9);
    g.strokeRoundedRect(cx - w / 2 + 22, cy - h / 2 + 16, w - 44, h - 32, 10);
    g.lineStyle(2, RUG_GOLD, 0.6);
    g.strokeRoundedRect(cx - w / 2 + 34, cy - h / 2 + 24, w - 68, h - 48, 8);
    // Diamond motif along the middle.
    for (let dx = -w / 2 + 90; dx <= w / 2 - 90; dx += 90) {
      g.fillStyle(dx % 180 === 0 ? RUG_GOLD : RUG_DARK, 0.85);
      g.fillPoints([
        { x: cx + dx, y: cy - 16 }, { x: cx + dx + 22, y: cy },
        { x: cx + dx, y: cy + 16 }, { x: cx + dx - 22, y: cy },
      ], true);
    }
    // Fringe at the ends.
    g.lineStyle(2, 0xe9d3a4, 0.8);
    for (let fy = cy - h / 2 + 10; fy < cy + h / 2 - 8; fy += 7) {
      g.lineBetween(cx - w / 2 - 10, fy, cx - w / 2, fy);
      g.lineBetween(cx + w / 2, fy, cx + w / 2 + 10, fy);
    }
  }

  _drawDoormat(g) {
    const { x, w } = this.door;
    const y = this.floorY + 14;
    g.fillStyle(0x000000, 0.2);
    g.fillRoundedRect(x + 4, y + 4, w, 34, 6);
    g.fillStyle(0x8c6a3c, 1);
    g.fillRoundedRect(x, y, w, 34, 6);
    g.lineStyle(1.5, 0x6b4f2a, 0.8);
    for (let lx = x + 8; lx < x + w - 4; lx += 6) g.lineBetween(lx, y + 4, lx, y + 30);
  }

  // ── Props on the floor ─────────────────────────────────────────────

  /** Three hay bales stacked in the corner. `base` is where they touch the floor. */
  _drawHay(g, x, base) {
    const rand = mulberry32(0x4a1);
    const bale = (bx, by, bw, bh) => {
      g.fillStyle(0x000000, 0.25);
      g.fillEllipse(bx + bw / 2, by + bh, bw * 1.05, 14);
      g.fillStyle(HAY_DARK, 1);
      g.fillRoundedRect(bx, by, bw, bh, 10);
      g.fillStyle(HAY, 1);
      g.fillRoundedRect(bx + 3, by + 3, bw - 6, bh - 10, 8);
      g.fillStyle(HAY_LIT, 0.8);
      g.fillRoundedRect(bx + 6, by + 4, bw - 12, 10, 5);
      // Straw texture.
      for (let i = 0; i < 70; i++) {
        g.lineStyle(1.2, rand() < 0.5 ? HAY_DARK : HAY_LIT, 0.7);
        const sx = bx + 6 + rand() * (bw - 12);
        const sy = by + 8 + rand() * (bh - 16);
        g.lineBetween(sx, sy, sx + (rand() - 0.5) * 18, sy + (rand() - 0.3) * 6);
      }
      // Twine.
      g.fillStyle(TWINE, 1);
      g.fillRect(bx + bw * 0.28, by, 4, bh);
      g.fillRect(bx + bw * 0.68, by, 4, bh);
      // Stray straws poking out of the top.
      g.lineStyle(1.5, HAY_LIT, 0.9);
      for (let i = 0; i < 10; i++) {
        const sx = bx + 8 + rand() * (bw - 16);
        g.lineBetween(sx, by + 4, sx + (rand() - 0.5) * 14, by - 6 - rand() * 8);
      }
    };
    bale(x, base - 84, 150, 84);
    bale(x + 150, base - 84, 150, 84);
    bale(x + 70, base - 168, 150, 84);
  }

  /** Fertilizer sacks: two standing, one slumped across them. */
  _drawSacks(g, x, base) {
    const sack = (sx, sy, sw, sh) => {
      g.fillStyle(0x000000, 0.25);
      g.fillEllipse(sx + sw / 2, sy + sh, sw * 1.1, 12);
      g.fillStyle(BURLAP_DARK, 1);
      g.fillRoundedRect(sx, sy, sw, sh, 14);
      g.fillStyle(BURLAP, 1);
      g.fillRoundedRect(sx + 3, sy + 3, sw - 8, sh - 8, 12);
      g.fillStyle(BURLAP_LIT, 0.7);
      g.fillRoundedRect(sx + 8, sy + 6, sw * 0.3, sh - 20, 8);
      // Folded, tied top.
      g.fillStyle(BURLAP_DARK, 1);
      g.fillRect(sx + 6, sy + 4, sw - 12, 10);
      g.fillStyle(TWINE, 1);
      g.fillRect(sx + 8, sy + 16, sw - 16, 4);
      // Label patch with a leaf.
      g.fillStyle(0xf1e6c8, 1);
      g.fillRoundedRect(sx + sw * 0.14, sy + sh * 0.38, sw * 0.72, sh * 0.42, 5);
      g.fillStyle(LEAF, 1);
      g.fillEllipse(sx + sw / 2, sy + sh * 0.52, 18, 12);
      g.lineStyle(1.5, BURLAP_DARK, 0.5);
      for (let i = 0; i < 8; i++) {
        g.lineBetween(sx + 6, sy + 24 + i * (sh - 30) / 8, sx + sw - 8, sy + 26 + i * (sh - 30) / 8);
      }
    };
    sack(x, base - 112, 76, 112);
    sack(x + 74, base - 104, 72, 104);
    sack(x + 30, base - 150, 84, 62);
  }

  /** "GROW" printed on the two standing sacks, under the leaf. */
  _sackLabels(scene, x, base) {
    for (const [lx, top, h] of [[x + 38, base - 112, 112], [x + 110, base - 104, 104]]) {
      this.objects.push(
        scene.add
          .text(lx, top + h * 0.66, "GROW+", {
            fontFamily: FONT,
            fontSize: "10px",
            fontStyle: "bold",
            color: "#5a3a1f",
          })
          .setOrigin(0.5)
          .setDepth(base + 0.01),
      );
    }
  }

  /** A cushioned wooden armchair with a little side table, mug and lantern. */
  _drawChairAndTable(g, cx, base) {
    // Chair.
    const cw = 130;
    const left = cx - cw / 2;
    g.fillStyle(0x000000, 0.25);
    g.fillEllipse(cx, base, cw * 1.15, 16);
    g.fillStyle(FRAME, 1);
    g.fillRect(left + 8, base - 70, 10, 70);
    g.fillRect(left + cw - 18, base - 70, 10, 70);
    // Back with slats.
    g.fillStyle(DOOR_LIT, 1);
    g.fillRoundedRect(left + 4, base - 200, cw - 8, 18, 6);
    for (let i = 0; i < 4; i++) {
      g.fillRect(left + 18 + i * ((cw - 44) / 3), base - 184, 10, 90);
    }
    g.fillStyle(FRAME, 1);
    g.fillRect(left, base - 200, 12, 130);
    g.fillRect(left + cw - 12, base - 200, 12, 130);
    // Cushion, seat and arms.
    // Plaid back cushion, small enough that the slats show above it.
    const bx = left + 18, by = base - 152, bw = cw - 36, bh = 46;
    g.fillStyle(CUSHION, 1);
    g.fillRoundedRect(bx, by, bw, bh, 12);
    g.lineStyle(3, 0x2c5242, 0.8);
    for (let lx = bx + 14; lx < bx + bw - 6; lx += 16) g.lineBetween(lx, by + 4, lx, by + bh - 4);
    g.lineStyle(3, 0xd6a94a, 0.55);
    g.lineBetween(bx + 6, by + bh / 2, bx + bw - 6, by + bh / 2);
    g.fillStyle(0x56907a, 0.6);
    g.fillRoundedRect(bx + 6, by + 3, bw - 12, 8, 4);
    g.fillStyle(DOOR_LIT, 1);
    g.fillRoundedRect(left - 2, base - 96, cw + 4, 22, 6);
    g.fillStyle(CUSHION, 1);
    g.fillRoundedRect(left + 8, base - 110, cw - 16, 20, 8);
    g.fillStyle(FRAME_LIT, 1);
    g.fillRoundedRect(left - 8, base - 128, 18, 10, 4);
    g.fillRoundedRect(left + cw - 10, base - 128, 18, 10, 4);
    g.fillStyle(FRAME, 1);
    g.fillRect(left - 4, base - 120, 8, 30);
    g.fillRect(left + cw - 4, base - 120, 8, 30);

    // Side table.
    const tx = left + cw + 50;
    g.fillStyle(0x000000, 0.22);
    g.fillEllipse(tx, base, 70, 10);
    g.fillStyle(FRAME, 1);
    g.fillRect(tx - 4, base - 84, 8, 84);
    g.fillRect(tx - 24, base - 6, 48, 6);
    g.fillStyle(DOOR_LIT, 1);
    g.fillEllipse(tx, base - 86, 76, 14);
    g.fillStyle(FRAME_LIT, 0.8);
    g.fillEllipse(tx, base - 88, 70, 8);
    // Mug.
    g.fillStyle(0xe8dccb, 1);
    g.fillRoundedRect(tx - 26, base - 108, 18, 20, 3);
    g.lineStyle(3, 0xe8dccb, 1);
    g.strokeCircle(tx - 6, base - 98, 5);
    g.lineStyle(1.5, 0xffffff, 0.35);
    g.lineBetween(tx - 20, base - 114, tx - 22, base - 124);
    g.lineBetween(tx - 14, base - 114, tx - 12, base - 126);
    // Lantern.
    g.fillStyle(0x2b2620, 1);
    g.fillRect(tx + 4, base - 132, 26, 6);
    g.fillRect(tx + 4, base - 96, 26, 6);
    g.fillStyle(0xffd27a, 1);
    g.fillRect(tx + 7, base - 126, 20, 30);
    g.lineStyle(2, 0x2b2620, 1);
    g.strokeRect(tx + 7, base - 126, 20, 30);
    g.lineBetween(tx + 17, base - 126, tx + 17, base - 96);
    g.lineStyle(2, 0x2b2620, 1);
    g.strokeCircle(tx + 17, base - 138, 6);
    (this.lamps ??= []).push({ x: tx + 17, y: base - 112, small: true });
  }

  // ── Light ──────────────────────────────────────────────────────────

  /** Lamp glow and window light, added over the colours below. */
  _drawLight(g) {
    // Daylight falling from each window's sill to the floor. It starts below
    // the glass so the view outside keeps its colour.
    for (const win of [this.leftWindow, this.rightWindow]) {
      const sill = win.y + win.h + 20;
      for (const [spread, alpha] of [[0, 0.06], [30, 0.04], [60, 0.025]]) {
        g.fillStyle(DAYLIGHT, alpha);
        g.fillPoints([
          { x: win.x + 14, y: sill },
          { x: win.x + win.w - 14, y: sill },
          { x: win.x + win.w + 140 + spread, y: this.H },
          { x: win.x + 80 - spread, y: this.H },
        ], true);
      }
    }

    // Warm pools under the lamps, and a wash of light over the shelf.
    for (const lamp of this.lamps ?? []) {
      glow(g, lamp.x, lamp.y, lamp.small ? 110 : 260, WARM, lamp.small ? 1.2 : 1.4);
      if (!lamp.small) {
        g.fillStyle(WARM, 0.05);
        g.fillEllipse(lamp.x, this.floorY + 40, 360, 70);
      }
    }
    glow(g, this.W * 0.42, this.floorY - 420, 760, WARM, 0.55);
  }

  /** Fairy lights draped along the ceiling beam, over the top of the shelf. */
  _drawStringLights(g) {
    const rand = mulberry32(0xb01b);
    const colors = [0xffd27a, 0xffb36b, 0xfff0b0, 0xffc9a0];
    const spans = 9;
    const spanW = this.W / spans;
    for (let s = 0; s < spans; s++) {
      const x0 = s * spanW;
      // Shallow enough that the bulbs stay on the beam, above the top of the
      // shelf and its name plaque.
      const sag = 12 + rand() * 6;
      const at = (t) => ({ x: x0 + t * spanW, y: 10 + Math.sin(t * Math.PI) * sag });

      g.lineStyle(1.5, 0x1c120a, 0.9);
      g.beginPath();
      g.moveTo(at(0).x, at(0).y);
      for (let t = 0.05; t <= 1.001; t += 0.05) g.lineTo(at(t).x, at(t).y);
      g.strokePath();

      for (let t = 0.1; t < 1; t += 0.16) {
        const p = at(t);
        const c = colors[(rand() * colors.length) | 0];
        g.fillStyle(c, 0.25);
        g.fillCircle(p.x, p.y + 6, 10);
        g.fillStyle(c, 1);
        g.fillEllipse(p.x, p.y + 6, 7, 10);
        g.fillStyle(0xffffff, 0.8);
        g.fillCircle(p.x - 1, p.y + 4, 1.5);
      }
    }
  }

  destroy() {
    for (const obj of this.objects) obj.destroy();
    this.objects = [];
  }
}
