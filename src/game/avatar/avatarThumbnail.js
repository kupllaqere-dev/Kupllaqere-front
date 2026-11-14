import { avatarCompositor } from "./AvatarCompositor.js";
import { ROWS } from "./LayerConfig.js";
import { lookupUser } from "../../api/auth.js";

// Crop within the front-facing idle frame (col 0, 510×900) to show head + shoulders
const CROP = { sx: 163, sy: 105, sw: 185, sh: 185 };

const appearanceCache = new Map();

/**
 * A player's look by name — { gender, outfit, skinColor } — or null if they
 * can't be found. Cached for the session, so a name shown in many places is
 * only looked up once.
 */
export function fetchAppearance(playerName) {
  if (appearanceCache.has(playerName)) return appearanceCache.get(playerName);
  const promise = lookupUser(playerName)
    .then(user => ({
      gender:    user?.gender ?? "female",
      outfit:    user?.outfit ?? {},
      skinColor: user?.skinColor ?? null,
    }))
    .catch(() => null);
  appearanceCache.set(playerName, promise);
  return promise;
}

/** Draws the head-and-shoulders crop of a baked idle sheet into a px×px square. */
export function drawThumbnail(ctx, baked, px) {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.clearRect(0, 0, px, px);
  ctx.drawImage(
    baked,
    CROP.sx, ROWS.idle.y + CROP.sy, CROP.sw, CROP.sh,
    0, 0, px, px,
  );
}

/**
 * A player's head-and-shoulders, already clipped to a circle, on a fresh
 * px×px canvas — ready to hand to Phaser as a texture. Resolves null when the
 * player can't be looked up.
 */
export async function bakeRoundThumbnail(playerName, px) {
  const look = await fetchAppearance(playerName);
  if (!look) return null;
  const baked = await avatarCompositor.compositeIdle(look.gender, look.outfit ?? {}, look.skinColor);

  const canvas = document.createElement("canvas");
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext("2d");
  ctx.beginPath();
  ctx.arc(px / 2, px / 2, px / 2, 0, Math.PI * 2);
  ctx.clip();
  drawThumbnail(ctx, baked, px);
  return canvas;
}

const textureLoads = new Map(); // texture key → Promise<key | null>

/**
 * Registers a player's round thumbnail as a Phaser texture and resolves with
 * its key (null if it couldn't be made). Each player is baked once per game.
 */
export function ensureThumbnailTexture(scene, playerName, px = 64) {
  const key = `thumb:${playerName}`;
  if (scene.textures.exists(key)) return Promise.resolve(key);
  if (!textureLoads.has(key)) {
    textureLoads.set(key, bakeRoundThumbnail(playerName, px)
      .then((canvas) => {
        if (!canvas) return null;
        if (!scene.textures.exists(key)) scene.textures.addCanvas(key, canvas);
        return key;
      })
      .catch(() => null)
      .finally(() => textureLoads.delete(key)));
  }
  return textureLoads.get(key);
}
