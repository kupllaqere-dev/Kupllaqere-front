import RigAvatar from "./avatar/SkeletonAvatar.js";
import { perspectiveScale } from "./perspective";

/** Portrait PNGs (data URLs) per NPC id, rendered once and reused across maps. */
const portraitCache = new Map();

/** How tall a rig portrait is rendered, in pixels — sized for the dialogue scene. */
const PORTRAIT_HEIGHT = 1000;

const FONT = "Quicksand, Nunito, Poppins, sans-serif";
const SHADE = { offsetX: 0, offsetY: 1, color: "#000000", blur: 4, fill: true };

/**
 * A standing NPC with a name plate and an optional bobbing sign over its head.
 *
 * It's drawn either as the default avatar rig, or — when it has an uploaded
 * `image` (set in the admin NPC editor) — as that picture, `imageHeight` world
 * pixels tall, standing with its bottom edge on (x, y). Clickable only when
 * given an `onClick`.
 */
export default class Npc {
  /**
   * @param {Phaser.Scene} scene
   * @param {object}   opts
   * @param {string}   [opts.id]          stable NPC id (npcs.id on the server)
   * @param {number}   opts.x             world x it stands at
   * @param {number}   opts.y             world y of its feet (also its depth)
   * @param {string}   opts.name          name plate
   * @param {string}   [opts.title]       smaller line under the name
   * @param {string}   [opts.sign]        emoji bobbing over its head
   * @param {string}   [opts.image]       URL of an uploaded PNG/WebP to show instead of the rig
   * @param {string}   [opts.portrait]    URL of a separate picture for the dialogue scene
   * @param {number}   [opts.imageHeight] how tall that image stands, in world pixels
   * @param {boolean}  [opts.flip]        mirror the image
   * @param {Function} [opts.onClick]     (screenPos) => void — it was clicked
   */
  constructor(scene, { id, x, y, name, title, sign, image, portrait, imageHeight = 240, flip = false, onClick }) {
    this.id = id || null;
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.imageUrl = image || null;
    this.portraitUrl = portrait || null;
    this.objects = [];
    this.bob = null;
    this.onClick = onClick || null;

    this.shadow = scene.add.image(x, y, "shadow").setOrigin(0.5, 0.5).setAlpha(0.2).setDepth(y - 1);
    this.objects.push(this.shadow);

    if (this.imageUrl) {
      this.sprite = this.#createImage(image, imageHeight, flip);
    } else {
      const scale = perspectiveScale(y);
      this.sprite = new RigAvatar(scene, x, y);
      this.sprite.setScale(scale).setDepth(y);
      this.sprite.setFrame(0); // stand facing the camera
      this.shadow.setScale(scale * 0.375);
      this.#makeClickable();
    }
    this.objects.push(this.sprite);

    const nameText = scene.add
      .text(x, y + 8, name, { fontFamily: FONT, fontSize: "14px", fontStyle: "bold", color: "#f4dcae", shadow: SHADE })
      .setOrigin(0.5, 0)
      .setDepth(y + 1);
    this.objects.push(nameText);
    if (title) {
      const titleText = scene.add
        .text(x, nameText.y + nameText.height, title, { fontFamily: FONT, fontSize: "11px", color: "#e1dacd", shadow: SHADE })
        .setOrigin(0.5, 0)
        .setDepth(y + 1);
      this.objects.push(titleText);
    }

    // Floats over its head so it can be spotted from across the map.
    this.signText = null;
    if (sign) {
      this.signText = scene.add.text(x, y, sign, { fontSize: "28px" }).setOrigin(0.5, 1).setDepth(y + 1);
      this.objects.push(this.signText);
    }

    this.#placeHead();
  }

  /** An uploaded picture standing on (x, y). Loads its texture on first use. */
  #createImage(url, imageHeight, flip) {
    const { scene, x, y } = this;
    const key = `npc-image:${url}`;
    const sprite = scene.add.image(x, y, "__WHITE").setOrigin(0.5, 1).setDepth(y).setVisible(false);

    const show = () => {
      if (!sprite.active) return; // the map changed before it finished loading
      sprite.setTexture(key);
      sprite.setScale(imageHeight / sprite.frame.height);
      sprite.setFlipX(!!flip);
      sprite.setVisible(true);
      this.shadow.setDisplaySize(sprite.displayWidth * 0.7, sprite.displayWidth * 0.16);
      this.#placeHead();
      this.#makeClickable();
    };

    if (scene.textures.exists(key)) {
      show();
    } else {
      // Uploaded images live on Supabase Storage (another origin).
      scene.load.setCORS("anonymous");
      scene.load.image(key, url);
      scene.load.once(`filecomplete-image-${key}`, show);
      scene.load.once("loaderror", (file) => {
        if (file?.key === key) console.error(`NPC image failed to load: ${url}`);
      });
      if (!scene.load.isLoading()) scene.load.start();
    }
    return sprite;
  }

  #makeClickable() {
    const sprite = this.sprite;
    if (!this.onClick || !sprite?.active || sprite.input) return;
    sprite.setInteractive();
    sprite.input.cursor = "pointer";
    sprite.on("pointerover", () => sprite.postFX?.addGlow(0xffd479, 3, 0));
    sprite.on("pointerout", () => sprite.postFX?.clear());
    sprite.on("pointerdown", (pointer) => {
      if (pointer.button !== 0) return;
      this.onClick({ clientX: pointer.event.clientX, clientY: pointer.event.clientY });
    });
  }

  /** Puts the sign just over the head and (re)starts its bob. */
  #placeHead() {
    if (!this.signText) return;
    const headY = this.y - (this.sprite?.displayHeight || 0) - 14;
    this.bob?.stop();
    this.signText.setY(headY);
    this.bob = this.scene.tweens.add({
      targets: this.signText,
      y: headY - 8,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
  }

  /**
   * The picture shown behind the dialogue box: the uploaded dialogue portrait,
   * else the uploaded in-game image; a rig NPC with neither is drawn from the live avatar into an
   * off-screen render texture, so it matches the NPC on the map exactly.
   * Resolves to a URL (or data URL), or null. Cached per NPC id.
   */
  portrait() {
    if (this.portraitUrl || this.imageUrl) return Promise.resolve(this.portraitUrl || this.imageUrl);

    const key = this.id || "npc";
    if (portraitCache.has(key)) return portraitCache.get(key);

    const promise = new Promise((resolve) => {
      const s = this.sprite;
      if (!s?.active || !s.height) return resolve(null);
      try {
        const scale = PORTRAIT_HEIGHT / s.height;
        const pad = Math.round(PORTRAIT_HEIGHT * 0.04);
        const width = Math.ceil(s.width * scale) + pad * 2;
        const height = Math.ceil(s.height * scale) + pad * 2;
        const rt = this.scene.make.renderTexture({ width, height }, false);

        // Stand the rig, feet at the bottom, at portrait size; draw; put it back.
        const saved = { x: s.x, y: s.y, sx: s.scaleX, sy: s.scaleY };
        const glowing = (s.postFX?.list?.length ?? 0) > 0;
        if (glowing) s.postFX.clear();
        s.setPosition(width / 2, height - pad).setScale(scale);
        rt.draw(s);
        s.setPosition(saved.x, saved.y).setScale(saved.sx, saved.sy);
        if (glowing) s.postFX.addGlow(0xffd479, 3, 0);

        rt.snapshot((image) => {
          rt.destroy();
          resolve(image?.src || null);
        });
      } catch (err) {
        console.error("NPC portrait failed:", err);
        resolve(null);
      }
    }).then((url) => {
      if (!url) portraitCache.delete(key); // try again next time
      return url;
    });

    portraitCache.set(key, promise);
    return promise;
  }

  destroy() {
    this.bob?.stop();
    for (const obj of this.objects) obj.destroy();
    this.objects = [];
  }
}
