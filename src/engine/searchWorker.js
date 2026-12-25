/* The homemade engine, searching off the main thread (engineWorker.js). It
   always answers. If its worker can't load (the site was updated while this
   tab was open, or the connection dropped) or goes quiet, a short search on
   the page itself answers instead: a weaker move beats a bot that never
   moves. */
import { createEngine } from "./chessEngine";
import { replayIntoEngine } from "../utils/share";

/* Past its own thinking time, how long a search may take. The first one also
   waits for the worker to download. */
const GRACE_MS = 5000;
const FIRST_GRACE_MS = 15000;
const LOCAL_SEARCH_MS = 400;
/* A search with more than this left is stopped for a newer one instead of
   finishing first. */
const WORTH_STOPPING_MS = 1500;

let worker = null;
let answered = false; // this worker has replied at least once
let running = null; // { job, resolve, timer, startedAt }
let next = null; // { job, resolve }, the newest search waiting its turn

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL("./engineWorker.js", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }) => {
    if (data.id !== running?.job.id) return;
    answered = true;
    finish(data.result);
  };
  worker.onerror = (e) => { e.preventDefault?.(); giveUp(); };
  return worker;
}

function stopWorker() {
  worker?.terminate();
  worker = null;
  answered = false;
}

/** Starts loading the engine, so the first search doesn't wait for it. */
export function warmEngine() {
  try { getWorker(); } catch { /* the search itself falls back */ }
}

/** Frees the engine's memory, unless it's mid-search. The next search starts
 *  it again. */
export function restEngine() {
  if (!running) stopWorker();
}

function searchHere({ moveList, timeMs, blunderChance, personality, startFen }) {
  try {
    const eng = createEngine();
    if (startFen) eng.loadFen(startFen);
    replayIntoEngine(eng, moveList);
    if (personality) eng.setPersonality(personality);
    const result = eng.search(Math.min(timeMs, LOCAL_SEARCH_MS), blunderChance || 0);
    return result?.move ? { ...result, san: eng.sanOf(result.move), pv: eng.pvLine(8) } : null;
  } catch { return null; }
}

function finish(result) {
  const done = running;
  if (!done) return;
  clearTimeout(done.timer);
  running = null;
  done.resolve(result);
  if (next) { const n = next; next = null; begin(n); }
}

function giveUp() {
  stopWorker();
  if (running) finish(searchHere(running.job));
}

function begin({ job, resolve }) {
  running = { job, resolve, startedAt: Date.now(), timer: 0 };
  const limit = job.timeMs + (answered ? GRACE_MS : FIRST_GRACE_MS);
  const check = () => {
    /* Paused in the background: the time starts again on the way back. */
    if (typeof document !== "undefined" && document.hidden) running.timer = setTimeout(check, limit);
    else giveUp();
  };
  running.timer = setTimeout(check, limit);
  try { getWorker().postMessage(job); } catch { giveUp(); }
}

let lastId = 0;
/** Resolves to { move, san, score, depth, nodes, time, pv, book }, or null
 *  if there's no move or a newer search replaced this one. */
export function engineSearch(options) {
  const job = { ...options, id: ++lastId };
  return new Promise((resolve) => {
    if (!running) { begin({ job, resolve }); return; }
    /* Only the newest question matters: the board has moved on from the
       others. A New Game used to wait out the old game's 12-second think. */
    next?.resolve(null);
    next = { job, resolve };
    if (running.job.timeMs - (Date.now() - running.startedAt) > WORTH_STOPPING_MS) { stopWorker(); finish(null); }
  });
}
