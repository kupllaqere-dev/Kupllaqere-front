import { getFreshToken } from "../lib/authToken";

const API = import.meta.env.VITE_API_URL;

async function authHeaders() {
  const token = await getFreshToken();
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

async function handle(res) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body.message || "Request failed");
    throw err;
  }
  return body;
}

/** Every active NPC: [{ id, name, title, mapId, x, y, sign, image, portrait, imageHeight, flip }] — x/y are map fractions. */
export async function fetchNpcs() {
  return handle(await fetch(`${API}/api/npcs`, { headers: await authHeaders() }));
}

/** Talks to an NPC: { npc, text } — one of its lines. The server checks you're on the NPC's map. */
export async function openNpcDialogue(npcId) {
  return handle(await fetch(`${API}/api/npcs/${encodeURIComponent(npcId)}/dialogue`, { headers: await authHeaders() }));
}

