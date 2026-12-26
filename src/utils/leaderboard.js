import { getSupabase } from "./supabase";
import { getClientId } from "./clientId";
import { cleanName } from "./cleanName";
import { createEngine } from "../engine/chessEngine";
import { gameResult } from "./gameResult";
import { replayIntoEngine } from "./share";

/* The two leaderboards share one table, told apart by `mode`: "rush" is
   Puzzle Rush, "tactica" is Puzzle Rush Tactica (always three minutes). */
export const TACTICA_RUSH_SECONDS = 180;

/** The leaderboards' time spans. */
export const PERIODS = [{ id: "day", label: "Today" }, { id: "week", label: "This week" }, { id: "all", label: "All time" }];

/** When a span began, as an ISO date: today from the player's own midnight,
 *  this week from their Monday. Null for all time. */
export function periodStart(period, now = new Date()) {
  if (period !== "day" && period !== "week") return null;
  const back = period === "week" ? (now.getDay() + 6) % 7 : 0;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - back).toISOString();
}

/** Best-effort submit, mirroring gameHistory.js's saveGame -- never
 *  throws, never blocks the "rush over" screen from showing immediately.
 *  One row per completed run rather than "best score only" so the table
 *  doubles as a simple history if ever needed later. A Puzzle Rush score
 *  leaves `mode` to the table's default, so it saves the same before and
 *  after supabase/009_tactica_leaderboard.sql; a Tactica score needs that
 *  file run, and is quietly dropped until it is. */
export async function submitRushScore({ duration, solved, displayName, mode = "rush" }) {
  const supabase = await getSupabase();
  if (!supabase) return;
  try {
    await supabase.from("rush_scores").insert({
      client_id: getClientId(),
      display_name: (displayName || "").trim().slice(0, 24) || null,
      duration_seconds: duration,
      solved,
      ...(mode === "rush" ? null : { mode }),
    });
  } catch {
    /* leaderboard is a nice-to-have, not worth surfacing an error over */
  }
}

/** Top N players for one Rush duration (`since`: only scores from then on), best solved count first (earliest
 *  achiever breaks ties). Every run is stored as its own row, so this
 *  fetches a deeper slice and keeps only each player's best run --
 *  otherwise one person's ten attempts could fill the whole board.
 *  Reads the rush_leaderboard view (supabase/006_leaderboard_safety.sql),
 *  which leaves out players' private ids; before that file has been run it
 *  falls back to the table. Before 009 has been run the view has no `mode`:
 *  Puzzle Rush then reads it unfiltered (every row is Puzzle Rush) and
 *  Tactica has no scores. Names that aren't fit to show become "Player".
 *  Returns [] when there's no database set up, and LOAD_FAILED when the
 *  scores couldn't be fetched (offline, server trouble), so the page can
 *  say so instead of "no scores yet". The library's own retries are off:
 *  they kept "Loading…" up for over 20 seconds before the Try again button. */
export const LOAD_FAILED = "failed";
export async function fetchLeaderboard(duration, limit = 10, mode = "rush", since = null) {
  const supabase = await getSupabase();
  if (!supabase) return [];
  try {
    const top = (table, key, byMode) => {
      let q = supabase
        .from(table)
        .select(key + ", display_name, solved, created_at")
        .eq("duration_seconds", duration);
      if (since) q = q.gte("created_at", since);
      return (byMode ? q.eq("mode", mode) : q)
        .order("solved", { ascending: false })
        .order("created_at", { ascending: true })
        .limit(limit * 10)
        .retry(false);
    };
    let key = "player_key";
    let { data, error } = await top("rush_leaderboard", key, true);
    if (error && mode !== "rush") return LOAD_FAILED;
    if (error) ({ data, error } = await top("rush_leaderboard", key, false));
    if (error) { key = "client_id"; ({ data, error } = await top("rush_scores", key, false)); }
    if (error || !data) return LOAD_FAILED;
    const seen = new Set();
    const best = [];
    for (const row of data) {
      if (seen.has(row[key])) continue;
      seen.add(row[key]);
      best.push({ display_name: cleanName(row.display_name), solved: row.solved, created_at: row.created_at });
      if (best.length >= limit) break;
    }
    return best;
  } catch {
    return LOAD_FAILED;
  }
}

/** A finished Chess Run (Chess Tactica), started from floor 1. Its
 *  score is floors cleared, a challenged floor counting double. A finished
 *  run is saved as floor 40, which is what the database knows as the end
 *  (the run had 40 floors until 2026-12-26, and has 32 now). Saved only
 *  once supabase/010_run_leaderboard.sql has been run; quietly dropped
 *  before that. Never throws. */
export async function submitRunScore({ score, floor, won = false, hard = false, displayName }) {
  const supabase = await getSupabase();
  if (!supabase) return;
  try {
    await supabase.from("run_scores").insert({
      client_id: getClientId(),
      display_name: (displayName || "").trim().slice(0, 24) || null,
      score: Math.max(0, Math.min(100, Math.round(score))),
      floor: won ? 40 : Math.max(1, Math.min(40, Math.round(floor))),
      won: !!won,
      hard: !!hard,
    });
  } catch {
    /* a nice-to-have, like the Rush leaderboard */
  }
}

/** The top Chess Run players: best score first, then the furthest
 *  floor, then whoever got there first; one row per player (their best).
 *  LOAD_FAILED when it couldn't be fetched (or before 010 has been run). */
export async function fetchRunLeaderboard(limit = 10, since = null) {
  const supabase = await getSupabase();
  if (!supabase) return [];
  try {
    let query = supabase
      .from("run_leaderboard")
      .select("player_key, display_name, score, floor, won, hard, created_at");
    if (since) query = query.gte("created_at", since);
    const { data, error } = await query
      .order("score", { ascending: false })
      .order("floor", { ascending: false })
      .order("created_at", { ascending: true })
      .limit(limit * 10)
      .retry(false);
    if (error || !data) return LOAD_FAILED;
    const seen = new Set();
    const best = [];
    for (const row of data) {
      if (seen.has(row.player_key)) continue;
      seen.add(row.player_key);
      best.push({ display_name: cleanName(row.display_name), solved: row.score, floor: row.floor, won: row.won, hard: row.hard, created_at: row.created_at });
      if (best.length >= limit) break;
    }
    return best;
  } catch {
    return LOAD_FAILED;
  }
}

/** One row of the Wall of Fame as the page shows it, or null if its game
 *  isn't a real checkmate by the player: the database can't tell, so every
 *  game is replayed here first. */
export function wallEntry(row) {
  const color = row.player_color === -1 ? -1 : 1;
  const eng = createEngine();
  const moves = Array.isArray(row.moves) ? row.moves : [];
  if (!moves.length || replayIntoEngine(eng, moves).applied.length !== moves.length) return null;
  const over = gameResult(eng);
  if (over?.reason !== "Checkmate" || over.winner !== color) return null;
  return { display_name: cleanName(row.display_name), wins: row.wins, created_at: row.created_at, color, moves };
}

/** The Wall of Fame: everyone who beat Rank Bot without help, newest win
 *  first (supabase/017_wall_of_fame.sql). LOAD_FAILED when it couldn't be
 *  fetched. */
export async function fetchWall(limit = 50) {
  const supabase = await getSupabase();
  if (!supabase) return [];
  try {
    const { data, error } = await supabase.from("rank_bot_wall")
      .select("display_name, player_color, moves, created_at, wins")
      .order("created_at", { ascending: false }).limit(limit).retry(false);
    return error || !data ? LOAD_FAILED : data.map(wallEntry).filter(Boolean);
  } catch {
    return LOAD_FAILED;
  }
}
