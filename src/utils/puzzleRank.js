/* Puzzle Rank: rated puzzles, after Chess.com's rated puzzle mode.

   - You have a puzzle rating. It starts low (START), so the first puzzles
     are easy, and each puzzle is chosen near your rating.
   - One try per puzzle. A wrong move fails it; solving it wins rating.
   - Time matters: solving within the puzzle's target time counts as a full
     win. Slower solves count for less, down to 40% at three times the
     target, so a very slow solve of an easy puzzle can even cost a few
     points (as on Chess.com).
   - The rating moves like Elo against the puzzle's own rating, with big
     steps for your first puzzles (provisional) so you reach your level
     quickly, settling to small steps after 20.

   Pure functions here; App.jsx keeps the state (storage key below). */

export const SAVE_KEY = "puzzleRank";
export const START = 500;
const FLOOR = 100;
const SEEN_KEEP = 400;

export const freshState = () => ({ rating: START, played: 0, solved: 0, best: START, streak: 0, history: [], seen: [] });

/** A saved state, repaired if it's missing parts or from an older version. */
export function loadState(saved) {
  const s = { ...freshState(), ...(saved && typeof saved === "object" ? saved : {}) };
  if (!Number.isFinite(s.rating)) s.rating = START;
  if (!Array.isArray(s.history)) s.history = [];
  if (!Array.isArray(s.seen)) s.seen = [];
  return s;
}

/** Your moves in a puzzle (the solution alternates yours and the reply). */
export const playerMoves = (puzzle) => Math.ceil(puzzle.moves.length / 2);

/** How long a puzzle should take, in seconds: longer for more moves and for
 *  harder puzzles. A one-mover around 600 is about 19 s, a three-mover
 *  around 2000 about a minute. */
export function targetSeconds(puzzle) {
  const base = 8 + 10 * playerMoves(puzzle);
  return Math.round(base * (0.8 + Math.max(0, puzzle.rating) / 2500));
}

/** The result counted for rating: 0 for a miss; for a solve, 1 within the
 *  target time, falling to 0.4 at three times the target. */
export function scoreFor(solved, seconds, target) {
  if (!solved) return 0;
  if (seconds <= target) return 1;
  return Math.max(0.4, 1 - (0.6 * (seconds - target)) / (2 * target));
}

/** How far one puzzle can move the rating: big while provisional. */
export const kFactor = (played) => Math.max(16, 96 - 4 * played);

export const expected = (rating, puzzleRating) => 1 / (1 + 10 ** ((puzzleRating - rating) / 400));

/** The rating change for one rated puzzle. */
export function ratingChange(state, puzzle, solved, seconds) {
  const target = targetSeconds(puzzle);
  const score = scoreFor(solved, seconds, target);
  const delta = Math.round(kFactor(state.played) * (score - expected(state.rating, puzzle.rating)));
  return { delta: Math.max(FLOOR - state.rating, delta), score, target };
}

/** The state after a rated puzzle, and what happened. */
export function applyResult(state, puzzle, solved, seconds) {
  const { delta, target } = ratingChange(state, puzzle, solved, seconds);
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
  };
  return { state: next, delta, target, solved, seconds: Math.round(seconds), rating };
}

/** The next puzzle: one you haven't seen lately, close to your rating (a
 *  little either side, so it isn't the same difficulty every time). `pool`
 *  holds light puzzles with `id` and `rating`; `rand` is for tests. */
export function pickNext(pool, state, rand = Math.random) {
  if (!pool.length) return null;
  const seen = new Set(state.seen);
  const aim = state.rating + Math.round((rand() - 0.45) * 160);
  for (const reach of [75, 150, 250, 400, Infinity]) {
    const near = pool.filter((p) => Math.abs(p.rating - aim) <= reach && !seen.has(p.id));
    if (near.length) return near[Math.floor(rand() * near.length)];
  }
  /* Everything nearby has been seen: allow repeats, still near the rating. */
  const sorted = [...pool].sort((a, b) => Math.abs(a.rating - aim) - Math.abs(b.rating - aim));
  return sorted[Math.floor(rand() * Math.min(20, sorted.length))];
}
