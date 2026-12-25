/* Move labels against real Chess.com reviews: how often ours are the same,
   label by label, using the app's own gradeGame. Needs reviewed games in
   data/games.jsonl, each with a `labels` list (one per ply, null where the
   review showed none), and evals from analyze.mjs.

   Games split in two by id: rules are tuned on "open" games and judged on
   "locked" ones.

   Usage: node scripts/review-lab/compare.mjs [nodesPerMove] */
import { existsSync, readFileSync } from "node:fs";
import { createEngine } from "../../src/engine/chessEngine.js";
import { bookPlyCount, fensOf, readBook } from "../../src/utils/bookMoves.js";
import { gradeGame } from "../../src/utils/gradeGame.js";
import { isLocked } from "./split.mjs";

const NODES = Number(process.argv[2]) || 100000;
const DATA = new URL("./data/", import.meta.url);
const readJsonl = (name) => readFileSync(new URL(name, DATA), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const book = readBook(JSON.parse(readFileSync(new URL("../../src/utils/bookPositions.json", import.meta.url), "utf8")));
const LABELS = ["brilliant", "great", "best", "excellent", "good", "book", "forced", "inaccuracy", "miss", "mistake", "blunder", "unmarked"];

const evals = new Map(readJsonl(`evals-${NODES}.jsonl`).map((e) => [e.id, e.plies]));
/* Positions searched again at the app's recheck size, by game and ply. */
const recheckFile = `recheck-${NODES}.jsonl`;
const recheck = new Map(existsSync(new URL(recheckFile, DATA)) ? readJsonl(recheckFile).map((e) => [e.id, e.plies]) : []);

function gradeOf(game, plies) {
  const eng = createEngine();
  const bestSans = [];
  for (let i = 0; i < game.moves.length; i++) {
    const best = plies[i].best ? eng.moveFromUci(plies[i].best) : null;
    bestSans.push(best ? eng.sanOf(best) : undefined);
    eng.make(eng.legalMoves().find((m) => eng.sanOf(m) === game.moves[i]));
  }
  return gradeGame({
    list: game.moves,
    scores: plies.map((p) => p.s),
    secondScores: plies.map((p) => p.s2 ?? null),
    bestSans,
    lines: plies.map((p) => p.pv),
    scoreOk: plies.map(() => true),
    theoryPlies: bookPlyCount(fensOf(createEngine(), game.moves), book),
    elo: { white: game.whiteElo || null, black: game.blackElo || null },
  });
}

const percent = (n, of) => (of ? `${Math.round((n / of) * 100)}%` : "-");
function table(rows) {
  const out = {};
  for (const l of LABELS) {
    const theirs = rows.filter((r) => r.theirs === l).length;
    const ours = rows.filter((r) => r.ours === l).length;
    if (!theirs && !ours) continue;
    const both = rows.filter((r) => r.theirs === l && r.ours === l).length;
    out[l] = { chesscom: theirs, ours, same: both, found: percent(both, theirs), right: percent(both, ours) };
  }
  return out;
}

const rows = [];
for (const game of readJsonl(process.env.GAMES || "games.jsonl")) {
  const base = evals.get(game.id);
  if (!base || !game.labels) continue;
  const extra = recheck.get(game.id) || {};
  const { grades } = gradeOf(game, base.map((p, k) => extra[k] || p));
  /* Some reviews are only published with their marked moves. There a move with
     no mark counts as "unmarked", and so do our labels that carry no mark. */
  const partial = game.labels.includes(null);
  const unmarked = (l) => (partial && ["best", "excellent", "good", "book", "forced", null].includes(l) ? "unmarked" : l);
  game.labels.forEach((label, i) => {
    const theirs = unmarked(label);
    if (theirs) rows.push({ set: game.set, locked: isLocked(game.id), ply: i, theirs, ours: unmarked(grades[i]), id: game.id, san: game.moves[i] });
  });
}
for (const set of new Set(rows.map((r) => r.set))) {
  for (const locked of [false, true]) {
    const part = rows.filter((r) => r.set === set && r.locked === locked);
    if (!part.length) continue;
    const same = part.filter((r) => r.ours === r.theirs).length;
    console.log(`\n${set}, ${locked ? "locked" : "open"} games: ${same}/${part.length} labels the same (${((same / part.length) * 100).toFixed(1)}%)`);
    if (!process.env.SHORT) console.table(table(part));
  }
}
if (process.env.SHOW) {
  const [theirs, ours] = process.env.SHOW.split(">");
  for (const r of rows.filter((x) => x.theirs === theirs && x.ours === ours).slice(0, 15)) console.log(r.id, r.ply, r.san);
}
