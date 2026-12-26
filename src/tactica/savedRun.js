/* The Chess Run in progress, kept on the device so a reload, a phone that
   closes the page or a tap on another part of the site doesn't lose it.

   It is written at every step that matters (a floor opened, a move made,
   health lost, a reward offered), so coming back is never a way to undo one:
   the same puzzle, the same position, the same health and what was left on
   the clock. Leaving in the middle of a puzzle counts as a pause, like the
   pause button and switching apps, since it stops the clock. */
import { loadSetting, saveSetting } from "../utils/storage.js";
import { LAST_FLOOR } from "./worlds.js";
import { START_HEALTH } from "./binRun.js";

const KEY = "tacticaRunSaved", VERSION = 1;
/* Where a run can be picked up:
     floor    a floor about to open (its card, omen or film first)
     phase    a floor's next puzzle, not chosen yet
     puzzle   in the middle of a puzzle
     cleared  a floor just won, before what follows it
     next     after a bonus escape (left in the middle: no bonus)
     choice   the rewards on offer
     ending   the last floor won */
const PLACES = ["floor", "phase", "puzzle", "cleared", "next", "choice", "ending"];

const count = (n) => (Number.isFinite(n) && n >= 0 ? n : 0);

/** A saved run, checked, or null if there is none that can be carried on. */
export function readRun(s) {
  if (!s || typeof s !== "object" || s.v !== VERSION || !PLACES.includes(s.at)) return null;
  if (!Number.isInteger(s.floor) || s.floor < 1 || s.floor > LAST_FLOOR) return null;
  if (!(s.health > 0 && s.health <= START_HEALTH)) return null;
  if (!s.run || typeof s.run !== "object" || !Number.isInteger(s.run.from)) return null;
  if (s.at === "puzzle" && !(typeof s.puzzle?.fen === "string" && Array.isArray(s.puzzle.moves) && s.puzzle.moves.length)) return null;
  if (s.at === "choice" && !(Array.isArray(s.choices?.rewards) && Array.isArray(s.choices?.challenges))) return null;
  return {
    ...s,
    phase: count(s.phase), score: count(s.score), streak: count(s.streak), rest: count(s.rest), left: count(s.left), elapsed: count(s.elapsed),
    played: Array.isArray(s.played) ? s.played : [],
    used: Array.isArray(s.used) ? s.used : [],
    effect: s.effect ?? null,
    hard: s.hard === true,
    run: { ...s.run, ideas: Array.isArray(s.run.ideas) ? s.run.ideas : [], floorIdeas: Array.isArray(s.run.floorIdeas) ? s.run.floorIdeas : [] },
  };
}

/** The run's own numbers as they carry on now: time spent away isn't time
 *  played, and leaving a puzzle whose clock was still going was a pause. */
export function carriedOn(s, now = Date.now()) {
  const pauses = count(s.run.pauses) + (s.at === "puzzle" && !s.paused ? 1 : 0);
  return { ...s.run, pauses, startedAt: now - s.elapsed, leftTracked: false };
}

export const loadRun = () => readRun(loadSetting(KEY, null));
export const saveRun = (s) => saveSetting(KEY, { v: VERSION, ...s });
export const forgetRun = () => saveSetting(KEY, null);
