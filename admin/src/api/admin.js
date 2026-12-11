const BASE = import.meta.env.VITE_API_URL;
const TOKEN_KEY = "fv_admin_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);

async function request(path, options = {}) {
  const token = getToken();
  const isFormData = options.body instanceof FormData;
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      ...(!isFormData ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });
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
  return data;
}

export function adminLogout() {
  localStorage.removeItem(TOKEN_KEY);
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
/** slot: "portrait" (behind the chat box) or "chatbox" (the chat box artwork). */
export const uploadQuestImage = (id, slot, file) => {
  const form = new FormData();
  form.append("image", file);
  return request(`/api/admin/quests/${encodeURIComponent(id)}/image/${slot}`, { method: "POST", body: form });
};
export const removeQuestImage = (id, slot) =>
  request(`/api/admin/quests/${encodeURIComponent(id)}/image/${slot}`, { method: "DELETE" });
