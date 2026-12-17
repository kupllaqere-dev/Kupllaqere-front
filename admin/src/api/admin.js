const BASE = import.meta.env.VITE_API_URL;
const TOKEN_KEY = "fv_admin_token";
const REFRESH_KEY = "fv_admin_refresh_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);

// Access tokens expire after about an hour, so a 401 is answered by trading the
// refresh token for a new session and retrying once. Refresh tokens are
// single-use: concurrent 401s share one refresh instead of racing to spend it.
let refreshing = null;

function refreshSession() {
  if (!refreshing) {
    refreshing = (async () => {
      const refreshToken = localStorage.getItem(REFRESH_KEY);
      if (!refreshToken) return false;
      try {
        const res = await fetch(`${BASE}/api/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) return false;
        const data = await res.json();
        localStorage.setItem(TOKEN_KEY, data.token);
        localStorage.setItem(REFRESH_KEY, data.refreshToken);
        return true;
      } catch {
        return false;
      }
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

function send(path, options) {
  const isFormData = options.body instanceof FormData;
  return fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      ...(!isFormData ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${getToken()}`,
      ...options.headers,
    },
  });
}

async function request(path, options = {}) {
  let res = await send(path, options);
  if (res.status === 401) {
    if (await refreshSession()) {
      res = await send(path, options);
    }
    if (res.status === 401) {
      // The session can't be renewed: back to the login screen rather than
      // leaving every page failing with "Invalid token."
      adminLogout();
      window.location.replace("/login");
      throw new Error("Your session has expired. Please log in again.");
    }
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function adminLogin(email, password) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Login failed");
  }
  const data = await res.json();
  const userRoles = data.user?.roles ?? [data.user?.role];
  if (!userRoles.includes("admin")) throw new Error("This account does not have admin access.");
  localStorage.setItem(TOKEN_KEY, data.token);
  localStorage.setItem(REFRESH_KEY, data.refreshToken);
  return data;
}

export function adminLogout() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

// Stats
export const getStats = () => request("/api/admin/stats");

// Players
export const getPlayers = (params = {}) =>
  request(`/api/admin/players?${new URLSearchParams(params)}`);
export const getPlayer = (id) => request(`/api/admin/players/${id}`);
export const updatePlayer = (id, data) =>
  request(`/api/admin/players/${id}`, { method: "PATCH", body: JSON.stringify(data) });
export const deletePlayer = (id) =>
  request(`/api/admin/players/${id}`, { method: "DELETE" });

// Items
export const getItems = (params = {}) =>
  request(`/api/admin/items?${new URLSearchParams(params)}`);
export const createItem = (formData) =>
  request("/api/admin/items", { method: "POST", body: formData });
export const updateItem = (id, data) =>
  request(`/api/admin/items/${id}`, { method: "PATCH", body: JSON.stringify(data) });
export const deleteItem = (id) =>
  request(`/api/admin/items/${id}`, { method: "DELETE" });
export const updateItemGroup = (name, category, data) =>
  request("/api/admin/items/group", { method: "PATCH", body: JSON.stringify({ name, category, ...data }) });
export const deleteItemGroup = (name, category) =>
  request(`/api/admin/items/group?name=${encodeURIComponent(name)}&category=${encodeURIComponent(category)}`, { method: "DELETE" });

// Submissions
export const getSubmissions = (params = {}) =>
  request(`/api/admin/submissions?${new URLSearchParams(params)}`);
export const updateSubmissionStatus = (id, status, adminNote) =>
  request(`/api/admin/submissions/${id}/status`, { method: "PATCH", body: JSON.stringify({ status, adminNote }) });
export const updateSetStatus = (setCode, status, adminNote) =>
  request(`/api/admin/submissions/set/${setCode}/status`, { method: "PATCH", body: JSON.stringify({ status, adminNote }) });
// Re-runs the atlas packing worker on a rig submission.
export const repackSubmission = (id) =>
  request(`/api/admin/submissions/${id}/repack`, { method: "POST" });

// Online
export const getOnline = () => request("/api/admin/online");

// Mail
export const getMail = (params = {}) =>
  request(`/api/admin/mail?${new URLSearchParams(params)}`);
export const deleteMail = (id) =>
  request(`/api/admin/mail/${id}`, { method: "DELETE" });

// NPCs — fv-game-back/routes/adminNpcs.js
export const API_BASE = BASE;
export const getNpcs = () => request("/api/admin/npcs");
export const saveNpc = (id, data) =>
  request(`/api/admin/npcs/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(data) });
export const deleteNpc = (id) =>
  request(`/api/admin/npcs/${encodeURIComponent(id)}`, { method: "DELETE" });
/** slot: "world" (how the NPC looks on the map) or "portrait" (behind the dialogue box). */
export const uploadNpcImage = (id, slot, file) => {
  const form = new FormData();
  form.append("image", file);
  return request(`/api/admin/npcs/${encodeURIComponent(id)}/image/${slot}`, { method: "POST", body: form });
};
export const removeNpcImage = (id, slot) =>
  request(`/api/admin/npcs/${encodeURIComponent(id)}/image/${slot}`, { method: "DELETE" });

// Quests — fv-game-back/routes/adminQuests.js
export const getQuests = () => request("/api/admin/quests");
export const createQuest = (data) =>
  request("/api/admin/quests", { method: "POST", body: JSON.stringify(data) });
export const saveQuest = (id, data) =>
  request(`/api/admin/quests/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(data) });
export const deleteQuest = (id) =>
  request(`/api/admin/quests/${encodeURIComponent(id)}`, { method: "DELETE" });
/**
 * A picture for one conversation of a quest. target: "start" / "end" (the
 * starting / ending NPC) or an objective's / chain step's id; kind:
 * "portrait" (behind the chat box) or "chatbox" (the chat box artwork).
 */
export const uploadQuestImage = (id, target, kind, file) => {
  const form = new FormData();
  form.append("image", file);
  return request(`/api/admin/quests/${encodeURIComponent(id)}/image/${encodeURIComponent(target)}/${kind}`, { method: "POST", body: form });
};
export const removeQuestImage = (id, target, kind) =>
  request(`/api/admin/quests/${encodeURIComponent(id)}/image/${encodeURIComponent(target)}/${kind}`, { method: "DELETE" });

// Maps — fv-game-back/routes/adminMaps.js
/** { maps, zones } — zones: { [mapId]: { zones, updated_at } } for maps with saved zones. */
export const getMapZones = () => request("/api/admin/maps");
/** zones: [[[x, y], ...], ...] as fractions of the map's width/height; [] = walk anywhere. */
export const saveMapZones = (mapId, zones) =>
  request(`/api/admin/maps/${encodeURIComponent(mapId)}/walkable`, { method: "PUT", body: JSON.stringify({ zones }) });
/** Forget the saved zones: the map goes back to the game's built-in collision. */
export const resetMapZones = (mapId) =>
  request(`/api/admin/maps/${encodeURIComponent(mapId)}/walkable`, { method: "DELETE" });
