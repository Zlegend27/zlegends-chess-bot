/* The big puzzle pool behind Puzzle Rush, Puzzle Rank and Chess Tactica:
   about 50,000 Lichess puzzles in files of 300 rating points each
   (public/tactica-puzzles/, built by scripts/import-tactica-puzzles.mjs),
   fetched only when something needs them and kept for the rest of the visit.
   Each rating's puzzles are split into three sets alike; a visit uses one
   of the sets, picked at random, so the puzzles vary for the same download
   (racing a friend's Puzzle Rush uses the friend's set).

   A row from a file is light: enough to choose by (id, rating, side,
   length). expandPuzzle turns the chosen one into a full puzzle, with the
   solver's position, the solution in chess notation, and the position and
   move that came just before it (`before`, `lead`), so the game can show
   the opponent making that move.

   If the files can't be fetched (offline, or not deployed), callers fall
   back to the small set bundled with the site. */
import { fetchInTime } from "../utils/fetchInTime.js";
import { createEngine } from "../engine/chessEngine.js";

const WIDTH = 300, LOWEST = 400, HIGHEST = 2500;
/** Each file's lowest rating: 400 (everything under 700), 700, 1000 ... 2500 (and up). */
export const BUCKETS = Array.from({ length: (HIGHEST - LOWEST) / WIDTH + 1 }, (_, i) => LOWEST + i * WIDTH);

/** The three sets' file-name endings: 400.json, 400b.json, 400c.json. */
export const SETS = ["", "b", "c"];
export const mySet = SETS[Math.floor(Math.random() * SETS.length)];

export const bucketOf = (rating) => Math.min(HIGHEST, Math.max(LOWEST, LOWEST + Math.floor((rating - LOWEST) / WIDTH) * WIDTH));

/** The files that hold puzzles within `reach` of a rating. */
export function bucketsNear(rating, reach = 150) {
  const out = [];
  for (let b = bucketOf(rating - reach); b <= bucketOf(rating + reach); b += WIDTH) out.push(b);
  return out;
}

/** A file's row as a light puzzle. The solver is the side NOT to move in
 *  the stored position (the opponent moves first). */
export const lightRow = ([id, rating, before, uci, themes = ""]) => ({
  id, rating, before, uci, themes,
  side: before.split(" ")[1] === "w" ? -1 : 1,
  plies: uci.split(" ").length - 1,
});

const engine = createEngine();
/** The full puzzle for a light row: { id, rating, fen, moves, before, lead, themes }.
 *  A puzzle that is already full (the bundled set) comes back unchanged.
 *  Returns null if the row doesn't replay, which the import rules out. */
export function expandPuzzle(row) {
  if (!row || row.moves) return row;
  const [lead, ...rest] = row.uci.split(" ");
  try {
    engine.loadFen(row.before);
    const first = engine.moveFromUci(lead);
    if (!first) return null;
    engine.make(first);
    const fen = engine.fen();
    const moves = [];
    for (const uci of rest) {
      const m = engine.moveFromUci(uci);
      if (!m) return null;
      moves.push(engine.sanOf(m));
      engine.make(m);
    }
    return { id: row.id, rating: row.rating, fen, moves, before: row.before, lead, themes: row.themes };
  } catch {
    return null;
  }
}

/** Up to `count` of the light rows that make a good show: one move that
 *  takes a piece and is checkmate. A run opens on one of these, so its first
 *  capture ends a battle. In a random order; stops looking once it has
 *  enough. */
export function showyRows(rows, count = 12, random = Math.random) {
  const order = rows.filter((r) => r.plies === 1).map((r) => [random(), r]).sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const [, row] of order) {
    if (out.length >= count) break;
    if (/x.*#$/.test(expandPuzzle(row)?.moves[0] ?? "")) out.push(row);
  }
  return out;
}

const files = new Map(); // file name -> Promise of light rows ([] if it couldn't be fetched)
const arrived = new Map(); // file name -> its rows, once they're here
function loadBucket(bucket, set) {
  const file = bucket + set;
  if (!files.has(file)) {
    files.set(file, fetchInTime(`/tactica-puzzles/${file}.json`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((rows) => { const light = rows.map(lightRow); arrived.set(file, light); return light; })
      .catch(() => { files.delete(file); return []; }));
  }
  return files.get(file);
}

/** Light puzzles around a rating, for pickPuzzle. Empty if nothing could
 *  be fetched. */
export async function poolNear(rating, reach = 150, set = mySet) {
  const lists = await Promise.all(bucketsNear(rating, reach).map((b) => loadBucket(b, set)));
  return lists.flat();
}

/** The rows of a set that are here already, without waiting for any. */
export const rowsHere = (set = mySet) => BUCKETS.flatMap((b) => arrived.get(b + set) ?? []);

/** One puzzle's light row, from the file it's in. Undefined if it isn't there. */
export const rowById = async (id, bucket, set) => (await loadBucket(bucket, set)).find((r) => r.id === id);

/** Starts fetching the files around a rating without waiting for them. */
export const warmPool = (rating) => { poolNear(rating); };
