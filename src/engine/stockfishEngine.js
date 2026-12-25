import { MATE } from "./chessEngine";

/* Wraps the vendored Stockfish 18 "lite, single-threaded" WASM build
   (public/stockfish/stockfish-18-lite-single.{js,wasm} -- the `stockfish`
   npm package by nmrugg, GPLv3, see public/stockfish/Copying.txt) to give
   the below-Casual difficulty tiers a real, chess.com-comparable Elo
   instead of a guessed search-time budget. UCI_LimitStrength + UCI_Elo
   are Stockfish's own official strength-limiting options, tuned and
   tested by the Stockfish team against real rating pools -- not a
   homemade guess like the rest of this engine's difficulty ladder.
   Single-threaded + "lite" net was chosen deliberately: it needs no
   COOP/COEP cross-origin-isolation headers (which this static Vercel
   site doesn't set) and is a fraction of the size of the full engine,
   at strength far beyond anything these below-2000 tiers need anyway. */

/* Stockfish's UCI_Elo option won't go below 1320, so the "1000" tier
   layers an extra blunder chance on top of Stockfish's own 1320 floor
   to push effective strength down further -- same blunderChance idea
   already used elsewhere in this app's difficulty ladder. */
export const STOCKFISH_MIN_ELO = 1320;

/* A phone can stop an engine without a word: it ran out of memory, or the
   app sat in the background. These say how long to wait before giving up
   and starting a new one, so a game or a review never waits for good. */
const BOOT_LIMIT_MS = 60000;
/* Once it has started here before, it's on the device already. */
const REBOOT_LIMIT_MS = 10000;
/* With nothing heard from a running search for this long, it has stopped. */
const QUIET_LIMIT_MS = 6000;
/* How long a bot's move waits for an engine that is still downloading. */
const MOVE_BOOT_WAIT_MS = 15000;

let workerPromise = null;
/* Set while a search is running: ends it if its engine dies. */
let failSearch = null;

/* Calls `onQuiet` once `ms` pass without a call to touch(). Time spent in
   the background doesn't count, since the engine is paused then too. */
function watchdog(ms, onQuiet) {
  let timer;
  const touch = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (typeof document !== "undefined" && document.hidden) touch();
      else onQuiet();
    }, ms);
  };
  const onVisible = () => { if (timer) touch(); };
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible);
  touch();
  return {
    touch,
    stop: () => {
      clearTimeout(timer);
      timer = null;
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisible);
    },
  };
}

function createWorker() {
  return new Promise((resolve, reject) => {
    let worker;
    try {
      worker = new Worker("/stockfish/stockfish-18-lite-single.js");
    } catch (e) {
      reject(e);
      return;
    }
    let dog = null;
    /* Before it's ready this fails the start; afterwards it ends the search
       that was running. Either way the next search starts a new engine. */
    const die = (why) => {
      dog?.stop();
      worker.terminate();
      const error = new Error(why);
      if (worker === current) { current = null; workerPromise = null; warm = false; failSearch?.(error); }
      reject(error);
    };
    dog = watchdog(startedBefore ? REBOOT_LIMIT_MS : BOOT_LIMIT_MS, () => die("Stockfish took too long to start"));
    const onMessage = (e) => {
      if (e.data === "readyok") {
        dog.stop();
        worker.removeEventListener("message", onMessage);
        current = worker;
        startedBefore = true;
        kill = die;
        resolve(worker);
      }
    };
    worker.addEventListener("message", onMessage);
    worker.onerror = (e) => { e.preventDefault?.(); die(e.message || "Stockfish stopped"); };
    worker.postMessage("uci");
    worker.postMessage("isready");
  });
}
/* The engine in use, and how to end it. */
let current = null;
let kill = null;
let startedBefore = false;

/* Clears the memo on failure so the next call retries. Without this a
   single transient failure (a dropped WASM fetch, a worker that errors
   during boot) permanently poisons the engine: workerPromise would stay
   set to a rejected promise and every later search would reject against
   that same cached failure, leaving Stockfish dead until a page reload.
   warmUpStockfish() swallows its own error, so that failure could happen
   silently at startup and only surface as "the bot never moves". */
/* Flips true once the WASM worker has finished booting. Exposed so the UI
   can say "warming up" instead of "calculating" during the first move,
   which otherwise looks identical to a slow search. */
let warm = false;

function getWorker() {
  if (!workerPromise) {
    workerPromise = createWorker().then((worker) => { warm = true; return worker; });
    workerPromise.catch(() => { workerPromise = null; });
  }
  return workerPromise;
}

export function isStockfishWarm() {
  return warm;
}

/** Kicks off worker creation + WASM load ahead of the first search, so
 *  the first bot move doesn't absorb the whole engine boot (noticeable
 *  in blind mode, where the player is waiting on a spoken reply with no
 *  board activity to watch). Safe to call repeatedly. Resolves true once
 *  the engine is ready, false if it failed to boot. */
export function warmUpStockfish() {
  return getWorker().then(() => true, () => false);
}

function parseInfoLine(line) {
  const parts = line.split(" ");
  const get = (key) => {
    const i = parts.indexOf(key);
    return i === -1 ? null : parts[i + 1];
  };
  const pvIdx = parts.indexOf("pv");
  const cpRaw = get("cp");
  const mateRaw = get("mate");
  let score;
  if (mateRaw != null) {
    const n = Number(mateRaw);
    score = Math.sign(n) * (MATE - Math.abs(n) * 2);
  } else {
    score = cpRaw != null ? Number(cpRaw) : 0;
  }
  return {
    depth: Number(get("depth")) || 0,
    nodes: Number(get("nodes")) || 0,
    time: Number(get("time")) || 0,
    multipv: Number(get("multipv")) || 1,
    score,
    pv: pvIdx !== -1 ? parts.slice(pvIdx + 1) : [],
  };
}

/* Requests are serialized through this queue since there's one shared
   engine instance -- Stockfish can only search one position at a time. */
let queue = Promise.resolve();

/** One search: sends `commands`, passes each scored line to `onInfo`, and
 *  resolves to the best move ("(none)" is null). Rejects if the engine dies
 *  or goes quiet, and the next search then starts a new one. */
function search(commands, onInfo) {
  const run = async () => {
    const worker = await getWorker();
    return new Promise((resolve, reject) => {
      const dog = watchdog(QUIET_LIMIT_MS, () => kill("Stockfish stopped answering"));
      const end = () => {
        dog.stop();
        worker.removeEventListener("message", onMessage);
        failSearch = null;
      };
      const onMessage = (e) => {
        const line = e.data;
        if (typeof line !== "string") return;
        dog.touch();
        if (line.startsWith("info") && line.includes(" pv ")) {
          onInfo(parseInfoLine(line));
        } else if (line.startsWith("bestmove")) {
          end();
          const uci = line.split(" ")[1];
          resolve(uci === "(none)" ? null : uci);
        }
      };
      failSearch = (error) => { end(); reject(error); };
      worker.addEventListener("message", onMessage);
      commands.forEach((c) => worker.postMessage(c));
    });
  };
  const result = queue.then(run);
  queue = result.then(() => {}, () => {});
  return result;
}

/** Waits for the engine, but not for good: rejects if it isn't ready in time
 *  (a slow first download), so a bot can answer another way. The download
 *  goes on for the next move. */
export async function stockfishInTime() {
  if (warm) return;
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Stockfish is still loading")), MOVE_BOOT_WAIT_MS); });
  await Promise.race([getWorker(), late]).finally(() => clearTimeout(timer));
}

/** A bot's move at `elo`. Rejects if the engine can't answer in time. */
export async function stockfishBestMove(fen, elo, moveTimeMs = 1000) {
  await stockfishInTime();
  let info = null;
  /* MultiPV back to 1 explicitly -- stockfishAnalyze() (below) can
     leave it at 2, and Stockfish remembers option values across
     searches on the same worker since it's a shared, queued engine
     instance. Left at 2 here, multiple "info" lines would race for
     `info` and could report the 2nd-best line's score instead of
     the actual best move's. */
  const uci = await search([
    "setoption name MultiPV value 1",
    "setoption name UCI_LimitStrength value true",
    `setoption name UCI_Elo value ${Math.max(STOCKFISH_MIN_ELO, elo)}`,
    `position fen ${fen}`,
    `go movetime ${moveTimeMs}`,
  ], (i) => { info = i; });
  return { uci, info };
}

/** Full-strength (no Elo limiting), optionally multi-line search --
 *  used for post-game move grading (see gradeMoves() in App.jsx), where
 *  the goal is the truest read of the position, not a calibrated-weak
 *  opponent move. MultiPV > 1 surfaces the runner-up line's score too,
 *  which is what lets grading tell "the only good move" (tag: great)
 *  apart from "a good move, but so was the alternative" (tag: best).
 *  Resolves `{ uci, lines }`, `lines` sorted by multipv rank ascending
 *  (lines[0] is the engine's top choice). */
export async function stockfishAnalyze(fen, { moveTimeMs = 500, nodes = null, multiPv = 1, searchMoves = null } = {}) {
  const byRank = new Map();
  const only = searchMoves ? ` searchmoves ${searchMoves.join(" ")}` : "";
  const uci = await search([
    "setoption name UCI_LimitStrength value false",
    `setoption name MultiPV value ${multiPv}`,
    `position fen ${fen}`,
    (nodes ? `go nodes ${nodes}` : `go movetime ${moveTimeMs}`) + only,
  ], (i) => { byRank.set(i.multipv, i); });
  return { uci, lines: [...byRank.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v) };
}
