/* Runs the chess report in the background: one player at a time, game by
   game, so it carries on while they look around the site. It waits while a
   board is in play (reportPause.js), so it never slows down a bot. Games
   read for an earlier report aren't read again. */
import { createEngine } from "../engine/chessEngine.js";
import { stockfishAnalyze } from "../engine/stockfishEngine.js";
import { bookPlyCount, fensOf, loadBook } from "./bookMoves.js";
import { LEAST_GAMES, readGame } from "./chessReport.js";
import { fetchLatestGames } from "./gameImport.js";
import { gameToRead, keepPart, keepReport, keptGame, makeSaved, pickGames, savedPart, savedReport } from "./reportGames.js";
import { untilResumed } from "./reportPause.js";
import { track } from "./track.js";

/* { key, state: "reading" | "failed" | "few", done, total } or null. A
   finished report is read from where it's kept. */
let job = null;
let run = 0;
const listeners = new Set();
const set = (next) => { job = next; listeners.forEach((f) => f()); };
export const reportJob = () => job;
export function onReportJob(f) { listeners.add(f); return () => { listeners.delete(f); }; }

/** Starts (or restarts) the report for `name` on `site`. `list` is what Game
 *  Review has already fetched; more is fetched if that's too few. `own`
 *  says whether it's the player's own. */
export async function startReport({ key, site, name, list, own }) {
  const mine = ++run;
  const live = () => run === mine;
  const before = savedReport(key);
  const known = new Map([...(before?.games ?? []), ...savedPart(key)].map((g) => [g.id, g]));
  set({ key, state: "reading", done: 0, total: 0 });
  const fail = (state) => { if (live()) set({ key, state, done: 0, total: 0 }); };

  let picked = pickGames(list, site);
  if (site !== "zlegend") {
    const more = await fetchLatestGames(site, name);
    if (!live()) return;
    if (more.games?.length) picked = pickGames(more.games, site);
  }
  if (picked.length < LEAST_GAMES) { fail("few"); return; }

  const book = await loadBook().catch(() => null);
  const search = async (fen, nodes, multiPv) => {
    await untilResumed();
    const look = () => stockfishAnalyze(fen, { nodes, multiPv });
    return look().catch(look); // a stopped engine is replaced once
  };
  const games = [];
  const started = Date.now();
  let fresh = 0;
  try {
    for (const [at, game] of picked.entries()) {
      if (!live()) return;
      set({ key, state: "reading", done: at, total: picked.length });
      const old = known.get(String(game.id));
      if (old) { games.push(old); continue; }
      const toRead = gameToRead(game);
      if (!toRead) continue;
      const theory = book ? bookPlyCount(fensOf(createEngine(), toRead.moves), book) : 0;
      const digest = await readGame(toRead, search, theory);
      games.push(keptGame(game, toRead.moves, digest));
      fresh++;
      if (fresh % 3 === 0) keepPart(key, games);
    }
  } catch {
    fail("failed");
    return;
  }
  if (!live()) return;
  if (games.length < LEAST_GAMES) { fail("few"); return; }
  keepReport(makeSaved({ key, site, name, games }), own);
  track("chess_report", { site, games: games.length, fresh, seconds: Math.round((Date.now() - started) / 1000) });
  set(null);
}
