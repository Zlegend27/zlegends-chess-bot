/* Which puzzle comes next in a Puzzle Rush, the same for the site's and
   Tactica's: a smooth climb from very easy puzzles, a little harder with
   every solve. A miss doesn't make it harder or easier. Puzzles come from
   the big pool (tactica/puzzlePool.js), and ones seen in recent runs are
   kept for last, so runs don't repeat. */
import { poolNear, rowsHere, rowById, expandPuzzle, mySet } from "../tactica/puzzlePool";
import { loadSetting, saveSetting } from "./storage";

/* Steeper since 2026-12-25 (owner's call: +40 a solve felt slow; a 21-solve
   run only reached 1200). 1000 after 10 solves, 1600 after 20, 2200 after 30,
   then gentler, since every step up there is a big one. */
const START = 400, STEP = 60;
const GENTLER_AT = 30, GENTLE_STEP = 40, TOP = 2750;
const SEEN_KEY = "rushSeen", SEEN_KEEP = 1200;

/** The rating to aim for after `solved` solves this run. */
export const rushRating = (solved) =>
  Math.min(TOP, START + STEP * Math.min(solved, GENTLER_AT) + GENTLE_STEP * Math.max(0, solved - GENTLER_AT));

/** The longest puzzle to serve, in half-moves: one or two moves early on,
 *  so the first ones go quickly. */
export const rushMaxPlies = (solved) => (solved < 7 ? 3 : solved < 17 ? 5 : Infinity);

const pliesOf = (p) => p.plies ?? p.moves.length;

/** A puzzle for this point in the run: near the rating, short enough, not
 *  used this run, and unseen lately if there is one. Null for no puzzles. */
export function pickRush(pool, solved, used, seen, random = Math.random) {
  const rating = rushRating(solved), longest = rushMaxPlies(solved);
  let stale = null;
  for (const reach of [20, 50, 100, 200, 400, Infinity]) {
    const near = pool.filter((p) => !used.has(p.id) && Math.abs(p.rating - rating) <= reach && (reach === Infinity || pliesOf(p) <= longest));
    const fresh = near.filter((p) => !seen.has(p.id));
    if (fresh.length) return fresh[Math.floor(random() * fresh.length)];
    if (!stale && near.length) stale = near;
    if (reach >= 200 && stale) break;
  }
  return stale ? stale[Math.floor(random() * stale.length)] : null;
}

/* How long a run waits for a file of puzzles on a weak signal before it
   carries on with what it has. The clock stands still meanwhile, but the
   board just sat there, for up to 15 seconds. */
const PATIENCE_MS = 1500;
const inTime = (promise, ms) => Promise.race([promise.catch(() => []), new Promise((r) => setTimeout(r, ms, []))]);
const bundled = () => import("./puzzles").then((m) => m.PUZZLES);

/** Puzzles to choose from for a rating: the files for it, or, if they don't
 *  come soon, what is nearest of the rest. Only waits long when there is
 *  nothing at all. `signal.weak` remembers a file that didn't come, so the
 *  puzzles after it hardly wait until one does. */
async function poolFor(rating, set, signal) {
  const files = poolNear(rating, 100, set);
  const pool = await inTime(files, signal.weak ? 100 : PATIENCE_MS);
  signal.weak = !pool.length;
  if (pool.length) return pool;
  const here = rowsHere(set);
  if (here.some((p) => Math.abs(p.rating - rating) <= 100)) return here;
  const own = await inTime(bundled(), PATIENCE_MS);
  if (own.length || here.length) return [...here, ...own];
  const late = await files;
  return late.length ? late : bundled().catch(() => []);
}

/** One run's puzzles. `next(solved)` resolves to the next full puzzle, and
 *  starts fetching what comes later. If the pool can't be fetched it falls
 *  back to the set bundled with the site. In a race (utils/rushRace.js) the
 *  friend's puzzles come first, in the order they had them; past the end of
 *  their run it carries on as usual. `set` is where the puzzles come from,
 *  and `known` how many of the race's puzzles were already seen here. */
export function createRushFeed(race = null) {
  const set = race?.set ?? mySet;
  const ahead = [...(race?.rows ?? [])];
  const used = new Set(), signal = { weak: false };
  const saved = loadSetting(SEEN_KEY, []);
  let recent = Array.isArray(saved) ? saved : [];
  const known = ahead.filter((r) => recent.includes(r.id)).length;
  const remember = (puzzle) => {
    used.add(puzzle.id);
    recent = [...recent.filter((id) => id !== puzzle.id), puzzle.id].slice(-SEEN_KEEP);
    saveSetting(SEEN_KEY, recent);
    return puzzle;
  };
  const next = async (solved) => {
    while (ahead.length) {
      const { id, bucket } = ahead.shift();
      if (ahead.length) rowById(ahead[0].id, ahead[0].bucket, set);
      const row = (await rowById(id, bucket, set)) ?? (await import("./puzzles")).PUZZLES.find((p) => p.id === id);
      const puzzle = expandPuzzle(row);
      if (puzzle) return remember(puzzle);
    }
    const pool = await poolFor(rushRating(solved), set, signal);
    poolNear(rushRating(solved + 8), 100, set);
    const seen = new Set(recent);
    for (let tries = 0; tries < 4; tries++) {
      const row = pickRush(pool, solved, used, seen);
      if (!row) break;
      used.add(row.id);
      const puzzle = expandPuzzle(row);
      if (puzzle) return remember(puzzle);
    }
    return null;
  };
  return { next, set, known };
}

/** Starts fetching a run's first puzzles without waiting for them. */
export const warmRush = (set = mySet) => { poolNear(START, 100, set); };
