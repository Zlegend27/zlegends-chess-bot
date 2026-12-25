/* Puzzle Rank: rated puzzles, after Chess.com's rated puzzle mode.

   - You have a puzzle rating. It starts low (START), so the first puzzles
     are easy.
   - It gets harder the further you go (owner's call, 2026-12-25: no modes
     to pick from). The first puzzle is a little under your rating, and each
     solve in a row makes the next one harder; a miss brings it back down.
     And as your rating climbs, all of it climbs.
   - One try per puzzle. A wrong move fails it; solving it wins rating.
   - Only right or wrong counts. Your time is shown, and a quick solve says
     so, but a careful player isn't rated lower for thinking (Chess.com took
     time out of its puzzle ratings in 2025).
   - The rating moves like Elo against the puzzle's own rating, with big
     steps for your first puzzles (provisional) so you reach your level
     quickly, settling to small steps after 20.

   Pure functions here; App.jsx keeps the state (storage key below). */
import { mainTheme } from "./puzzleThemes";

export const SAVE_KEY = "puzzleRank";
export const START = 500;
const FLOOR = 100;
const SEEN_KEEP = 400;

export const freshState = () => ({ rating: START, played: 0, solved: 0, best: START, streak: 0, history: [], seen: [], themes: {} });

/** A saved state, repaired if it's missing parts or from an older version. */
export function loadState(saved) {
  const s = { ...freshState(), ...(saved && typeof saved === "object" ? saved : {}) };
  if (!Number.isFinite(s.rating)) s.rating = START;
  if (!Array.isArray(s.history)) s.history = [];
  if (!Array.isArray(s.seen)) s.seen = [];
  if (!s.themes || typeof s.themes !== "object" || Array.isArray(s.themes)) s.themes = {};
  return s;
}

/** Your moves in a puzzle (the solution alternates yours and the reply). */
export const playerMoves = (puzzle) => Math.ceil(puzzle.moves.length / 2);

/** A quick solve is one within this many seconds: longer for more moves and for
 *  harder puzzles. A one-mover around 600 is about 19 s, a three-mover
 *  around 2000 about a minute. */
export function targetSeconds(puzzle) {
  const base = 8 + 10 * playerMoves(puzzle);
  return Math.round(base * (0.8 + Math.max(0, puzzle.rating) / 2500));
}

/** How far one puzzle can move the rating: big while provisional. */
export const kFactor = (played) => Math.max(16, 96 - 4 * played);

export const expected = (rating, puzzleRating) => 1 / (1 + 10 ** ((puzzleRating - rating) / 400));

/** The rating change for one rated puzzle. A solve always wins something. */
export function ratingChange(state, puzzle, solved) {
  const delta = Math.round(kFactor(state.played) * ((solved ? 1 : 0) - expected(state.rating, puzzle.rating)));
  if (solved) return Math.max(1, delta);
  return Math.min(0, Math.max(FLOOR - state.rating, delta));
}

/** The record by theme ({ code: [solved, tried] }) with one more result. */
function countTheme(themes, puzzle, solved) {
  const code = mainTheme(puzzle);
  if (!code) return themes;
  const [won, tried] = Array.isArray(themes[code]) ? themes[code] : [0, 0];
  return { ...themes, [code]: [won + (solved ? 1 : 0), tried + 1] };
}

/** The themes missed most often, worst first: { code, solved, tried }. Only
 *  ones tried a few times, and not ones always solved. */
export function weakThemes(state, count = 3, least = 3) {
  return Object.entries(state.themes)
    .map(([code, [solved, tried]]) => ({ code, solved, tried }))
    .filter((t) => t.tried >= least && t.solved < t.tried)
    .sort((a, b) => a.solved / a.tried - b.solved / b.tried || b.tried - a.tried)
    .slice(0, count);
}

/** The state after a rated puzzle, and what happened. */
export function applyResult(state, puzzle, solved, seconds) {
  const delta = ratingChange(state, puzzle, solved);
  const rating = state.rating + delta;
  const next = {
    ...state,
    rating,
    played: state.played + 1,
    solved: state.solved + (solved ? 1 : 0),
    best: Math.max(state.best, rating),
    streak: solved ? state.streak + 1 : 0,
    history: [...state.history, { id: puzzle.id, r: puzzle.rating, ok: solved, s: Math.round(seconds), d: delta }].slice(-50),
    seen: [...state.seen.filter((id) => id !== puzzle.id), puzzle.id].slice(-SEEN_KEEP),
    themes: countTheme(state.themes ?? {}, puzzle, solved),
  };
  return { state: next, delta, fast: solved && seconds <= targetSeconds(puzzle), solved, seconds: Math.round(seconds), rating };
}

/* How far from your rating the next puzzle aims: under it to begin with (about
   two in three get solved), and harder with every solve in a row. */
const EASE = -120, CLIMB = 30, HARDEST_AIM = 180;
export const aimFor = (state) => state.rating + Math.min(HARDEST_AIM, EASE + CLIMB * (state.streak || 0));

/** The next puzzle: one you haven't seen lately, close to what aimFor asks
 *  for. `pool` holds light puzzles with `id` and `rating`; `rand` is for
 *  tests. */
export function pickNext(pool, state, rand = Math.random) {
  if (!pool.length) return null;
  const seen = new Set(state.seen);
  const aim = aimFor(state);
  for (const reach of [20, 75, 150, 250, 400, Infinity]) {
    const near = pool.filter((p) => Math.abs(p.rating - aim) <= reach && !seen.has(p.id));
    if (near.length) return near[Math.floor(rand() * near.length)];
  }
  /* Everything nearby has been seen: allow repeats, still near the rating. */
  const sorted = [...pool].sort((a, b) => Math.abs(a.rating - aim) - Math.abs(b.rating - aim));
  return sorted[Math.floor(rand() * Math.min(20, sorted.length))];
}
