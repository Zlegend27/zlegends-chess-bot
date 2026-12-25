/* Reviews kept on the player's account (supabase/016_profiles.sql): the
   game, its grades and the engine's better moves, so one opens again on any
   device without grading. Signed out, a review the player asked to save
   waits on this device while they log in (Google and Discord leave the
   page), then is saved. */
import { getSupabase } from "./supabase";
import { createEngine } from "../engine/chessEngine";
import { gameAccuracies } from "./reviewScoring";
import { loadSetting, saveSetting } from "./storage";

const PENDING = "pendingReview";
const PENDING_MS = 60 * 60 * 1000;
const SLIPS = new Set(["mistake", "blunder", "miss"]);

/** The plies worth practicing: the slips of `side` (both sides' when it's
 *  null) that have a better move to find. */
export function slipPlies(grades, bestSans, side) {
  const parity = side == null ? null : side === 1 ? 0 : 1;
  return (grades ?? []).flatMap((g, i) => (SLIPS.has(g) && (parity == null || i % 2 === parity) && bestSans?.[i] ? [i] : []));
}

/* A short fingerprint of the moves (FNV-1a, twice), so the same game isn't
   saved twice however it was opened. */
function fingerprint(text) {
  const run = (h) => { for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
  return run(2166136261) + run(5381);
}

/** A graded review as a row to save. `meta`: { site, side, opponent,
 *  outcome, playedAt }. */
export function reviewRow({ moves, grades, detail, meta, pgn }) {
  const acc = gameAccuracies(detail.plyScores);
  const mine = meta.side === 1 ? acc?.white : acc?.black;
  /* A game played here is opened from the board it ended on and from Game
     History, which clock it a moment apart, so its time is left out. */
  const when = meta.site === "zlegend" ? "" : meta.playedAt ?? "";
  return {
    game_key: fingerprint(`${meta.side}|${when}|${meta.opponent}|${moves.join(" ")}`),
    site: meta.site, side: meta.side,
    opponent: (meta.opponent || "Opponent").slice(0, 80),
    outcome: ["win", "loss", "draw"].includes(meta.outcome) ? meta.outcome : null,
    accuracy: Number.isFinite(mine) ? Math.round(mine) : null,
    mistakes: slipPlies(grades, detail.bestSans, meta.side).length,
    played_at: meta.playedAt ? new Date(meta.playedAt).toISOString() : null,
    pgn,
    detail: { v: 1, moves, grades, scores: detail.scores, bestSans: Array.from(detail.bestSans, (s) => s ?? null), scoreOk: detail.scoreOk, plyScores: detail.plyScores },
  };
}

/** The grades of a saved row, ready for the board, or null if they don't fit
 *  the game (then it's graded again). */
export function restoreGrades(row, moves) {
  const d = row?.detail;
  if (d?.v !== 1 || !Array.isArray(d.grades) || d.grades.length !== moves.length || d.moves?.join(" ") !== moves.join(" ")) return null;
  if (d.scores?.length !== moves.length + 1 || d.plyScores?.length !== moves.length || !Array.isArray(d.bestSans)) return null;
  const eng = createEngine();
  const fens = [eng.fen()];
  for (const san of moves) {
    const mv = eng.legalMoves().find((m) => eng.sanOf(m) === san);
    if (!mv) return null;
    eng.make(mv);
    fens.push(eng.fen());
  }
  return { grades: d.grades, detail: { scores: d.scores, bestSans: d.bestSans, scoreOk: d.scoreOk, plyScores: d.plyScores, fens } };
}

/** Saves (or updates) a review on the signed-in account. Resolves to its
 *  id, or null if it couldn't be saved. */
export async function saveReview(row, userId) {
  try {
    const supabase = await getSupabase();
    if (!supabase || !userId) return null;
    const { data, error } = await supabase.from("saved_reviews")
      .upsert({ ...row, user_id: userId }, { onConflict: "user_id,game_key" }).select("id").single();
    return error ? null : data.id;
  } catch {
    return null;
  }
}

export const holdReview = (row) => saveSetting(PENDING, { row, at: Date.now() });
/** The review waiting for a log-in, once, if it's recent. */
export function takeHeldReview(now = Date.now()) {
  const held = loadSetting(PENDING, null);
  if (!held) return null;
  saveSetting(PENDING, null);
  return held.row && now - held.at < PENDING_MS ? held.row : null;
}

const LIST = "id,site,side,opponent,outcome,accuracy,mistakes,practiced,played_at,created_at";
/** Every saved review, newest first, without the games themselves. Resolves
 *  to { reviews } or { error }. */
export async function fetchSavedReviews() {
  try {
    const supabase = await getSupabase();
    const { data, error } = (await supabase?.from("saved_reviews").select(LIST).order("created_at", { ascending: false }).limit(300)) ?? { error: true };
    return error ? { error: "Couldn't load your saved games." } : { reviews: data };
  } catch {
    return { error: "Couldn't load your saved games." };
  }
}

export async function fetchSavedReview(id) {
  try {
    const supabase = await getSupabase();
    const { data } = (await supabase?.from("saved_reviews").select("*").eq("id", id).maybeSingle()) ?? {};
    return data ?? null;
  } catch {
    return null;
  }
}

export async function removeSavedReview(id) {
  try {
    const supabase = await getSupabase();
    const { error } = (await supabase?.from("saved_reviews").delete().eq("id", id)) ?? { error: true };
    return !error;
  } catch {
    return false;
  }
}

export async function markPracticed(id) {
  try {
    const supabase = await getSupabase();
    await supabase?.from("saved_reviews").update({ practiced: true }).eq("id", id);
  } catch { /* it's offered again next time */ }
}

/** What the profile shows: the last ten accuracies in the order the games
 *  were played, how many mistakes are still to practice and the reviews
 *  they're in (`open`, ids, newest first). */
export function reviewSummary(reviews) {
  const when = (r) => Date.parse(r.played_at || r.created_at) || 0;
  const accuracy = reviews.filter((r) => r.accuracy != null).sort((a, b) => when(b) - when(a)).slice(0, 10).reverse().map((r) => r.accuracy);
  const open = reviews.filter((r) => !r.practiced && r.mistakes > 0);
  return { accuracy, mistakes: open.reduce((n, r) => n + r.mistakes, 0), open: open.map((r) => r.id) };
}
