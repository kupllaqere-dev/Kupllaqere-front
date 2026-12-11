import Npc from "./Npc";

/** Who stands at the Farm's stall. Shown on her name plate and in her shop. */
export const VENDOR = {
  name:  "Fern",
  title: "Garden Supplies",
};

/**
 * The gardener NPC on the Farm, with a bobbing basket over her head so she
 * reads as someone to talk to. Clicking her opens her shop — Fertilizer and
 * Protection Potions (see FarmVendorShop.jsx).
 *
 * FRONT END ONLY — what she sells and what it costs is the server's catalogue
 * (fv-game-back/lib/consumables.js, items with `vendor: "farm"`).
 */
export default class FarmVendor extends Npc {
  /**
   * @param {Phaser.Scene} scene
   * @param {object}   opts
   * @param {number}   opts.x       world x she stands at
   * @param {number}   opts.y       world y of her feet (also her depth)
   * @param {Function} [opts.onClick] (screenPos) => void — she was clicked
   */
  constructor(scene, { x, y, onClick }) {
    super(scene, { x, y, name: VENDOR.name, title: VENDOR.title, sign: "🧺", onClick });
  }
}
