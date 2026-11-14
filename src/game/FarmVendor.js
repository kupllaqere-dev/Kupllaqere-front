import RigAvatar from "./avatar/SkeletonAvatar.js";
import { perspectiveScale } from "./perspective";

/** Who stands at the Farm's stall. Shown on her name plate and in her shop. */
export const VENDOR = {
  name:  "Fern",
  title: "Garden Supplies",
};

/**
 * The gardener NPC on the Farm: the same rig every player walks around in,
 * standing still, facing the camera, with a name plate and a bobbing basket
 * over her head so she reads as someone to talk to. Clicking her opens her
 * shop — Fertilizer and Protection Potions (see FarmVendorShop.jsx).
 *
 * FRONT END ONLY — what she sells and what it costs is the server's catalogue
 * (fv-game-back/lib/consumables.js, items with `vendor: "farm"`).
 */
export default class FarmVendor {
  /**
   * @param {Phaser.Scene} scene
   * @param {object}   opts
   * @param {number}   opts.x       world x she stands at
   * @param {number}   opts.y       world y of her feet (also her depth)
   * @param {Function} [opts.onClick] (screenPos) => void — she was clicked
   */
  constructor(scene, { x, y, onClick }) {
    const scale = perspectiveScale(y);

    // Same shadow and rig set-up as a player (see createLocalPlayer).
    const shadow = scene.add.image(x, y, "shadow").setOrigin(0.5, 0.5);
    shadow.setScale(scale * 0.375).setAlpha(0.2).setDepth(y - 1);

    const sprite = new RigAvatar(scene, x, y);
    sprite.setScale(scale).setDepth(y);
    sprite.setFrame(0); // stand facing the camera

    sprite.setInteractive();
    sprite.input.cursor = "pointer";
    sprite.on("pointerover", () => sprite.postFX.addGlow(0xffd479, 3, 0));
    sprite.on("pointerout",  () => sprite.postFX.clear());
    sprite.on("pointerdown", (pointer) => {
      if (pointer.button !== 0) return;
      onClick?.({ clientX: pointer.event.clientX, clientY: pointer.event.clientY });
    });

    const font = "Quicksand, Nunito, Poppins, sans-serif";
    const shade = { offsetX: 0, offsetY: 1, color: "#000000", blur: 4, fill: true };
    const nameText = scene.add
      .text(x, y + 8, VENDOR.name, { fontFamily: font, fontSize: "14px", fontStyle: "bold", color: "#f4dcae", shadow: shade })
      .setOrigin(0.5, 0)
      .setDepth(y + 1);
    const titleText = scene.add
      .text(x, nameText.y + nameText.height, VENDOR.title, { fontFamily: font, fontSize: "11px", color: "#e1dacd", shadow: shade })
      .setOrigin(0.5, 0)
      .setDepth(y + 1);

    // Floats over her head so she can be spotted from across the field.
    const headY = y - sprite.displayHeight - 14;
    const sign = scene.add
      .text(x, headY, "🧺", { fontSize: "28px" })
      .setOrigin(0.5, 1)
      .setDepth(y + 1);
    const bob = scene.tweens.add({
      targets: sign,
      y: headY - 8,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    this.scene = scene;
    this.bob = bob;
    this.objects = [shadow, sprite, nameText, titleText, sign];
  }

  destroy() {
    this.bob.stop();
    for (const obj of this.objects) obj.destroy();
    this.objects = [];
  }
}
