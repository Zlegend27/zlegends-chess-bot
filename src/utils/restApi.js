/* Plain reads from Supabase, without the Supabase library. The library is
   about 55KB compressed and only matters for signing in and for writing, so
   Home's reads (recent games, the rating, the Rank Bot checkpoint) go
   straight to the REST API. The anon key can already read these tables, and
   a signed-in player's token is sent when there is one, so the results are
   the same either way. */
import { fetchInTime } from "./fetchInTime";

/* Not named URL: that would hide the browser's own URL, which storageKey
   needs (it did once, and every refresh looked signed out). */
const BASE = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, "");
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isConfigured = () => !!(BASE && KEY);

/* The library keeps its session under sb-<project>-auth-token. */
const storageKey = () => `sb-${new URL(BASE).hostname.split(".")[0]}-auth-token`;

/** The stored session, if the player has signed in on this browser before. */
export function storedSession() {
  if (!isConfigured()) return null;
  try {
    const session = JSON.parse(localStorage.getItem(storageKey()) || "null");
    return session?.access_token ? session : null;
  } catch {
    return null;
  }
}

/** The signed-in player's id, even if their token has expired. Their rows
 *  are still filtered by it, and the anon key can read every row. */
export function storedUserId() {
  return storedSession()?.user?.id ?? null;
}

/** Calls a database function. Resolves to its rows, or to null if the
 *  function doesn't exist yet (its SQL file hasn't been run), so callers
 *  can fall back to the older way of reading. Throws on any other failure.
 *  See supabase/007_private_data.sql for why reads go through functions. */
export async function restRpc(name, args) {
  const session = storedSession();
  const fresh = session && session.expires_at * 1000 > Date.now();
  const res = await fetchInTime(`${BASE}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${fresh ? session.access_token : KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${name} failed (${res.status})`);
  return res.json();
}

/** Adds rows to a table, without the Supabase library. Resolves to the
 *  HTTP status (it doesn't throw on a refused write). keepalive lets it
 *  finish while the page is being left. */
export async function restPost(table, rows) {
  const session = storedSession();
  const fresh = session && session.expires_at * 1000 > Date.now();
  const res = await fetch(`${BASE}/rest/v1/${table}`, {
    method: "POST",
    keepalive: true,
    headers: { apikey: KEY, Authorization: `Bearer ${fresh ? session.access_token : KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify(rows),
  });
  return res.status;
}

/** GET from the REST API. `params` is a query string. Throws on a failed
 *  request, so callers can show their own "couldn't reach" message. */
export async function restGet(table, params) {
  const session = storedSession();
  const fresh = session && session.expires_at * 1000 > Date.now();
  const bearer = fresh ? session.access_token : KEY;
  const res = await fetchInTime(`${BASE}/rest/v1/${table}?${params}`, {
    headers: { apikey: KEY, Authorization: `Bearer ${bearer}` },
  });
  if (!res.ok) throw new Error(`${table} read failed (${res.status})`);
  return res.json();
}
