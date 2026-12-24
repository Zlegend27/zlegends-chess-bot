/* Puzzle Rank for signed-in players (supabase/014_puzzle_rank.sql): the
   device's record and the account's are merged, the one with more puzzles
   played winning, and the result is kept on both. Signed out, or before 014
   has been run, it does nothing and the rating stays on the device. Never
   throws. */
import { getSupabase } from "./supabase";
import { storedSession } from "./restApi";
import { freshState, loadState } from "./puzzleRank";
import { loadSetting, saveSetting } from "./storage";

const userId = () => {
  const s = storedSession();
  return s && s.expires_at * 1000 > Date.now() ? s.user?.id : null;
};

/* Whose rating this device is holding (like ratingOwner in App.jsx): one
   left by another account that signed in here is never handed to this one. */
const OWNER = "puzzleRankOwner";
export const heldBySomeoneElse = (owner, id) => owner != null && owner !== id;

/** The further-along of two records (more puzzles played; the newer on a tie). */
export function mergeRank(local, remote) {
  if (!remote) return local;
  if (!local) return remote;
  if (remote.played !== local.played) return remote.played > local.played ? remote : local;
  return (remote.updatedAt || 0) > (local.updatedAt || 0) ? remote : local;
}

async function save(supabase, id, state) {
  await supabase.from("puzzle_rank").upsert({
    user_id: id, rating: Math.round(state.rating), played: state.played,
    data: { ...state, history: state.history.slice(-50), seen: state.seen.slice(-400) },
    updated_at: new Date().toISOString(),
  });
}

/** Pulls the account's record, merges, saves back. Resolves to the merged
 *  state, or null when there's nothing to sync with. */
export async function syncRank(local) {
  try {
    const id = userId();
    if (!id) return null;
    const supabase = await getSupabase();
    if (!supabase) return null;
    const { data, error } = await supabase.from("puzzle_rank").select("data").eq("user_id", id).maybeSingle();
    if (error) return null;
    const theirs = data?.data ? loadState(data.data) : null;
    const merged = heldBySomeoneElse(loadSetting(OWNER, null), id) ? theirs ?? freshState() : mergeRank(local, theirs);
    saveSetting(OWNER, id);
    if (merged !== theirs) await save(supabase, id, merged);
    return merged;
  } catch {
    return null;
  }
}

/** Saves after a rated puzzle (fire and forget). */
export async function pushRank(state) {
  try {
    const id = userId();
    if (!id || heldBySomeoneElse(loadSetting(OWNER, null), id)) return;
    const supabase = await getSupabase();
    if (supabase) await save(supabase, id, state);
  } catch { /* stays on the device */ }
}
