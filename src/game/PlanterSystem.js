import Phaser from "phaser";
import { bakeGraphics } from "./bakeGraphics";
import { ensureThumbnailTexture } from "./avatar/avatarThumbnail";

/**
 * The Farm's planting shelf: a tall wooden greenhouse bookcase, 10 cubbies
 * wide and 6 high, with a terracotta pot standing in every cubby. The Farm is
 * shared — every visitor sees the same shelf, sows into any empty pot, and
 * harvests only what they sowed themselves. Anyone else's plant can be clicked
 * to destroy it, unless it was sown with a Protection Potion.
 *
 * Drawn straight on, with no perspective: every cubby is the same size, so a
 * slot's rectangle is all its geometry. The timber, the back boards, the ivy
 * and the empty pots never change, so they are baked into one texture; only
 * the plants, their owner tags and the hover/ripeness tints are live.
 *
 * The shelf is a view over server state: plots are loaded with load() and kept
 * current with setPlot()/remove() as other players act; sowing, harvesting and
 * destroying are requests the caller makes on the player's behalf (see
 * Game.jsx). Each plot carries its own ripening time — Fertilizer shortens it —
 * measured against the server's clock rather than the scene's, so crops keep
 * growing while their owner is elsewhere or logged out.
 *
 * Above every occupied pot floats the owner's avatar in a circle with their
 * name under it and a badge for each buff the plant was sown with; the time
 * left to ripen is chalked on the pot itself.
 *
 * Plant art is placeholder emoji rendered as Text so the growth stages read at
 * a glance until real sprites exist.
 */

export const COLS = 10;
export const ROWS = 6;
/** Plots are numbered row by row from the top-left: 0-9 is the top shelf. */
export const PLOT_COUNT = COLS * ROWS; // must match PLOT_COUNT in fv-game-back/lib/farm.js

/**
 * Default growing times. The server sends its own values with the farm (see
 * GROW_MS and FERTILIZED_GROW_MS in fv-game-back/lib/farm.js); these are the
 * fallback the seed picker shows before that arrives. Each plot ripens at the
 * `readyAt` the server gave it, never by these.
 */
export const GROW_MS = 60_000;
export const FERTILIZED_GROW_MS = 40_000;

/** Badges shown on a plot's marker for the buffs it was sown with. */
export const BUFF_BADGES = { fertilized: "⚡", shielded: "🛡️" };

/**
 * How scarce each seed is in the Garden. The drop weights themselves are the
 * server's business (fv-game-back/lib/seeds.js); this is the presentation side
 * of rarity — what a tier is called and the colour it is drawn in.
 */
export const SEED_RARITY = {
  common:    { label: "Common",    color: "#cfc3e8", hex: 0xcfc3e8 },
  uncommon:  { label: "Uncommon",  color: "#7ee6a8", hex: 0x7ee6a8 },
  rare:      { label: "Rare",      color: "#6fc3ff", hex: 0x6fc3ff },
  legendary: { label: "Legendary", color: "#ffcf4d", hex: 0xffcf4d },
};

export function getRarity(rarity) {
  return SEED_RARITY[rarity] || SEED_RARITY.common;
}

/**
 * Seed catalogue. Every seed takes the same minute to grow; what differs is the
 * payout — flowers sell for coins, the herbs are studied for XP instead — and
 * how often it turns up in the Garden, which is what `rarity` records. Ids and
 * rarities must match fv-game-back/lib/seeds.js, which decides what drops.
 */
export const SEEDS = [
  { id: "sunflower", name: "Sunflower", rarity: "common",     sprout: "🌱", icon: "🌻", reward: { type: "coins", amount: 500 } },
  { id: "tulip",     name: "Tulip",     rarity: "common",     sprout: "🌱", icon: "🌷", reward: { type: "coins", amount: 500 } },
  { id: "mint",      name: "Mint",      rarity: "common",     sprout: "🌱", icon: "🍃", reward: { type: "xp",    amount: 5000 } },
  { id: "chamomile", name: "Chamomile", rarity: "common",     sprout: "🌱", icon: "🌼", reward: { type: "xp",    amount: 5000 } },
  { id: "rose",      name: "Rose",      rarity: "uncommon",   sprout: "🌱", icon: "🌹", reward: { type: "coins", amount: 1200 } },
  { id: "sage",      name: "Sage",      rarity: "rare",       sprout: "🌱", icon: "🌿", reward: { type: "xp",    amount: 400 } },
  { id: "mandrake",  name: "Mandrake",  rarity: "legendary",  sprout: "🌱", icon: "🍀", reward: { type: "xp",    amount: 1500 } },
];

export function getSeed(seedId) {
  return SEEDS.find((s) => s.id === seedId) || SEEDS[0];
}

// ── Shelf geometry (world px) ────────────────────────────────────────
const SLOT_W  = 112; // inside of one cubby
const SLOT_H  = 118;
const DIVIDER = 8;   // upright between two cubbies
const BOARD   = 10;  // shelf board between two rows
const SIDE    = 26;  // outer side posts
const CROWN   = 40;  // top board and its moulding
const PLINTH  = 34;  // kick board along the floor
const OVERHANG = 12; // how far the crown sticks out past the sides

export const SHELF_W = SIDE * 2 + COLS * SLOT_W + (COLS - 1) * DIVIDER;
export const SHELF_H = CROWN + ROWS * SLOT_H + (ROWS - 1) * BOARD + PLINTH;

// ── Pot and plant (relative to a cubby's floor) ──────────────────────
const POT_H      = 28;
const POT_TOP_W  = 50;
const POT_BASE_W = 38;
const RIM_H      = 7;
const PLANT_PX   = 40; // font size of a fully grown plant
const THUMB_R    = 13; // radius of the owner's avatar on a plot's marker
const THUMB_PX   = 56; // resolution the avatar is baked at

const PLAQUE_W = 220;
const PLAQUE_H = 26;

// ── Palette ──────────────────────────────────────────────────────────
const WOOD_LIGHT = 0xb07a45; // board fronts catching the light
const WOOD       = 0x93613a;
const WOOD_DARK  = 0x6e4524;
const WOOD_DEEP  = 0x4b2d16;
const WOOD_SEAM  = 0x2f1b0c;
const WOOD_EDGE  = 0xd9a466;
const BACK       = 0x5a3a1f; // the back boards inside each cubby
const BACK_DARK  = 0x3b2412;

const POT       = 0xc0653a;
const POT_SHADE = 0x94482a;
const POT_LIT   = 0xde8a58;
const POT_RIM   = 0xcf7346;
const SOIL      = 0x3a2313;

const LEAF      = 0x4f8a3a;
const LEAF_LIT  = 0x74b052;
const LEAF_DARK = 0x35632a;
const VINE      = 0x3f6b2c;

const READY_TINT   = 0xffd34d;
const DESTROY_TINT = 0xff6b5a; // hovering someone else's plant you could pull up
const SHIELD_TINT  = 0x7fc8ff; // hovering someone else's protected plant

// Ring round the owner's avatar: gold for your own plants, blue for a
// protected one of somebody else's, white otherwise.
const RING_MINE   = 0xffd34d;
const RING_SHIELD = 0x7fc8ff;
const RING_OTHER  = 0xffffff;

const FONT = "Quicksand, Nunito, Poppins, sans-serif";

/** "45s" under a minute, "1:05" above. */
export function formatRemaining(ms) {
  const secs = Math.max(0, Math.ceil(ms / 1000));
  if (secs < 60) return `${secs}s`;
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
}

/** Shortens a name to fit under the marker without crowding its neighbours. */
function shortName(name, max = 12) {
  const chars = [...String(name || "Someone")];
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : chars.join("");
}

/**
 * Small deterministic PRNG. The grain and ivy must come out identical every
 * time the shelf is built, or it would look different on each visit.
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export default class PlanterSystem {
  /**
   * @param {Phaser.Scene} scene
   * @param {object}   opts
   * @param {number}   opts.centerX      world x of the shelf's centre
   * @param {number}   opts.bottom       world y of the floor the shelf stands on
   * @param {number}   opts.plotOffset   index of this shelf's first plot; plot indices
   *                                      in and out of this class are farm-wide
   * @param {string}   opts.name         text on the plaque on top
   * @param {string}   opts.localUserId  the player's own id — their plants are the
   *                                      ones they can harvest
   * @param {number}   opts.timeOffset   server clock minus local clock, in ms
   * @param {Function} opts.onPlotClick  (plotIndex, screenPos) => void — empty pot tapped
   * @param {Function} opts.onHarvest    (plotIndex) => void — one of the player's own
   *                                      ripe plots tapped; the caller confirms with
   *                                      the server, then calls collect() or
   *                                      cancelHarvest()
   * @param {Function} opts.onPlantClick (plotInfo, screenPos) => void — any other
   *                                      occupied pot tapped: someone else's plant,
   *                                      or one of the player's own still growing
   */
  constructor(scene, {
    centerX, bottom, plotOffset = 0, name = "GREENHOUSE",
    localUserId, timeOffset,
    onPlotClick, onHarvest, onPlantClick,
  }) {
    this.scene        = scene;
    this.onPlotClick  = onPlotClick;
    this.onHarvest    = onHarvest;
    this.onPlantClick = onPlantClick;
    this.localUserId  = localUserId != null ? String(localUserId) : null;
    this.plotOffset   = plotOffset;
    // How far the server's clock is ahead of this machine's. Keeps a plot from
    // looking ripe here a few seconds before the server will allow it.
    this.timeOffset   = timeOffset || 0;
    this.plots        = [];
    this.objects      = [];
    this.dynamicDirty = true;

    this.left   = Math.round(centerX - SHELF_W / 2);
    this.right  = this.left + SHELF_W;
    this.bottom = bottom;
    this.top    = bottom - SHELF_H;

    // The shelf stands against the back of the scene: everything on it sorts
    // behind anyone walking on the floor in front of it, matching the
    // y-as-depth convention in LocalPlayer/PlayerManager.
    this.baseDepth = bottom;

    this.dynamicGfx = this._track(scene.add.graphics().setDepth(this.baseDepth + 0.1));

    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        this.plots.push(this._buildPlot(scene, this.plotOffset + row * COLS + col, row, col));
      }
    }
    this._track(bakeGraphics(scene, (g) => this._drawStatic(g), this._artBounds(), this.baseDepth));
    this._buildPlaque(scene, name);
    this._drawDynamic();
  }

  // ── Geometry ───────────────────────────────────────────────────────

  /** Top-left corner of the inside of cubby (row, col). */
  _slotRect(row, col) {
    return {
      x: this.left + SIDE + col * (SLOT_W + DIVIDER),
      y: this.top + CROWN + row * (SLOT_H + BOARD),
      w: SLOT_W,
      h: SLOT_H,
    };
  }

  /** World rectangle covering the shelf, its overhanging crown and its shadow. */
  _artBounds() {
    const margin = OVERHANG + 24;
    return {
      x: this.left - margin,
      y: this.top - 4,
      width: SHELF_W + margin * 2,
      height: SHELF_H + 24,
    };
  }

  // ── Construction ───────────────────────────────────────────────────

  _track(obj) {
    this.objects.push(obj);
    return obj;
  }

  _buildPlot(scene, index, row, col) {
    const rect   = this._slotRect(row, col);
    const cx     = rect.x + rect.w / 2;
    const floorY = rect.y + rect.h;          // top of the board the pot stands on
    const potTop = floorY - POT_H;
    const plantBase = potTop + 5;             // the plant stands in the soil
    const depth  = this.baseDepth + 0.2;

    const zone = scene.add.zone(cx, rect.y + rect.h / 2, rect.w, rect.h);
    zone.setInteractive({ cursor: "pointer" });

    const hint = scene.add
      .text(cx, potTop - 16, "+", {
        fontFamily: FONT,
        fontSize: "20px",
        fontStyle: "bold",
        color: "#e8c89a",
      })
      .setOrigin(0.5)
      .setAlpha(0.7)
      .setStroke("#2a1809", 4)
      .setDepth(depth);

    const plant = scene.add
      .text(cx, plantBase, "", { fontSize: `${PLANT_PX}px` })
      .setOrigin(0.5, 1)
      .setDepth(depth + 0.01)
      .setVisible(false);

    // Time left, chalked on the face of the pot under its rim.
    const timer = scene.add
      .text(cx, potTop + RIM_H + (POT_H - RIM_H) / 2 + 1, "", {
        fontFamily: FONT,
        fontSize: "11px",
        fontStyle: "bold",
        color: "#fff6dd",
      })
      .setOrigin(0.5)
      .setStroke("#5a2412", 3)
      .setDepth(depth + 0.03)
      .setVisible(false);

    const marker = this._buildMarker(scene, cx, plantBase - PLANT_PX - 1, depth + 0.02);

    const plot = {
      index, row, col, rect, floorY,
      state: "empty", // "empty" | "growing" | "ready" | "harvesting"
      seedId: null,
      plantedAt: 0,
      readyAt: 0,
      ownerId: null,
      ownerName: null,
      fertilized: false,
      shielded: false,
      hovered: false,
      plantBase,
      zone, hint, plant, timer, marker,
      readyTween: null,
    };

    zone.on("pointerover", () => {
      plot.hovered = true;
      this.dynamicDirty = true;
    });
    zone.on("pointerout", () => {
      plot.hovered = false;
      this.dynamicDirty = true;
    });
    zone.on("pointerdown", (pointer) => {
      // Left click only — MovementManager already ignores the other buttons.
      if (pointer.button !== 0) return;
      const pos = { clientX: pointer.event.clientX, clientY: pointer.event.clientY };
      if (plot.state === "empty") {
        this.onPlotClick?.(index, pos);
      } else if (plot.state === "ready" && this._isMine(plot)) {
        this._requestHarvest(plot);
      } else if (plot.state === "growing" || plot.state === "ready") {
        this.onPlantClick?.(this._info(plot), pos);
      }
    });

    this._track(zone);
    this._track(hint);
    this._track(plant);
    this._track(timer);
    this._track(marker.container);
    return plot;
  }

  /**
   * The owner tag over a pot: their avatar in a ringed circle with their name
   * under it, sitting on top of the plant's full height. Built once per plot
   * and hidden while the pot is empty; _dressMarker() fills it in for whoever
   * sows there. Every cubby is its own column, so tags never overlap.
   */
  _buildMarker(scene, x, y, depth) {
    const nameY   = 0;
    const circleY = nameY - 13 - THUMB_R;

    const ring = scene.add.graphics();
    const avatar = scene.add
      .image(0, circleY, "__DEFAULT")
      .setDisplaySize(THUMB_R * 2, THUMB_R * 2)
      .setVisible(false);
    // Shown until the owner's avatar has been baked.
    const placeholder = scene.add
      .text(0, circleY, "?", { fontFamily: FONT, fontSize: "14px", fontStyle: "bold", color: "#d9cbb4" })
      .setOrigin(0.5);
    const name = scene.add
      .text(0, nameY, "", { fontFamily: FONT, fontSize: "11px", fontStyle: "bold", color: "#ffffff" })
      .setOrigin(0.5, 1)
      .setStroke("#1b120a", 4);
    const badges = scene.add
      .text(THUMB_R + 3, circleY, "", { fontSize: "12px" })
      .setOrigin(0, 0.5);

    const container = scene.add
      .container(x, y, [ring, avatar, placeholder, name, badges])
      .setDepth(depth)
      .setVisible(false);

    return { container, ring, avatar, placeholder, name, badges, circleY };
  }

  /** Puts the plot's current owner, buffs and ring colour on its marker. */
  _dressMarker(plot) {
    const m = plot.marker;
    const ownerName = plot.ownerName;

    m.name.setText(shortName(ownerName));
    m.badges.setText(
      [plot.fertilized && BUFF_BADGES.fertilized, plot.shielded && BUFF_BADGES.shielded]
        .filter(Boolean)
        .join(""),
    );

    const ringColor = this._isMine(plot) ? RING_MINE : plot.shielded ? RING_SHIELD : RING_OTHER;
    m.ring.clear();
    m.ring.fillStyle(0x2b2620, 0.9);
    m.ring.fillCircle(0, m.circleY, THUMB_R);
    m.ring.lineStyle(2.5, ringColor, 1);
    m.ring.strokeCircle(0, m.circleY, THUMB_R + 1);

    m.avatar.setVisible(false);
    m.placeholder.setVisible(true);
    m.container.setVisible(true);

    ensureThumbnailTexture(this.scene, ownerName, THUMB_PX).then((key) => {
      // The plot may have been cleared, re-sown or torn down in the meantime.
      if (!key || plot.ownerName !== ownerName || !m.avatar.scene) return;
      m.avatar.setTexture(key).setDisplaySize(THUMB_R * 2, THUMB_R * 2).setVisible(true);
      m.placeholder.setVisible(false);
    });
  }

  /** The name board on the crown. Its backing is baked; the text is live. */
  _buildPlaque(scene, name) {
    const text = this._track(
      scene.add
        .text(this.left + SHELF_W / 2, this.top + CROWN / 2, name, {
          fontFamily: FONT,
          fontSize: "15px",
          fontStyle: "bold",
          color: "#f4dcae",
        })
        .setOrigin(0.5)
        .setStroke("#2a1809", 3)
        .setDepth(this.baseDepth + 0.15),
    );
    const maxW = PLAQUE_W - 24;
    if (text.width > maxW) text.setScale(maxW / text.width);
  }

  _isMine(plot) {
    return !!this.localUserId && plot.ownerId != null && String(plot.ownerId) === this.localUserId;
  }

  /** What the caller needs to describe an occupied plot. */
  _info(plot) {
    return {
      plotIndex: plot.index,
      seedId: plot.seedId,
      ownerId: plot.ownerId,
      ownerName: plot.ownerName,
      plantedAt: plot.plantedAt,
      readyAt: plot.readyAt,
      fertilized: plot.fertilized,
      shielded: plot.shielded,
      ready: plot.state === "ready",
      mine: this._isMine(plot),
    };
  }

  /** A farm-wide plot as _info() describes it, or null if it's empty or not on this shelf. */
  plotInfo(index) {
    const plot = this._plotAt(index);
    if (!plot || plot.state === "empty") return null;
    return this._info(plot);
  }

  // ── Drawing ────────────────────────────────────────────────────────

  _drawStatic(g) {
    const rand = mulberry32(0x5eed);
    const { left, right, top, bottom } = this;
    const innerTop    = top + CROWN;
    const innerBottom = bottom - PLINTH;
    const innerLeft   = left + SIDE;
    const innerRight  = right - SIDE;

    // Shadow on the floor.
    g.fillStyle(0x000000, 0.25);
    g.fillEllipse(left + SHELF_W / 2, bottom + 4, SHELF_W * 1.04, 22);

    // Back boards: one panel behind every cubby, planked vertically.
    g.fillStyle(BACK, 1);
    g.fillRect(innerLeft, innerTop, innerRight - innerLeft, innerBottom - innerTop);
    for (let x = innerLeft + 22; x < innerRight; x += 22 + Math.round(rand() * 8)) {
      g.lineStyle(1.5, BACK_DARK, 0.55);
      g.lineBetween(x, innerTop, x, innerBottom);
    }
    this._grain(g, innerLeft, innerTop, innerRight - innerLeft, innerBottom - innerTop, true, BACK_DARK, 0.18, 260, rand);

    // Each cubby is shaded from the board above and the upright to its left,
    // so the back reads as recessed.
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const r = this._slotRect(row, col);
        for (const [h, a] of [[18, 0.18], [10, 0.2], [4, 0.25]]) {
          g.fillStyle(0x000000, a);
          g.fillRect(r.x, r.y, r.w, h);
        }
        for (const [w, a] of [[10, 0.12], [4, 0.18]]) {
          g.fillStyle(0x000000, a);
          g.fillRect(r.x, r.y, w, r.h);
        }
      }
    }

    // Uprights between the columns.
    for (let col = 1; col < COLS; col++) {
      const x = innerLeft + col * (SLOT_W + DIVIDER) - DIVIDER;
      g.fillStyle(WOOD, 1);
      g.fillRect(x, innerTop, DIVIDER, innerBottom - innerTop);
      g.fillStyle(WOOD_EDGE, 0.5);
      g.fillRect(x, innerTop, 1.5, innerBottom - innerTop);
      g.fillStyle(WOOD_DEEP, 0.7);
      g.fillRect(x + DIVIDER - 1.5, innerTop, 1.5, innerBottom - innerTop);
    }

    // Shelf boards between the rows.
    for (let row = 1; row < ROWS; row++) {
      const y = innerTop + row * (SLOT_H + BOARD) - BOARD;
      this._board(g, innerLeft, y, innerRight - innerLeft, BOARD, rand);
    }

    // Pots, before the frame so the frame's edges sit cleanly over them.
    for (const plot of this.plots) this._drawPot(g, plot);

    // Side posts.
    for (const x of [left, right - SIDE]) {
      g.fillStyle(WOOD_DARK, 1);
      g.fillRect(x, top, SIDE, SHELF_H);
      g.fillStyle(WOOD, 1);
      g.fillRect(x + 3, top, SIDE - 6, SHELF_H);
      this._grain(g, x + 3, top, SIDE - 6, SHELF_H, true, WOOD_DEEP, 0.25, 26, rand);
      g.fillStyle(WOOD_EDGE, 0.45);
      g.fillRect(x + 3, top, 2, SHELF_H);
      g.lineStyle(2, WOOD_SEAM, 0.7);
      g.strokeRect(x, top, SIDE, SHELF_H);
      // A couple of knots.
      for (let i = 0; i < 2; i++) {
        const ky = top + CROWN + rand() * (SHELF_H - CROWN - PLINTH);
        g.fillStyle(WOOD_DEEP, 0.6);
        g.fillEllipse(x + SIDE / 2, ky, 7, 12);
        g.fillStyle(WOOD_SEAM, 0.6);
        g.fillEllipse(x + SIDE / 2, ky, 3, 6);
      }
    }

    // Plinth along the floor, with a recessed kick strip.
    g.fillStyle(WOOD_DARK, 1);
    g.fillRect(left, innerBottom, SHELF_W, PLINTH);
    this._board(g, innerLeft, innerBottom, innerRight - innerLeft, 10, rand);
    g.fillStyle(WOOD_DEEP, 1);
    g.fillRect(left + SIDE, innerBottom + 14, SHELF_W - SIDE * 2, PLINTH - 18);
    g.lineStyle(2, WOOD_SEAM, 0.7);
    g.strokeRect(left, innerBottom, SHELF_W, PLINTH);

    // Crown: an overhanging top board with a moulding underneath.
    const cl = left - OVERHANG;
    const cw = SHELF_W + OVERHANG * 2;
    g.fillStyle(WOOD_DARK, 1);
    g.fillRect(left, top + 14, SHELF_W, CROWN - 14);
    this._grain(g, left, top + 14, SHELF_W, CROWN - 14, false, WOOD_DEEP, 0.3, 60, rand);
    g.fillStyle(WOOD_DEEP, 1);
    g.fillRect(left + 4, top + CROWN - 6, SHELF_W - 8, 6);
    g.fillStyle(WOOD_LIGHT, 1);
    g.fillRect(cl, top, cw, 16);
    this._grain(g, cl, top, cw, 16, false, WOOD_DARK, 0.35, 50, rand);
    g.fillStyle(WOOD_EDGE, 0.7);
    g.fillRect(cl, top, cw, 2.5);
    g.lineStyle(2, WOOD_SEAM, 0.75);
    g.strokeRect(cl, top, cw, 16);

    // Name plaque on the crown.
    const px = left + SHELF_W / 2 - PLAQUE_W / 2;
    const py = top + CROWN / 2 - PLAQUE_H / 2;
    g.fillStyle(WOOD_DEEP, 1);
    g.fillRoundedRect(px, py, PLAQUE_W, PLAQUE_H, 6);
    g.lineStyle(2, WOOD_EDGE, 0.75);
    g.strokeRoundedRect(px, py, PLAQUE_W, PLAQUE_H, 6);

    this._drawIvy(g, rand);
  }

  /** A horizontal board: lit front lip, grain, and a dark underside. */
  _board(g, x, y, w, h, rand) {
    g.fillStyle(WOOD_LIGHT, 1);
    g.fillRect(x, y, w, h);
    this._grain(g, x, y, w, h, false, WOOD_DARK, 0.35, Math.round(w / 40), rand);
    g.fillStyle(WOOD_EDGE, 0.7);
    g.fillRect(x, y, w, 2);
    g.fillStyle(WOOD_DEEP, 0.85);
    g.fillRect(x, y + h - 2, w, 2);
  }

  /** Faint wavering grain lines running along a piece of timber. */
  _grain(g, x, y, w, h, vertical, color, alpha, count, rand) {
    for (let i = 0; i < count; i++) {
      g.lineStyle(1, color, alpha * (0.5 + rand() * 0.5));
      const len = (vertical ? h : w) * (0.15 + rand() * 0.35);
      if (vertical) {
        const gx = x + rand() * w;
        const gy = y + rand() * (h - len);
        g.lineBetween(gx, gy, gx + (rand() - 0.5) * 2, gy + len);
      } else {
        const gx = x + rand() * (w - len);
        const gy = y + rand() * h;
        g.lineBetween(gx, gy, gx + len, gy + (rand() - 0.5) * 2);
      }
    }
  }

  /** A terracotta pot standing on its cubby's floor, filled with soil. */
  _drawPot(g, plot) {
    const cx = plot.rect.x + plot.rect.w / 2;
    const floor = plot.floorY;
    const top = floor - POT_H;

    g.fillStyle(0x000000, 0.3);
    g.fillEllipse(cx, floor - 1, POT_TOP_W + 6, 6);

    // Body, tapering toward the base, with a shaded right side.
    const body = [
      { x: cx - POT_TOP_W / 2 + 3, y: top + RIM_H },
      { x: cx + POT_TOP_W / 2 - 3, y: top + RIM_H },
      { x: cx + POT_BASE_W / 2, y: floor },
      { x: cx - POT_BASE_W / 2, y: floor },
    ];
    g.fillStyle(POT, 1);
    g.fillPoints(body, true);
    g.fillStyle(POT_SHADE, 0.8);
    g.fillPoints([
      { x: cx + 6, y: top + RIM_H },
      body[1],
      body[2],
      { x: cx + 4, y: floor },
    ], true);
    g.fillStyle(POT_LIT, 0.55);
    g.fillPoints([
      { x: body[0].x + 4, y: top + RIM_H },
      { x: body[0].x + 9, y: top + RIM_H },
      { x: body[3].x + 7, y: floor },
      { x: body[3].x + 3, y: floor },
    ], true);

    // Rim and the soil inside it.
    g.fillStyle(POT_RIM, 1);
    g.fillRoundedRect(cx - POT_TOP_W / 2, top, POT_TOP_W, RIM_H, 2);
    g.fillStyle(POT_LIT, 0.6);
    g.fillRect(cx - POT_TOP_W / 2 + 2, top + 1, POT_TOP_W - 4, 1.5);
    g.fillStyle(POT_SHADE, 0.9);
    g.fillRect(cx - POT_TOP_W / 2, top + RIM_H - 1.5, POT_TOP_W, 1.5);
    g.fillStyle(SOIL, 1);
    g.fillEllipse(cx, top + 1, POT_TOP_W - 8, 5);
  }

  /**
   * Ivy trailing down from the crown, hung along the uprights so it never
   * hides a pot — the shelf lives in a greenhouse.
   */
  _drawIvy(g, rand) {
    const anchors = [0, 2, 3, 5, 7, 8, 10].map((col) =>
      col === 0 ? this.left + SIDE / 2
        : col === COLS ? this.right - SIDE / 2
          : this.left + SIDE + col * (SLOT_W + DIVIDER) - DIVIDER / 2,
    );

    for (const ax of anchors) {
      const length = 60 + rand() * 170;
      const phase = rand() * Math.PI * 2;
      const sway = 4 + rand() * 5;
      const startY = this.top + 10;

      // The stem.
      g.lineStyle(2, VINE, 0.9);
      g.beginPath();
      g.moveTo(ax, startY);
      for (let d = 0; d <= length; d += 6) {
        g.lineTo(ax + Math.sin(phase + d / 22) * sway, startY + d);
      }
      g.strokePath();

      // Leaves alternating either side, getting smaller toward the tip.
      for (let d = 6; d <= length; d += 10 + rand() * 6) {
        const x = ax + Math.sin(phase + d / 22) * sway;
        const y = startY + d;
        const side = (Math.round(d / 10) % 2 === 0) ? -1 : 1;
        const size = 9 * (1 - (d / length) * 0.45);
        const lx = x + side * size * 0.6;
        g.fillStyle(LEAF_DARK, 0.9);
        g.fillEllipse(lx + side * 0.8, y + 1.2, size * 1.1, size * 0.8);
        g.fillStyle(rand() < 0.5 ? LEAF : LEAF_LIT, 1);
        g.fillEllipse(lx, y, size, size * 0.72);
      }
    }

    // A few leaves spilling over the top of the crown.
    for (let i = 0; i < 26; i++) {
      const x = this.left - OVERHANG + rand() * (SHELF_W + OVERHANG * 2);
      if (Math.abs(x - (this.left + SHELF_W / 2)) < PLAQUE_W / 2 + 8) continue;
      const size = 7 + rand() * 6;
      g.fillStyle(rand() < 0.5 ? LEAF : LEAF_DARK, 1);
      g.fillEllipse(x, this.top + 2 + rand() * 6, size, size * 0.7);
    }
  }

  /** Hover and ripeness tints — cheap enough to redraw whenever a plot changes. */
  _drawDynamic() {
    const g = this.dynamicGfx;
    g.clear();

    for (const plot of this.plots) {
      const { x, y, w, h } = plot.rect;
      const mine = this._isMine(plot);
      const theirs = !mine && (plot.state === "growing" || plot.state === "ready");
      if (plot.state === "ready" && mine) {
        g.fillStyle(READY_TINT, plot.hovered ? 0.22 : 0.12);
        g.fillRoundedRect(x + 2, y + 2, w - 4, h - 4, 6);
        g.lineStyle(3, READY_TINT, 0.95);
        g.strokeRoundedRect(x + 2, y + 2, w - 4, h - 4, 6);
      } else if (plot.hovered && theirs) {
        // Says up front what a click will do: red if it can be pulled up,
        // blue if it's protected.
        const tint = plot.shielded ? SHIELD_TINT : DESTROY_TINT;
        g.fillStyle(tint, 0.16);
        g.fillRoundedRect(x + 2, y + 2, w - 4, h - 4, 6);
        g.lineStyle(2, tint, 0.8);
        g.strokeRoundedRect(x + 2, y + 2, w - 4, h - 4, 6);
      } else if (plot.hovered) {
        g.fillStyle(0xffffff, 0.08);
        g.fillRoundedRect(x + 2, y + 2, w - 4, h - 4, 6);
        g.lineStyle(2, 0xffe9b0, 0.55);
        g.strokeRoundedRect(x + 2, y + 2, w - 4, h - 4, 6);
      }
    }

    this.dynamicDirty = false;
  }

  // ── Plot lifecycle ─────────────────────────────────────────────────

  /**
   * The clock ripeness is measured against: wall time, nudged onto the
   * server's, because the server is what decides whether a harvest lands.
   * Using the scene's own timer instead would restart growth on every reload.
   */
  now() {
    return Date.now() + this.timeOffset;
  }

  /** This shelf's plot for a farm-wide index, or undefined if it isn't ours. */
  _plotAt(index) {
    return this.plots[index - this.plotOffset];
  }

  /** Whether a farm-wide plot index falls on this shelf. */
  owns(index) {
    return !!this._plotAt(index);
  }

  /**
   * Replaces the whole shelf with the server's picture of it. Takes the whole
   * farm's plots — anything that isn't on this shelf is skipped.
   */
  load(plots = []) {
    for (const plot of this.plots) this._clear(plot);
    for (const data of plots) this.setPlot(data);
    // A plot that ripened while nobody was looking is promoted on the next
    // update() tick, which runs before the shelf is ever drawn.
  }

  /**
   * Shows a sowing — the player's own, or one another player just made. Takes
   * a plot as the server lists it ({ plotIndex, seedId, plantedAt, readyAt,
   * ownerId, ownerName, fertilized, shielded }). The same sowing arriving
   * twice (from the request and from the broadcast) is a no-op; anything else
   * already in the pot is replaced, since the server says it's gone.
   */
  setPlot(data) {
    const plot = this._plotAt(data.plotIndex);
    if (!plot) return false;
    if (
      plot.state !== "empty" &&
      plot.plantedAt === data.plantedAt &&
      String(plot.ownerId) === String(data.ownerId)
    ) {
      return false;
    }
    if (plot.state !== "empty") this._clear(plot);
    // A plant still animating out of this pot mustn't carry on into the new one.
    this.scene.tweens.killTweensOf(plot.plant);

    const seed = getSeed(data.seedId);
    plot.state      = "growing";
    plot.seedId     = seed.id;
    plot.plantedAt  = data.plantedAt;
    plot.readyAt    = data.readyAt ?? data.plantedAt + GROW_MS;
    plot.ownerId    = data.ownerId;
    plot.ownerName  = data.ownerName;
    plot.fertilized = !!data.fertilized;
    plot.shielded   = !!data.shielded;

    plot.hint.setVisible(false);
    plot.plant
      .setText(seed.sprout)
      .setVisible(true)
      .setAlpha(1)
      .setAngle(0)
      .setY(plot.plantBase)
      .setScale(0.42);
    plot.timer
      .setText(formatRemaining(plot.readyAt - this.now()))
      .setColor("#fff6dd")
      .setVisible(true);
    this._dressMarker(plot);
    this.dynamicDirty = true;
    return true;
  }

  /**
   * A plot emptied on the server. `reason` is "harvested" or "destroyed", and
   * picks the animation. The player's own harvest that is still waiting on its
   * request is left for collect() to finish.
   */
  remove(index, reason) {
    const plot = this._plotAt(index);
    if (!plot || plot.state === "empty") return;
    if (reason === "harvested" && plot.state === "harvesting") return;

    if (reason === "destroyed") this._destroyOut(plot);
    else this._popOut(plot);
    this._empty(plot);
  }

  /**
   * A ripe plot was clicked. The plot is held in "harvesting" until the server
   * says whether the crop was banked — a second click can't claim it twice,
   * and a refused harvest goes back to being ripe.
   */
  _requestHarvest(plot) {
    if (plot.state !== "ready") return;
    plot.state = "harvesting";
    plot.readyTween?.stop();
    plot.readyTween = null;
    plot.plant.setScale(1);
    plot.timer.setText("...");
    this.dynamicDirty = true;
    this.onHarvest?.(plot.index);
  }

  /** The server banked the crop: pop the plant out and leave an empty pot. */
  collect(index) {
    const plot = this._plotAt(index);
    if (!plot || plot.state !== "harvesting") return;
    this._popOut(plot);
    this._empty(plot);
  }

  /** The harvest was refused — hand the plant back to the pot. */
  cancelHarvest(index) {
    const plot = this._plotAt(index);
    if (!plot || plot.state !== "harvesting") return;
    this._setReady(plot);
  }

  /** The plant lifts out of the pot and fades — a harvest. */
  _popOut(plot) {
    this._animateOut(plot, {
      y: plot.plantBase - 30,
      alpha: 0,
      duration: 380,
      ease: "Cubic.easeOut",
    });
  }

  /** The plant keels over and withers into the pot — somebody pulled it up. */
  _destroyOut(plot) {
    this._animateOut(plot, {
      angle: 70,
      scaleY: 0,
      alpha: 0,
      duration: 420,
      ease: "Cubic.easeIn",
    });
  }

  _animateOut(plot, tween) {
    plot.readyTween?.stop();
    plot.readyTween = null;
    this.scene.tweens.add({
      targets: plot.plant,
      ...tween,
      onComplete: () => {
        // Something may have been sown here while the plant was going.
        if (!plot.plant.scene || plot.state !== "empty") return;
        plot.plant.setVisible(false).setAlpha(1).setAngle(0).setY(plot.plantBase).setScale(1);
      },
    });
  }

  /** Marks a plot empty, leaving the plant to whatever animation is playing. */
  _empty(plot) {
    plot.readyTween?.stop();
    plot.readyTween = null;
    plot.state      = "empty";
    plot.seedId     = null;
    plot.plantedAt  = 0;
    plot.readyAt    = 0;
    plot.ownerId    = null;
    plot.ownerName  = null;
    plot.fertilized = false;
    plot.shielded   = false;
    plot.marker.container.setVisible(false);
    plot.timer.setVisible(false);
    plot.hint.setVisible(true);
    this.dynamicDirty = true;
  }

  /** Empties a plot outright, with no animation and no payout. */
  _clear(plot) {
    this.scene.tweens.killTweensOf(plot.plant);
    this._empty(plot);
    plot.plant.setVisible(false).setAlpha(1).setAngle(0).setY(plot.plantBase).setScale(1);
  }

  /** Called every frame from the scene's update loop. */
  update() {
    const now = this.now();

    for (const plot of this.plots) {
      if (plot.state !== "growing") continue;

      const total = Math.max(1, plot.readyAt - plot.plantedAt);
      const t     = Math.max(0, Math.min(1, (now - plot.plantedAt) / total));

      if (t < 1) {
        // Sprout at 42% size, swap to the grown emoji halfway through, and
        // reach full size as the timer runs out.
        const seed = getSeed(plot.seedId);
        plot.plant.setText(t < 0.5 ? seed.sprout : seed.icon);
        plot.plant.setScale(0.42 + t * 0.58);
        plot.timer.setText(formatRemaining(plot.readyAt - now));
      } else {
        this._setReady(plot);
      }
    }

    if (this.dynamicDirty) this._drawDynamic();
  }

  _setReady(plot) {
    const seed = getSeed(plot.seedId);
    plot.state = "ready";
    plot.plant.setText(seed.icon).setScale(1);
    plot.timer.setText("Ready!").setColor("#ffe9a8");
    this.dynamicDirty = true;

    plot.readyTween = this.scene.tweens.add({
      targets: plot.plant,
      scale: { from: 1, to: 1.12 },
      duration: 620,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
  }

  destroy() {
    for (const plot of this.plots) {
      plot.readyTween?.stop();
      this.scene.tweens.killTweensOf(plot.plant);
    }
    for (const obj of this.objects) obj.destroy();
    this.plots = [];
    this.objects = [];
  }
}
