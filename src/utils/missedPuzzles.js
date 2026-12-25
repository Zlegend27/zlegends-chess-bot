/* "Practice your misses": every puzzle missed in Puzzle Rush, Puzzle Rush
   Tactica or Puzzle Rank, kept on this device until it's solved. Oldest
   first; the newest KEEP are kept. */
import { loadSetting, saveSetting } from "./storage";

const KEY = "missedPuzzles";
export const KEEP = 100;

export function loadMisses() {
  const saved = loadSetting(KEY, []);
  return Array.isArray(saved) ? saved.filter((p) => p && p.id && p.fen && Array.isArray(p.moves)) : [];
}

/** The pile with `puzzle` added at the end (moved there if it's already in). */
export const withMiss = (list, { id, rating, fen, moves, before, lead, themes }) =>
  [...list.filter((p) => p.id !== id), { id, rating, fen, moves, before, lead, themes }].slice(-KEEP);
export const withoutMiss = (list, id) => list.filter((p) => p.id !== id);

export function addMiss(puzzle) {
  if (puzzle?.id && puzzle.fen) saveSetting(KEY, withMiss(loadMisses(), puzzle));
}
export function clearMiss(id) {
  const list = loadMisses(), left = withoutMiss(list, id);
  if (left.length !== list.length) saveSetting(KEY, left);
}

/** The next one to practise: the one after `afterId`, or the first. */
export function nextMiss(list, afterId = null) {
  if (!list.length) return null;
  const at = list.findIndex((p) => p.id === afterId);
  return list[(at + 1) % list.length];
}
