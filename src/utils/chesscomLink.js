/* The player's own Chess.com account: found by searching their username in
   Game Review and tapping "That's me". Kept on this device, and on the
   account once they log in (user_metadata.zl_chesscom).

   A search proves nothing, so the name and picture are only ever shown to
   the player themselves. Other people see them once the player has proved
   the account is theirs (verifyChessCom, supabase/016_profiles.sql), and
   then their own browsers ask the database for the picture (provenPictures)
   rather than trusting what a player sends. */
import { getSupabase } from "./supabase";
import { isConfigured, restRpc } from "./restApi";
import { loadSetting, saveSetting } from "./storage";
import { cleanUsername } from "./gameImport";

const KEY = "chesscomMe";
/* The account this device's link belongs to, or null if it was made signed
   out: one player's is never handed to the next who logs in here. */
const OWNER = "chesscomMeOwner";

const PICTURE = /^https:\/\/([a-z0-9-]+\.)*(chesscomfiles|chess)\.com\//;
export const safePicture = (url) => (typeof url === "string" && url.length <= 300 && PICTURE.test(url) ? url : null);

/** A saved link tidied, or null if it isn't one. */
export function normalizeLink(raw) {
  const username = typeof raw?.username === "string" ? cleanUsername(raw.username) : null;
  return username ? { username, avatar: safePicture(raw.avatar) } : null;
}

export const isSameName = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/** Whose link to use: the account's own, else this device's if it was made
 *  signed out or by this same account. Signed out, only a signed-out one. */
export function chooseLink({ userId, accountLink, deviceLink, deviceOwner }) {
  const usable = deviceOwner == null || deviceOwner === userId;
  if (!userId) return deviceOwner == null ? deviceLink : null;
  return accountLink ?? (usable ? deviceLink : null);
}

export function linkFor(session) {
  const meta = session?.user?.user_metadata;
  return chooseLink({
    userId: session?.user?.id ?? null,
    accountLink: normalizeLink(meta?.zl_chesscom),
    deviceLink: normalizeLink(loadSetting(KEY, null)),
    deviceOwner: loadSetting(OWNER, null),
  });
}

/** Keeps the link on this device and, signed in, on the account. null
 *  removes it. Resolves to whether the account took it. */
export async function saveLink(link, session) {
  const userId = session?.user?.id ?? null;
  saveSetting(KEY, link);
  saveSetting(OWNER, link ? userId : null);
  if (!userId) return true;
  const supabase = await getSupabase();
  const { error } = (await supabase?.auth.updateUser({ data: { zl_chesscom: link } })) ?? {};
  return !error;
}

/** Whether a link made signed out still has to go onto this account. */
export const linkNeedsSaving = (session) => !!session?.user?.id && !normalizeLink(session.user.user_metadata?.zl_chesscom) && !!linkFor(session);

/* Players looked up who aren't this one ("Just looking"): not asked again. */
const NOT_ME = "chesscomNotMe";
export const isNotMe = (username) => loadSetting(NOT_ME, []).includes(username.toLowerCase());
export const rememberNotMe = (username) => saveSetting(NOT_ME, [username.toLowerCase(), ...loadSetting(NOT_ME, [])].slice(0, 50));

/* ------------------------------------------------ proving it's theirs */

/** The code to paste on Chess.com, or null if this isn't set up yet. */
export async function chessComCode() {
  try { return await restRpc("my_chesscom_code", {}); } catch { return null; }
}

/** Asks the database to look for the code: "ok", "no_code", "no_player",
 *  "wait" or "unreachable". */
export async function verifyChessCom(username) {
  try { return (await restRpc("verify_chesscom", { name: username })) ?? "unreachable"; } catch { return "unreachable"; }
}

/** { [player id]: picture } for the players who have proved theirs. */
export async function provenPictures(ids) {
  if (!isConfigured() || !ids.length) return {};
  try {
    const rows = (await restRpc("chesscom_pictures", { ids: ids.slice(0, 50) })) ?? [];
    return Object.fromEntries(rows.map((r) => [r.user_id, { username: r.username, avatar: safePicture(r.avatar) }]));
  } catch {
    return {};
  }
}

/** Takes the proof away again. */
export async function removeProof(userId) {
  const supabase = await getSupabase();
  await supabase?.from("chesscom_links").delete().eq("user_id", userId);
}
