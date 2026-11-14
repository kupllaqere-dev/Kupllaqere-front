const API = import.meta.env.VITE_API_URL;

function authHeaders() {
  const token = localStorage.getItem("fv_token");
  return { Authorization: `Bearer ${token}` };
}

async function post(path, body) {
  const res = await fetch(`${API}/api/farm${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Farm request failed");
  }
  return res.json();
}

/**
 * The shared Farm: every occupied plot, whoever sowed it, plus the server's
 * clock. Plots carry `plantedAt`/`readyAt` as epoch ms — growth is derived from
 * those, so a crop sown before its owner logged out comes back part-grown —
 * and `ownerId`, `ownerName`, `fertilized` and `shielded`.
 */
export async function fetchFarm() {
  const res = await fetch(`${API}/api/farm`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Failed to load the farm");
  return res.json(); // { growMs, fertilizedGrowMs, plotCount, now, plots }
}

/**
 * Sows one seed from the bag, optionally mixing in Fertilizer and/or a
 * Protection Potion. Resolves with { plot, seedId, count, owned? } — `owned` is
 * the consumables bag after the buffs were spent, when any were.
 */
export function plantSeed(plotIndex, seedId, { fertilize = false, protect = false } = {}) {
  return post("/plant", { plotIndex, seedId, fertilize, protect });
}

/**
 * Takes one of the player's own ripe plots. Resolves with the reward plus the
 * balances the server now holds: { reward, coins, gems, level, xp,
 * xpForNextLevel, maxLevel, xpPercent }. xp is XP into the current level and
 * xpForNextLevel what the curve charges for the next one (null at maxLevel) —
 * see fv-game-back/lib/xp.js.
 */
export function harvestPlot(plotIndex) {
  return post("/harvest", { plotIndex });
}

/** Pulls up somebody else's unprotected plant. Resolves with { plotIndex, seedId }. */
export function destroyPlot(plotIndex) {
  return post("/destroy", { plotIndex });
}
