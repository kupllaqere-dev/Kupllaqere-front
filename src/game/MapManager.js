import { setPerspectiveFromColliders } from "./perspective";

// The camera is a fixed 1920x1080 window. Every map's world height is pinned to
// the camera height and its world width derived from the source image's aspect,
// so nothing is stretched. Maps narrower than the camera are widened to 1920 so
// camera bounds stay valid.
const WORLD_HEIGHT = 1080;
const CAMERA_WIDTH = 1920;

function worldWidth(imgW, imgH) {
  return Math.max(CAMERA_WIDTH, Math.round(imgW * (WORLD_HEIGHT / imgH)));
}

export const DEFAULT_MAP = "garden";

// Walkable zones drawn in the admin Maps page (GET /api/maps/walkable), as
// fractions of each map's width/height. Fetched again on every map load so an
// admin's edit reaches players on their next teleport. A map the server doesn't
// list keeps its built-in collision (its colliders file, or a room's floor).
const ZONES_KEY = "walkable-zones";
const ZONES_URL = `${import.meta.env.VITE_API_URL}/api/maps/walkable`;
let lastAdminZones = null; // last good response, used if a refetch fails

function queueAdminZones(scene) {
  scene.cache.json.remove(ZONES_KEY); // the loader skips keys already cached
  scene.load.json(ZONES_KEY, ZONES_URL);
}

function adminZonesFor(scene, map) {
  const fresh = scene.cache.json.get(ZONES_KEY)?.maps;
  if (fresh && typeof fresh === "object") lastAdminZones = fresh;
  const zones = lastAdminZones?.[map.id];
  if (!Array.isArray(zones)) return null;
  return zones.map((poly) => poly.map(([x, y]) => [x * map.width, y * map.height]));
}

/**
 * Map registry. `side` picks which half of the Maps modal the map is listed on.
 * `colliders` is optional — a map without one is walkable everywhere inside its
 * bounds (see MovementManager, which treats an empty zone list as "no limits").
 */
export const MAPS = {
  garden: {
    id:      "garden",
    label:   "Garden",
    side:    "day",
    texture: "map-garden",
    path:    "/assets/maps/Garden/Garden.png",
    width:   worldWidth(10297, 1774), // 6272
    height:  WORLD_HEIGHT,
    colliders:    "/assets/maps/mainmap/colliders.json",
    collidersKey: "colliders-garden",
    spawn:   { x: 0.5, y: 0.65 },
    // Seeds drop here for the Farm's planter — the server owns the drops and
    // Game.jsx mounts a SeedField on any map carrying this flag.
    seeds:   true,
  },
  plaza: {
    id:      "plaza",
    label:   "Plaza",
    side:    "day",
    texture: "map-plaza",
    path:    "/assets/maps/Plaza/Plaza.png",
    width:   worldWidth(10297, 1357), // 8196
    height:  WORLD_HEIGHT,
    colliders:    null,
    collidersKey: null,
    spawn:   { x: 0.5, y: 0.88 },
    // Standing NPCs come from the database (npcs table, GET /api/npcs), placed
    // in the admin NPC editor.
  },
  beach: {
    id:      "beach",
    label:   "Beach",
    side:    "day",
    texture: "map-beach",
    path:    "/assets/maps/Beach/Beach.jpg",
    width:   worldWidth(3000, 1440), // 2250
    height:  WORLD_HEIGHT,
    colliders:    null,
    collidersKey: null,
    spawn:   { x: 0.5, y: 0.72 },
    // A clickable shell decoration — see ShellSystem (mounted in Game.jsx).
    shell:   true,
  },
  pool: {
    id:      "pool",
    label:   "Pool",
    side:    "day",
    texture: "map-pool",
    path:    "/assets/maps/Pool/Pool.png",
    width:   worldWidth(10297, 1774), // 6272
    height:  WORLD_HEIGHT,
    colliders:    null,
    collidersKey: null,
    spawn:   { x: 0.5, y: 0.93 },
  },
  ruins: {
    id:      "ruins",
    label:   "Ruins",
    side:    "night",
    texture: "map-ruins",
    path:    "/assets/maps/Ruins/Ruins.jpg",
    width:   worldWidth(3000, 1440), // 2250
    height:  WORLD_HEIGHT,
    colliders:    null,
    collidersKey: null,
    spawn:   { x: 0.5, y: 0.78 },
  },
  castle: {
    id:      "castle",
    label:   "Castle",
    side:    "night",
    texture: "map-castle",
    path:    "/assets/maps/Castle/Castle.png",
    width:   worldWidth(3000, 1440), // 2250
    height:  WORLD_HEIGHT,
    colliders:    null,
    collidersKey: null,
    spawn:   { x: 0.5, y: 0.88 },
    // Rain overlay — see RainSystem (mounted in Game.jsx).
    weather: "rain",
  },
  graveyard: {
    id:      "graveyard",
    label:   "Graveyard",
    side:    "night",
    texture: "map-graveyard",
    path:    "/assets/maps/Graveyard/Graveyard.png",
    width:   worldWidth(10297, 1774), // 6272
    height:  WORLD_HEIGHT,
    colliders:    null,
    collidersKey: null,
    spawn:   { x: 0.5, y: 0.85 },
  },
  mine: {
    id:      "mine",
    label:   "Mine",
    side:    "night",
    texture: "map-mine",
    // Drawn in code by MineRoom (mounted in Game.jsx via `room`).
    path:    null,
    room:    "mine",
    width:   worldWidth(3000, 1440), // 2250
    height:  WORLD_HEIGHT,
    colliders:    null,
    collidersKey: null,
    spawn:   { x: 0.5, y: 0.86 },
    // AFK nectar mining — the server runs the sessions (fv-game-back/lib/mining.js)
    // and Game.jsx shows MinePanel on any map carrying this flag.
    mining:  true,
  },
  farm: {
    id:      "farm",
    label:   "Farm",
    side:    "day",
    texture: "map-farm",
    // No artwork to load: the Farm is the inside of a wooden greenhouse,
    // drawn in code by GreenhouseRoom (mounted in Game.jsx via `room`).
    path:    null,
    room:    "greenhouse",
    width:   worldWidth(3000, 1440), // 2250
    height:  WORLD_HEIGHT,
    colliders:    null,
    collidersKey: null,
    spawn:   { x: 0.5, y: 0.93 },
    // Drives the shared greenhouse shelf built by PlanterSystem (see Game.jsx).
    planter: true,
    // The gardener NPC who sells Fertilizer and Protection Potions — see
    // FarmVendor (mounted in Game.jsx).
    vendor: true,
  },
};

export const MAP_LIST = Object.values(MAPS);

export function getMap(mapId) {
  return MAPS[mapId] || MAPS[DEFAULT_MAP];
}

export function spawnPoint(map) {
  return { x: Math.round(map.width * map.spawn.x), y: Math.round(map.height * map.spawn.y) };
}

let currentMapObjects = [];

/**
 * Boot-time preload — only the default map. The other backgrounds are large
 * (Garden alone is 20 MB) so they're fetched on demand by ensureMapLoaded().
 */
export function preloadMap(scene, mapId = DEFAULT_MAP) {
  const map = getMap(mapId);
  if (map.path) scene.load.image(map.texture, map.path);
  if (map.colliders) scene.load.json(map.collidersKey, map.colliders);
  queueAdminZones(scene);
}

/**
 * Fetches a map's texture (and colliders) if the scene doesn't have them yet,
 * plus the latest admin walkable zones. Resolves with the map config once the
 * loader is done.
 */
export function ensureMapLoaded(scene, mapId, onProgress) {
  const map = getMap(mapId);
  const needsTexture   = !!map.path && !scene.textures.exists(map.texture);
  const needsColliders = !!map.collidersKey && !scene.cache.json.exists(map.collidersKey);

  return new Promise((resolve) => {
    if (needsTexture)   scene.load.image(map.texture, map.path);
    if (needsColliders) scene.load.json(map.collidersKey, map.colliders);
    queueAdminZones(scene);

    const handleProgress = (value) => onProgress?.(value);
    if (onProgress) scene.load.on("progress", handleProgress);

    // Fires even when an individual file errored — createMap() falls back to a
    // flat fill if the texture never arrived.
    scene.load.once("complete", () => {
      if (onProgress) scene.load.off("progress", handleProgress);
      resolve(map);
    });
    scene.load.start();
  });
}

/**
 * Stand-in backdrop for maps that have no artwork yet (`path: null`): a flat
 * sky band, a grassy ground band, and a soft horizon strip between them.
 * Returns the objects it created so createMap() can track them for teardown.
 */
function paintScenery(scene, map) {
  const { sky, horizon, ground } = map.scenery;
  const horizonY = Math.round(map.height * 0.24);
  const bandH    = Math.round(map.height * 0.06);

  return [
    scene.add.rectangle(map.width / 2, horizonY / 2, map.width, horizonY, sky),
    scene.add.rectangle(map.width / 2, horizonY + bandH / 2, map.width, bandH, horizon),
    scene.add.rectangle(
      map.width / 2,
      horizonY + bandH + (map.height - horizonY - bandH) / 2,
      map.width,
      map.height - horizonY - bandH,
      ground,
    ),
  ].map((obj) => obj.setScrollFactor(1).setDepth(-10));
}

/**
 * Tears down the previous map's display objects and builds `mapId`.
 * Returns { map, walkableZones, customZones, spawn } — customZones is true when
 * the zones were drawn in the admin Maps page, so callers must not replace them
 * with a room's built-in floor.
 */
export function createMap(scene, mapId = DEFAULT_MAP) {
  currentMapObjects.forEach((obj) => obj.destroy());
  currentMapObjects = [];

  const map = getMap(mapId);

  if (scene.textures.exists(map.texture)) {
    const bg = scene.add
      .image(map.width / 2, map.height / 2, map.texture)
      .setDisplaySize(map.width, map.height)
      .setScrollFactor(1)
      .setDepth(-10);
    currentMapObjects.push(bg);
  } else if (map.scenery) {
    currentMapObjects.push(...paintScenery(scene, map));
  } else {
    const fill = scene.add
      .rectangle(map.width / 2, map.height / 2, map.width, map.height, 0x1a1030)
      .setScrollFactor(1)
      .setDepth(-10);
    currentMapObjects.push(fill);
  }

  let walkableZones = [];
  const adminZones = adminZonesFor(scene, map);
  const collidersData = map.collidersKey ? scene.cache.json.get(map.collidersKey) : null;
  if (adminZones) {
    walkableZones = adminZones;
  } else if (collidersData?.walkableZones) {
    walkableZones = collidersData.walkableZones.map((z) => z.points);
  }
  if (walkableZones.length) setPerspectiveFromColliders(walkableZones);

  return { map, walkableZones, customZones: !!adminZones, spawn: spawnPoint(map) };
}
