import supabase from "./supabase";

/**
 * A current access token for the backend.
 *
 * localStorage's fv_token can be stale on page load: Supabase tokens expire
 * after about an hour, and App.jsx only writes the refreshed one once
 * getSession() resolves. Anything that runs at mount time (the socket join,
 * the NPC roster, the quest journal) asks here first. getSession() refreshes
 * an expired session before resolving, so the token is valid when used.
 */
export async function getFreshToken() {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (token) {
      localStorage.setItem("fv_token", token);
      return token;
    }
  } catch {
    // Fall through to the stored token (e.g. a password login with no Supabase session).
  }
  return localStorage.getItem("fv_token");
}
