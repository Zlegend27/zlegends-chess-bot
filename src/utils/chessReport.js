/* The chess report: reads a player's latest games and says what keeps
   costing them. The rules are here; utils/reportJob.js runs them with Stockfish.

   Reading thirty games as closely as Game Review reads one would take a
   phone ten minutes or more. So every move gets a quick look, and only the
   ones that seem to go wrong get a proper one before they count.

   Checked on 624 public Lichess games from 16 players (2026-12-25): reading
   eight times deeper agreed with 128 of 139 mistakes. Comparing a player with
   their opponents in the same games was tried and dropped: whoever did
   something more often in half of the games did it more often in the other
   half only 45% of the time, no better than a coin. So the report says what
   happened and what it cost, never how the player compares with others. */
import { createEngine, EMPTY, MATE, M120TO64, mFrom, mTo } from "../engine/chessEngine.js";
import { exchangeGain } from "./gradeGame.js";
import { explainLine } from "./explainLine.js";
import { MATE_EVAL, pointsLost } from "./reviewScoring.js";

/** Positions Stockfish looks at per move: the quick look, then the proper one. */
export const QUICK_NODES = 12000;
export const CLOSE_NODES = 60000;
/** Games in a report, and the fewest worth drawing conclusions from. */
export const REPORT_GAMES = 30;
export const LEAST_GAMES = 10;
/** Chances (0 to 100) a move has to give away to count: a mistake or worse. */
const SLIP = 10;
/* A quick look can miss by a few points, so it passes on anything close. */
const SUSPECT = 7;
/* Ahead by this much, in centipawns, is a game to win; behind by this much
   after twelve moves each is a bad opening. */
const WINNING = 400, BEHIND = -150, OPENING_PLIES = 24;

const VALUE = [0, 1, 3, 3, 5, 9, 100];
const isMate = (s) => Math.abs(s) > MATE - 2000;
const mateIn = (s) => Math.ceil((MATE - Math.abs(s)) / 2);
const cp = (s) => (isMate(s) ? Math.sign(s) * MATE_EVAL : s);

/* ------------------------------------------------ one mistake */

const RAYS = { 3: [[1, 1], [1, -1], [-1, 1], [-1, -1]], 4: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
RAYS[5] = [...RAYS[3], ...RAYS[4]];
const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];

/* The enemy pieces the piece on `sq` attacks, in each direction: the first
   one in the way and the one behind it. */
function aims(eng, sq) {
  const piece = eng.pieceAt(sq), side = Math.sign(piece), kind = Math.abs(piece);
  const out = [];
  const steps = kind === 1 ? [[1, side], [-1, side]] : kind === 2 ? KNIGHT : kind === 6 ? RAYS[5] : RAYS[kind] ?? [];
  const far = kind >= 3 && kind <= 5;
  for (const [dx, dy] of steps) {
    const hit = [];
    for (let x = (sq & 7) + dx, y = (sq >> 3) + dy; x >= 0 && x < 8 && y >= 0 && y < 8; x += dx, y += dy) {
      const at = eng.pieceAt(y * 8 + x);
      if (at !== EMPTY) { if (Math.sign(at) === side) break; hit.push(Math.abs(at)); }
      if (!far || hit.length === 2) break;
    }
    if (hit.length) out.push(hit);
  }
  return out;
}

/** The enemy pieces worth attacking that the piece on `sq` (0 to 63) hits
 *  directly, biggest first: two or more is a fork. */
export function attackedBy(eng, sq) {
  const own = VALUE[Math.abs(eng.pieceAt(sq))];
  return aims(eng, sq).map(([first]) => first)
    .filter((first) => first !== 1 && VALUE[first] > own || first === 6 || (VALUE[first] >= 3 && own <= 3))
    .sort((a, b) => b - a);
}

/** The kind of tactic a move is, as a puzzle theme's code (puzzleThemes.js):
 *  a fork, a skewer or a pin; "" for something else. */
export function tacticOf(fen, uci) {
  const eng = createEngine();
  eng.loadFen(fen);
  const move = eng.moveFromUci(uci);
  if (!move) return "";
  eng.make(move);
  const sq = M120TO64[mTo(move)], own = VALUE[Math.abs(eng.pieceAt(sq))];
  const lines = aims(eng, sq);
  if (attackedBy(eng, sq).length >= 2) return "f";
  for (const [first, behind] of lines) {
    if (!behind) continue;
    if (VALUE[first] > VALUE[behind] && VALUE[behind] >= 3 && VALUE[first] > own) return "h";
    if (VALUE[behind] > VALUE[first] && VALUE[first] >= 3 && VALUE[behind] >= 5) return "g";
  }
  return "";
}

/* What a line wins for the side that starts it, in pawns. */
const lineGain = (fen, pv) => explainLine(fen, pv, 5).delta * (fen.split(" ")[1] === "w" ? 1 : -1);

/* A free piece taken by the first move of a line: its value, if it's a
   knight or better. */
function takesFree(fen, uci) {
  const eng = createEngine();
  eng.loadFen(fen);
  const move = uci && eng.moveFromUci(uci);
  if (!move) return false;
  const prize = Math.abs(eng.pieceAt(M120TO64[mTo(move)]));
  return prize >= 2 && prize < 6 && exchangeGain(eng, mTo(move)) >= 2 && Math.abs(eng.pieceAt(M120TO64[mFrom(move)])) > 0;
}

/** Why a move was a mistake: [kind, theme code]. `before` and `after` are
 *  the two positions looked at closely: { fen, score, pv }, each from the
 *  side to move. */
export function whySlip(before, after) {
  if (isMate(after.score) && after.score > 0 && mateIn(after.score) <= 5) return ["mated", ""];
  if (isMate(before.score) && before.score > 0 && mateIn(before.score) <= 4) return ["mate", ""];
  if (takesFree(after.fen, after.pv[0])) return ["hung", ""];
  if (after.pv.length && lineGain(after.fen, after.pv) >= 2) return ["walked", tacticOf(after.fen, after.pv[0])];
  if (takesFree(before.fen, before.pv[0])) return ["free", ""];
  if (before.pv.length && lineGain(before.fen, before.pv) >= 2) return ["missed", tacticOf(before.fen, before.pv[0])];
  return ["other", ""];
}

/* ------------------------------------------------ one game */

/** Seconds left after each move, from a PGN's clock notes, and the low mark
 *  under which a player is short of time. Null if the game has no clocks. */
export function clocksOf(pgn) {
  const left = [...(pgn || "").matchAll(/\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/g)].map((m) => +m[1] * 3600 + +m[2] * 60 + +m[3]);
  if (left.length < 10) return null;
  const start = Math.max(left[0], left[1]);
  return { left, low: Math.min(60, Math.max(15, start * 0.12)) };
}

/* Six pieces or fewer besides kings and pawns. */
function isEndgame(eng) {
  let n = 0;
  for (let i = 0; i < 64; i++) { const p = Math.abs(eng.pieceAt(i)); if (p > 1 && p < 6) n++; }
  return n <= 6;
}

/** Reads one game. `game`: { id, moves (SAN), side, outcome, how, clocks }.
 *  `search(fen, nodes, lines)` resolves to Stockfish's { uci, lines:
 *  [{ score, pv }] }; `theory` is how many opening moves are book. Resolves
 *  to what the report needs: the player's mistakes ([{ i, k, t, loss, end,
 *  low, best, only }]), how many moves they made in and before the endgame,
 *  whether they had a won game and whether they came out of the opening
 *  behind. */
export async function readGame(game, search, theory = 0) {
  const { moves, side, clocks } = game;
  const eng = createEngine();
  const fens = [eng.fen()], endgame = [];
  for (const san of moves) {
    const m = eng.legalMoves().find((x) => eng.sanOf(x) === san);
    if (!m) break;
    endgame.push(isEndgame(eng));
    eng.make(m);
    fens.push(eng.fen());
  }
  const plies = fens.length - 1;
  const mated = eng.legalMoves().length === 0 && eng.inCheckNow();
  const from = Math.min(theory, Math.max(0, plies - 2));

  const look = async (k, nodes, lines = 1) => {
    if (k === plies && !eng.legalMoves().length) return { fen: fens[k], score: mated ? -MATE : 0, pv: [], second: null };
    const r = await search(fens[k], nodes, lines);
    return { fen: fens[k], score: r.lines[0]?.score ?? 0, pv: r.lines[0]?.pv ?? [], second: r.lines[1]?.score ?? null };
  };
  const quick = [];
  for (let k = from; k <= plies; k++) quick[k] = await look(k, QUICK_NODES);

  const slips = [], made = { end: 0, rest: 0 };
  const close = new Map();
  const closely = async (k) => { if (!close.has(k)) close.set(k, await look(k, CLOSE_NODES, 2)); return close.get(k); };
  for (let i = from; i < plies; i++) {
    if ((i % 2 === 0 ? 1 : -1) !== side) continue;
    made[endgame[i] ? "end" : "rest"]++;
    if (pointsLost(cp(quick[i].score), -cp(quick[i + 1].score)) < SUSPECT) continue;
    const before = await closely(i), after = await closely(i + 1);
    const loss = pointsLost(cp(before.score), -cp(after.score));
    if (loss < SLIP) continue;
    const probe = createEngine();
    probe.loadFen(before.fen);
    const best = before.pv[0] && probe.moveFromUci(before.pv[0]);
    const bestSan = best ? probe.sanOf(best) : null;
    if (!bestSan || bestSan === moves[i]) continue;
    const [k, t] = whySlip(before, after);
    slips.push({
      i, k, t, loss: Math.round(loss), end: endgame[i], low: !!clocks && clocks.left[i] <= clocks.low, best: bestSan,
      /* One clear answer, and a position still worth playing: a puzzle. */
      only: before.second != null && pointsLost(cp(before.score), cp(before.second)) >= SLIP && cp(before.score) > -200,
    });
  }
  /* The player's view, move by move. Ahead has to last: one position each way. */
  const view = (k) => side * (k % 2 === 0 ? 1 : -1) * cp((close.get(k) ?? quick[k])?.score ?? 0);
  let won = false;
  for (let k = from; k < plies && !won; k++) won = view(k) >= WINNING && view(k + 1) >= WINNING;
  const behind = plies >= OPENING_PLIES && from < OPENING_PLIES && view(OPENING_PLIES) <= BEHIND;
  return { id: game.id, side, plies, outcome: game.outcome, how: game.how ?? null, slips, made, won, behind };
}

/* ------------------------------------------------ the report */

/* What can be found: `did` follows "You" (or "They"), `fix` follows
   "puzzles for", and `train` is the puzzle themes that work on it. The
   mistakes are told apart by whySlip; the rest look at the game as a whole. */
export const FINDINGS = {
  hung: { did: "left pieces where they could be taken", fix: "keeping your pieces safe", train: "lkt" },
  walked: { did: "walked into tactics", fix: "seeing tactics coming", train: "tfgh" },
  mated: { did: "got caught by checkmate", fix: "stopping checkmates", train: "tcad" },
  mate: { did: "missed checkmates", fix: "finding checkmates", train: "adce" },
  free: { did: "missed free pieces", fix: "spotting free pieces", train: "lo" },
  missed: { did: "missed chances to win a piece", fix: "winning pieces", train: "fghj" },
  endgame: { did: "slipped in endgames", fix: "your endgames", train: "wrs" },
  thrown: { did: "let winning games get away", fix: "finishing won games", train: "wlr" },
  clock: { did: "lost on time", fix: "seeing moves faster", train: "al" },
  opening: { did: "came out of the opening behind", fix: "your first moves", train: "lf" },
};
const FORKS = { walked: "walked into forks", missed: "missed forks" };

const LEAST = 5, LEAST_IN_GAMES = 4;
/* What a whole game slipping away is worth beside single mistakes, in the
   same points out of 100. */
const COST = { thrown: 60, clock: 45, opening: 30 };

/** The report from the games read: { games, findings }. Findings come
 *  costliest first: { id, did, n, games, of }, where `of` is what a finding
 *  about whole games is out of (won positions, losses, games). Only what
 *  happened often enough to mean something is said at all. */
export function buildReport(games) {
  const found = Object.fromEntries(Object.keys(FINDINGS).map((id) => [id, { n: 0, games: 0, cost: 0, of: null }]));
  const forks = { walked: 0, missed: 0 };
  let end = 0, rest = 0, won = 0, lost = 0;
  for (const g of games) {
    const seen = new Set();
    const add = (id, cost) => {
      found[id].n++;
      found[id].cost += cost;
      if (!seen.has(id)) { seen.add(id); found[id].games++; }
    };
    end += g.made.end;
    rest += g.made.rest;
    for (const slip of g.slips) {
      if (slip.k in found) add(slip.k, slip.loss);
      if (slip.t === "f" && slip.k in forks) forks[slip.k]++;
      if (slip.end) add("endgame", slip.loss);
    }
    if (g.won) { won++; if (g.outcome !== "win") add("thrown", COST.thrown); }
    if (g.outcome === "loss") { lost++; if (g.how === "time") add("clock", COST.clock); }
    if (g.behind) add("opening", COST.opening);
  }
  found.thrown.of = won;
  found.clock.of = lost;
  found.opening.of = games.length;
  const slips = games.reduce((n, g) => n + g.slips.length, 0);
  /* Endgames only when mistakes come thicker there than in the rest of
     their games; a slow opening only when it's a habit. */
  const special = {
    endgame: (f) => f.n * rest > (slips - f.n) * end,
    clock: (f) => f.n * 4 >= f.of,
    opening: (f) => f.n * 4 >= f.of,
  };
  const findings = Object.entries(found)
    .filter(([id, f]) => f.n >= LEAST && f.games >= LEAST_IN_GAMES && (special[id]?.(f) ?? true))
    .sort(([, a], [, b]) => b.cost - a.cost)
    .slice(0, 3)
    .map(([id, f]) => ({ id, did: id in FORKS && forks[id] * 2 > f.n ? FORKS[id] : FINDINGS[id].did, n: f.n, games: f.games, of: f.of }));
  return { games: games.length, findings };
}
