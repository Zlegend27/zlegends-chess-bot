/* "Practice your misses": every puzzle missed in Puzzle Rush, Puzzle Rush
   Tactica or Puzzle Rank, kept until it's solved: on this device, and on
   the account when signed in (progressSync.js). Oldest first; the newest
   KEEP are kept. */
import { noteProgress } from "./progressNote.js";
import { loadSetting, saveSetting } from "./storage.js";

const KEY = "missedPuzzles";
/* When each puzzle taken off the pile was solved ({ id: time }), so another
   device that still has it takes it off too. */
const SOLVED = "missedPuzzlesSolved", SOLVED_KEEP = 300;
export const KEEP = 100;

const listFrom = (saved) => (Array.isArray(saved) ? saved.filter((p) => p && p.id && p.fen && Array.isArray(p.moves)) : []);
const timesFrom = (saved) => (saved && typeof saved === "object" ? Object.fromEntries(Object.entries(saved).filter(([, at]) => Number.isFinite(at))) : {});
export const loadMisses = () => listFrom(loadSetting(KEY, []));

/** The pile with `puzzle` added at the end (moved there if it's already in). */
export const withMiss = (list, { id, rating, fen, moves, before, lead, themes, at }) =>
  [...list.filter((p) => p.id !== id), { id, rating, fen, moves, before, lead, themes, at }].slice(-KEEP);
export const withoutMiss = (list, id) => list.filter((p) => p.id !== id);

export function addMiss(puzzle) {
  if (!puzzle?.id || !puzzle.fen) return;
  saveSetting(KEY, withMiss(loadMisses(), { ...puzzle, at: Date.now() }));
  noteProgress("misses");
}
export function clearMiss(id) {
  const list = loadMisses(), left = withoutMiss(list, id);
  if (left.length === list.length) return;
  saveMissData({ list: left, solved: { ...loadMissData().solved, [id]: Date.now() } });
  noteProgress("misses");
}

/** The pile and what was solved from it, as kept on the account. */
export const loadMissData = () => ({ list: loadMisses(), solved: timesFrom(loadSetting(SOLVED, null)) });
export function saveMissData({ list, solved }) {
  saveSetting(KEY, list);
  saveSetting(SOLVED, solved);
}

/** Two piles as one: whatever happened to a puzzle last, missed or solved,
 *  counts. Misses from before times were kept are the oldest. */
export function mergeMisses(a, b) {
  const solved = {}, missed = new Map();
  for (const side of [a, b]) {
    for (const [id, at] of Object.entries(timesFrom(side?.solved))) solved[id] = Math.max(solved[id] ?? 0, at);
    for (const p of listFrom(side?.list)) if (!missed.has(p.id) || (p.at ?? 0) > (missed.get(p.id).at ?? 0)) missed.set(p.id, p);
  }
  const list = [...missed.values()].filter((p) => !(p.id in solved) || (p.at ?? 0) > solved[p.id])
    .sort((x, y) => (x.at ?? 0) - (y.at ?? 0)).slice(-KEEP);
  const left = new Set(list.map((p) => p.id));
  const recent = Object.entries(solved).filter(([id]) => !left.has(id)).sort(([, x], [, y]) => y - x).slice(0, SOLVED_KEEP);
  return { list, solved: Object.fromEntries(recent) };
}

/** The next one to practise: the one after `afterId`, or the first. */
export function nextMiss(list, afterId = null) {
  if (!list.length) return null;
  const at = list.findIndex((p) => p.id === afterId);
  return list[(at + 1) % list.length];
}
