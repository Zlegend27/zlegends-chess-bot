/* Your training, on Learn, for players with a chess report: five puzzles a
   day on what their games say they keep getting wrong. Up to two are
   positions from their own games, where one move was clearly right and they
   played another; the rest are puzzles on the same themes at their level.
   What Zlegend2700 says about each is in teach.js. Kept with the report it comes from: on this device, and on
   the account when signed in (progressSync.js). */
import { createEngine } from "../engine/chessEngine.js";
import { FINDINGS } from "./chessReport.js";
import { moveBySan, uciOf } from "./chessMoves.js";
import { encodeThemes } from "./puzzleThemes.js";
import { trainable } from "./reportGames.js";
import { expandPuzzle, poolNear } from "../tactica/puzzlePool.js";
import { noteProgress } from "./progressNote.js";
import { loadSetting, saveSetting } from "./storage.js";

const KEY = "training";
export const SET_SIZE = 5;
const OWN = 2;
const LONGEST = 5; // half-moves
const EASIEST = 500, HARDEST = 2200;
export const SEEN_KEEP = 400;
const clamp = (n) => Math.min(HARDEST, Math.max(EASIEST, Math.round(n)));

const codesOf = (p) => (Array.isArray(p.themes) ? encodeThemes(p.themes.join(" ")) : p.themes || "");

/** Where training starts: their puzzle rating here if they have one, else a
 *  guess from their rating in the games. Lichess ratings run higher. */
export function firstLevel(saved, rank) {
  if (rank?.played >= 5) return clamp(rank.rating);
  const elo = saved.games.map((g) => g.elo).find(Number.isFinite);
  return clamp(elo == null ? 900 : saved.site === "lichess" ? elo - 200 : elo);
}

/** Positions from their own games to try again, the report's findings
 *  first, leaving out ones already solved. */
export function ownPuzzles(saved, solved, count = OWN) {
  const order = trainable(saved).map((f) => f.id);
  const rank = (s) => { const i = order.indexOf(s.k); return i < 0 ? (s.end && order.includes("endgame") ? order.indexOf("endgame") : order.length) : i; };
  const spots = saved.games.flatMap((g) => g.slips.filter((s) => s.only).map((s) => ({ g, s, id: `own:${g.id}:${s.i}` })))
    .filter((x) => !solved.includes(x.id))
    .sort((a, b) => rank(a.s) - rank(b.s) || b.s.loss - a.s.loss);
  const out = [], used = new Set();
  for (const { g, s, id } of spots) {
    if (out.length === count) break;
    if (used.has(g.id)) continue; // not twice from one game
    const eng = createEngine();
    const moves = g.moves.split(" ");
    let before = null, lead = null, ok = true;
    for (let k = 0; k < s.i && ok; k++) {
      const m = moveBySan(eng, moves[k]);
      if (m === undefined) { ok = false; break; }
      if (k === s.i - 1) { before = eng.fen(); lead = uciOf(m); }
      eng.make(m);
    }
    if (!ok || moveBySan(eng, s.best) === undefined) continue;
    used.add(g.id);
    out.push({ id, rating: null, fen: eng.fen(), moves: [s.best], before, lead, training: { from: g.opponent, played: moves[s.i], kind: s.k, tactic: s.t } });
  }
  return out;
}

/** `count` puzzles on a finding's themes, near `level`, unseen if possible. */
export function themedPuzzles(pool, codes, level, count, seen, random = Math.random) {
  const fits = pool.filter((p) => (p.plies ?? p.moves.length) <= LONGEST && [...codesOf(p)].some((c) => codes.includes(c)));
  const out = [];
  for (const reach of [75, 150, 300, Infinity]) {
    const near = fits.filter((p) => Math.abs(p.rating - level) <= reach && !seen.has(p.id) && !out.includes(p));
    while (out.length < count && near.length) out.push(near.splice(Math.floor(random() * near.length), 1)[0]);
    if (out.length === count) break;
  }
  return out;
}

export const trainingFrom = (t) => (t && Array.isArray(t.queue) && Array.isArray(t.done) ? t : null);
export const loadTraining = () => trainingFrom(loadSetting(KEY, null));
/** Puts a synced training on the device. */
export const setTrainingData = (t) => saveSetting(KEY, t);
export function saveTraining(t) {
  saveSetting(KEY, { ...t, at: Date.now() });
  noteProgress("training");
}

/** Whether today's five are all solved. */
export const trainingDone = (t, day) => t?.day === day && t.queue.length === 0 && t.done.length > 0;

/** Today's training, made the first time it's asked for each day (or for a
 *  different player's report). Resolves to null if there's nothing to train. */
export async function todaysTraining(saved, day, rank) {
  const old = loadTraining();
  if (old?.day === day && old.key === saved.key) return old;
  const same = old?.key === saved.key ? old : null;
  const found = trainable(saved);
  if (!found.length) return null;
  const level = same?.level ?? firstLevel(saved, rank);
  const solved = same?.solved ?? [], seen = new Set(same?.seen ?? []);
  const own = ownPuzzles(saved, solved);
  let pool = await poolNear(level, 200);
  if (!pool.length) pool = (await import("./puzzles.js")).PUZZLES;
  const themed = [];
  const take = (codes, count) => {
    for (const row of themedPuzzles(pool, codes, level, count, seen)) {
      seen.add(row.id);
      const p = expandPuzzle(row);
      if (p) themed.push({ ...p, training: {} });
    }
  };
  const left = SET_SIZE - own.length;
  /* Mostly the worst one, and one of the next. */
  if (found[1]) take(FINDINGS[found[1].id].train, 1);
  take(FINDINGS[found[0].id].train, left - themed.length);
  if (!own.length && !themed.length) return null;
  /* Warm up on a puzzle, with their own positions in between. */
  const queue = [];
  while (themed.length || own.length) { if (themed.length) queue.push(themed.pop()); if (own.length) queue.push(own.shift()); }
  const next = { key: saved.key, day, level, queue, done: [], solved, seen: [...seen].slice(-SEEN_KEEP) };
  saveTraining(next);
  return next;
}

/** After a puzzle: solved, it's done, and the level follows how it went;
 *  skipped, it goes to the back. Returns the new state. */
export function afterPuzzle(t, id, { solved, firstTry = true }) {
  const at = t.queue.findIndex((p) => p.id === id);
  if (at < 0) return t;
  const puzzle = t.queue[at], rest = t.queue.filter((p) => p.id !== id);
  if (!solved) return { ...t, queue: [...rest, puzzle] };
  return {
    ...t, queue: rest, done: [...t.done, id],
    level: puzzle.rating == null ? t.level : clamp(t.level + (firstTry ? 25 : -40)),
    solved: puzzle.rating == null ? [...t.solved, id].slice(-SEEN_KEEP) : t.solved,
  };
}

/** The line under Your training's name on Learn. */
export function trainingNote({ finding, solved, of, done, misses }) {
  if (done && !misses) return "Done for today.";
  if (solved && !done) return `${solved} of ${of} solved today.`;
  if (finding && !done) return `Five puzzles for ${FINDINGS[finding.id].fix}.`;
  return misses ? `${misses === 1 ? "One puzzle" : `${misses} puzzles`} to get back.` : "Puzzles picked from your own games.";
}
