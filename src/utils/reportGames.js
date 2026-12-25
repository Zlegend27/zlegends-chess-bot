/* Getting games ready for the chess report (utils/chessReport.js), keeping
   what was read, and opening one of its moments again in Game Review. Kept
   on this device: `own` for the player themselves, which also goes on their
   account when signed in (progressSync.js), and `other` for the last name
   they were just curious about, which never does. */
import { createEngine } from "../engine/chessEngine.js";
import { parsePgnMoves, replayForeignPgn, buildPgn } from "./pgn.js";
import { FINDINGS, buildReport, clocksOf, REPORT_GAMES } from "./chessReport.js";
import { noteProgress } from "./progressNote.js";
import { loadSetting, saveSetting } from "./storage.js";

const KEYS = { own: "chessReport", other: "chessReportOther", part: "chessReportPart" };
const VERSION = 1;
const SHORTEST = 10;

export const reportKey = (site, name) => `${site}:${(name || "").toLowerCase()}`;

const usable = (s) => s?.v === VERSION && Array.isArray(s.games) && Array.isArray(s.report?.findings);
export const reportFrom = (saved) => (usable(saved) ? saved : null);
/** The player's own report, or null. */
export const ownReport = () => reportFrom(loadSetting(KEYS.own, null));
/** Puts a synced report on the device. */
export const setOwnReport = (saved) => saveSetting(KEYS.own, saved);
export const keepOther = (saved) => saveSetting(KEYS.other, saved);
/** The report kept for this player, theirs or not, or null. */
export function savedReport(key) {
  const own = ownReport();
  if (own?.key === key) return own;
  const other = loadSetting(KEYS.other, null);
  return usable(other) && other.key === key ? other : null;
}
export function keepReport(saved, own) {
  saveSetting(KEYS.part, null);
  if (!own) { keepOther(saved); return; }
  /* When they picked this player as themselves, for telling which of two
     devices' reports is the one they meant. */
  const old = ownReport();
  setOwnReport({ ...saved, chosen: old?.key === saved.key ? old.chosen ?? old.at : Date.now() });
  noteProgress("report");
}
/* The games read so far, so closing the page halfway loses little. */
export const keepPart = (key, games) => saveSetting(KEYS.part, { v: VERSION, key, games });
export function savedPart(key) {
  const part = loadSetting(KEYS.part, null);
  return part?.v === VERSION && part.key === key && Array.isArray(part.games) ? part.games : [];
}
export const makeSaved = ({ key, site, name, games, now = Date.now() }) => ({
  v: VERSION, key, site, name, at: now, games, report: buildReport(games),
});

/** The games a report reads, newest first, from Game Review's list. */
export function pickGames(list, site) {
  return (list ?? [])
    .map((g) => ({ ...g, site, color: g.color ?? g.playerColor }))
    .filter((g) => (g.color === 1 || g.color === -1) && ["win", "loss", "draw"].includes(g.outcome) && g.pgn && (g.plies == null || g.plies >= SHORTEST))
    .slice(0, REPORT_GAMES);
}

/** A picked game as readGame wants it, or null if its moves can't be
 *  followed. */
export function gameToRead(game) {
  const { sans } = replayForeignPgn(createEngine(), parsePgnMoves(game.pgn));
  if (sans.length < SHORTEST) return null;
  return { id: String(game.id), moves: sans, side: game.color, outcome: game.outcome, how: game.how ?? null, clocks: clocksOf(game.pgn) };
}

/** What's kept of a read game: what was found, its moves and who it was
 *  against. */
export function keptGame(game, moves, digest) {
  const mine = game.color === 1 ? game.whiteElo : game.blackElo;
  const theirs = game.color === 1 ? game.blackElo : game.whiteElo;
  const rating = (elo) => (Number.isFinite(elo) ? elo : null);
  return {
    ...digest, moves: moves.join(" "), opponent: game.opponent, endedAt: game.endedAt ?? null, elo: rating(mine), opponentElo: rating(theirs),
  };
}

/* The move a whole-game finding is best shown by: the costliest one. */
const costliest = (slips) => [...slips].sort((a, b) => b.loss - a.loss)[0];
const MATCHES = {
  endgame: (g) => costliest(g.slips.filter((s) => s.end)),
  thrown: (g) => (g.won && g.outcome !== "win" ? costliest(g.slips) : null),
  opening: (g) => (g.behind ? costliest(g.slips.filter((s) => s.i < 24)) : null),
  clock: (g) => (g.outcome === "loss" && g.how === "time" ? { i: g.plies - 1 } : null),
};

/** Up to `count` moments that show a finding, newest games first, one per
 *  game: { game, i, played, best }. */
export function momentsFor(id, games, count = 3) {
  const out = [];
  for (const game of games) {
    const slip = id in MATCHES ? MATCHES[id](game) : costliest(game.slips.filter((s) => s.k === id));
    if (!slip) continue;
    out.push({ game, i: slip.i, played: game.moves.split(" ")[slip.i], best: slip.best ?? null });
    if (out.length === count) break;
  }
  return out;
}

/** A kept game as one from Game Review's lists, so it opens the same way. */
export function gameToReview(kept, site, name) {
  const result = kept.outcome === "draw" ? "1/2-1/2" : (kept.outcome === "win") === (kept.side === 1) ? "1-0" : "0-1";
  const clean = (s) => String(s || "").replace(/["\\\]]/g, "");
  const white = clean(kept.side === 1 ? name : kept.opponent), black = clean(kept.side === 1 ? kept.opponent : name);
  /* Game Review grades by rating, so the ratings come along. Reports read
     before the opponent's was kept take the player's own, which is close. */
  const elos = kept.elo ? [kept.elo, kept.opponentElo ?? kept.elo] : [];
  const [whiteElo, blackElo] = kept.side === 1 ? elos : [...elos].reverse();
  const ratings = elos.length ? `[WhiteElo "${whiteElo}"]\n[BlackElo "${blackElo}"]\n` : "";
  const pgn = `[White "${white}"]\n[Black "${black}"]\n${ratings}[Result "${result}"]\n\n${buildPgn(kept.moves.split(" "), result)}`;
  return { id: kept.id, site, pgn, color: kept.side, opponent: kept.opponent, outcome: kept.outcome, endedAt: kept.endedAt, siteAccuracy: null };
}

/** The findings that puzzles can train, worst first. */
export const trainable = (saved) => (saved?.report.findings ?? []).filter((f) => FINDINGS[f.id]?.train);
