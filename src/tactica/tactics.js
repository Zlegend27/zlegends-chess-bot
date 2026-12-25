/* What a move was about, in plain words: the names of the tactics in a
   solved puzzle ("Fork", "Pin"), and one line on why a wrong move was
   wrong. Everything is read off the board as it was played, and a tactic is
   only named when the moves that followed cashed it in, so the game never
   claims something that didn't happen. */
import { createEngine, mFrom, mTo, M120TO64, EMPTY } from "../engine/chessEngine.js";

const NAME = ["", "pawn", "knight", "bishop", "rook", "queen", "king"];
const VALUE = [0, 1, 3, 3, 5, 9, 100];
const KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]], SLANTED = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const HOPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const LINES = { [BISHOP]: SLANTED, [ROOK]: STRAIGHT, [QUEEN]: [...STRAIGHT, ...SLANTED] };

const boardOf = (eng) => Array.from({ length: 64 }, (_, sq) => eng.pieceAt(sq));
const val = (p) => VALUE[Math.abs(p)];
const kingOf = (board, side) => board.indexOf(KING * side);

/** Every square the piece on `from` attacks (its own side's included: those
 *  are the ones it guards). */
export function attacksFrom(board, from) {
  const p = board[from], kind = Math.abs(p), out = [];
  const f0 = from % 8, r0 = (from / 8) | 0;
  const add = (df, dr) => {
    const f = f0 + df, r = r0 + dr;
    if (f < 0 || f > 7 || r < 0 || r > 7) return false;
    out.push(r * 8 + f);
    return board[r * 8 + f] === EMPTY;
  };
  if (kind === 1) { const up = Math.sign(p); add(-1, up); add(1, up); }
  else if (kind === KNIGHT) for (const [df, dr] of HOPS) add(df, dr);
  else if (kind === KING) for (const [df, dr] of LINES[QUEEN]) add(df, dr);
  else for (const [df, dr] of LINES[kind] ?? []) for (let n = 1; add(df * n, dr * n); n++);
  return out;
}
const attackersOf = (board, sq, side) => {
  const out = [];
  for (let from = 0; from < 64; from++) if (Math.sign(board[from]) === side && from !== sq && attacksFrom(board, from).includes(sq)) out.push(from);
  return out;
};
/** Is `mid` strictly between `a` and `b` on one line? */
function between(a, mid, b) {
  const step = (x, y) => [Math.sign((y % 8) - (x % 8)), Math.sign(((y / 8) | 0) - ((x / 8) | 0))];
  const aligned = (x, y) => { const df = Math.abs((y % 8) - (x % 8)), dr = Math.abs(((y / 8) | 0) - ((x / 8) | 0)); return df === 0 || dr === 0 || df === dr; };
  if (a === mid || mid === b || !aligned(a, mid) || !aligned(mid, b)) return false;
  return String(step(a, mid)) === String(step(mid, b));
}
/** The enemy pieces worth going for that the piece on `sq` attacks: the
 *  king, anything worth more than it, or anything unguarded (not pawns). */
const bigTargets = (board, sq) => attacksFrom(board, sq).filter((t) => {
  const mine = Math.sign(board[sq]);
  if (Math.sign(board[t]) !== -mine || val(board[t]) < 3) return false;
  return val(board[t]) > val(board[sq]) || !attackersOf(board, t, -mine).length;
});

/** The tactics the Run can name, most telling first. */
export const IDEAS = {
  smothered: { name: "Smothered mate", text: "A knight mated a king boxed in by his own pieces." },
  backrank: { name: "Back-rank mate", text: "The king was trapped behind his own pieces." },
  fork: { name: "Fork", text: "One piece attacked two at once." },
  skewer: { name: "Skewer", text: "The big piece moved away, and the one behind it fell." },
  discovered: { name: "Discovered attack", text: "Moving one piece opened up another's attack." },
  pin: { name: "Pin", text: "The guard couldn't move without exposing its king." },
  sacrifice: { name: "Sacrifice", text: "You gave something up to win more." },
  promotion: { name: "Promotion", text: "Your pawn made it all the way." },
  mate: { name: "Checkmate", text: "The king had nowhere left to go." },
  free: { name: "Free piece", text: "Nobody was guarding it." },
  trade: { name: "Winning trade", text: "You came out of it with more." },
  strong: { name: "Strong move", text: "You found the best move there was." },
};
const ORDER = Object.keys(IDEAS);

/** Plays `sans` from `fen` and keeps the board before and after each. */
function replay(fen, sans) {
  const eng = createEngine();
  eng.loadFen(fen);
  const steps = [];
  for (const san of sans) {
    const move = eng.legalMoves().find((m) => eng.sanOf(m) === san);
    if (!move) break;
    const from = M120TO64[mFrom(move)], to = M120TO64[mTo(move)], before = boardOf(eng);
    eng.make(move);
    steps.push({ san, from, to, before, after: boardOf(eng), piece: before[from], captured: before[to] });
  }
  return steps;
}

/** The tactics in a solved puzzle: `sans` are all the moves played, yours
 *  first, then the replies in turn. Ids from IDEAS, most telling first, at
 *  least one and at most two. */
export function ideasOf(fen, sans) {
  const steps = replay(fen, sans), found = new Set();
  if (!steps.length) return ["strong"];
  const me = Math.sign(steps[0].piece);
  for (let i = 0; i < steps.length; i += 2) {
    const s = steps[i], reply = steps[i + 1], next = steps[i + 2];
    if (s.san.includes("=")) found.add("promotion");
    if (s.san.endsWith("#")) found.add(mateKind(s, me));
    /* The only guards of what was taken can't legally take back. */
    if (s.captured !== EMPTY) {
      const guards = attackersOf(s.after, s.to, -me).filter((g) => Math.abs(s.after[g]) !== KING);
      if (guards.length && !s.san.endsWith("#") && guards.every((g) => pinnedOff(s.after, g, s.to, me))) found.add("pin");
    }
    if (!next) continue;
    /* Given up, and not simply won straight back. */
    if (reply.to === s.to && reply.captured !== EMPTY && val(s.piece) > val(s.captured) + val(next.captured) + 1) found.add("sacrifice");
    if (next.from === s.to && next.captured !== EMPTY) {
      const targets = bigTargets(s.after, s.to);
      if (targets.length >= 2 && targets.includes(next.to)) found.add("fork");
      if (LINES[Math.abs(s.piece)] && reply.from !== next.to && between(s.to, reply.from, next.to)
        && val(reply.piece) >= val(next.captured) && val(next.captured) >= 3) found.add("skewer");
    }
    if (LINES[Math.abs(next.piece)] && next.from !== s.to && next.captured !== EMPTY && val(next.captured) >= 3
      && between(next.from, s.from, next.to) && !between(next.from, s.to, next.to) && s.to !== next.to
      && attacksFrom(s.after, next.from).includes(next.to) && !attacksFrom(s.before, next.from).includes(next.to)) found.add("discovered");
  }
  /* A check from a piece that didn't move is a discovered attack too. */
  for (let i = 0; i < steps.length; i += 2) {
    const s = steps[i];
    if (!/[+#]$/.test(s.san) || s.san.startsWith("O-O")) continue;
    const checkers = attackersOf(s.after, kingOf(s.after, -me), me);
    if (checkers.length && !checkers.includes(s.to)) found.add("discovered");
  }
  if (!found.size) {
    const gain = steps.reduce((n, s, i) => n + (i % 2 ? -val(s.captured) : val(s.captured)), 0);
    const first = steps[0];
    if (val(first.captured) >= 3 && !attackersOf(first.after, first.to, -me).length) found.add("free");
    else found.add(gain >= 2 ? "trade" : "strong");
  }
  return ORDER.filter((id) => found.has(id)).slice(0, 2);
}

/** Would the piece on `guard` expose its own king by going to `to`? */
function pinnedOff(board, guard, to, attackerSide) {
  const after = [...board];
  after[to] = after[guard];
  after[guard] = EMPTY;
  const king = kingOf(board, -attackerSide);
  return attackersOf(after, king, attackerSide).length > 0 && !attackersOf(board, king, attackerSide).length;
}

function mateKind(s, me) {
  const king = kingOf(s.after, -me), rank = (king / 8) | 0;
  const around = attacksFrom(s.after, king);
  if (Math.abs(s.after[s.to]) === KNIGHT && around.every((sq) => Math.sign(s.after[sq]) === -me)) return "smothered";
  const home = me === 1 ? 7 : 0, front = around.filter((sq) => ((sq / 8) | 0) !== rank);
  const heavy = [ROOK, QUEEN].includes(Math.abs(s.after[s.to]));
  if (rank === home && heavy && ((s.to / 8) | 0) === rank && front.some((sq) => Math.sign(s.after[sq]) === -me)
    && front.every((sq) => Math.sign(s.after[sq]) === -me)) return "backrank";
  return "mate";
}

/** Counts a list of ids for the card after a floor: [{ id, name, text, n }],
 *  the most telling first. */
export function tally(ids) {
  return ORDER.map((id) => ({ id, ...IDEAS[id], n: ids.filter((x) => x === id).length })).filter((x) => x.n);
}

/** One line on why a wrong move was wrong. `fen`: the position after it,
 *  `reply`: the enemy's answer in chess notation, `threat`: the square of
 *  the piece that answer now threatens, if any. No chess notation in what it
 *  says: the Run is for beginners too. */
export function whyWrong(fen, reply, threat = null) {
  const LET_GO = "It let the enemy off the hook. There was something better.";
  if (!reply) return LET_GO;
  if (reply.endsWith("#")) return "It let the enemy checkmate your king.";
  const [s] = replay(fen, [reply]);
  if (!s) return LET_GO;
  const them = Math.sign(s.piece), hunter = NAME[Math.abs(s.piece)];
  const eng = createEngine();
  eng.loadFen(fen);
  eng.make(eng.legalMoves().find((m) => eng.sanOf(m) === reply));
  const canTakeBack = eng.legalMoves().some((m) => M120TO64[mTo(m)] === s.to);
  if (s.captured !== EMPTY) {
    const lost = NAME[Math.abs(s.captured)];
    if (!canTakeBack) return `Your ${lost} was undefended.`;
    if (val(s.captured) > val(s.piece)) return `Their ${hunter} could take your ${lost}.`;
  }
  const both = canTakeBack ? [] : bigTargets(s.after, s.to).filter((t) => Math.sign(s.after[t]) === -them)
    .sort((a, b) => val(s.after[b]) - val(s.after[a])).map((t) => NAME[Math.abs(s.after[t])]);
  if (both.length >= 2) return both[0] === both[1] ? `Their ${hunter} attacks two of your ${both[0]}s at once.` : `Their ${hunter} attacks your ${both[0]} and your ${both[1]} at once.`;
  if (s.captured === EMPTY && threat != null && s.after[threat] !== EMPTY) return `It left your ${NAME[Math.abs(s.after[threat])]} in danger.`;
  if (reply.endsWith("+")) return "It left your king open to a check.";
  return LET_GO;
}
