/* Labels every move of a game from its engine results. This runs in the app
   and in scripts/review-lab, so the rules measured there are the ones players
   get. Chess.com publishes what its labels mean but not the exact rules.
   These follow its definitions, with the numbers fitted to published
   Chess.com reviews (scripts/review-lab/compare.mjs measures the match). */
import { createEngine, EMPTY, M64TO120, M120TO64, MATE, mFrom, mTo } from "../engine/chessEngine.js";
import { PTS } from "./material.js";
import { MATE_EVAL, gradeFromLoss, labelPoints } from "./reviewScoring.js";

/* All in expected points out of 100, from the mover's side. */
const LOST_BELOW = 6;
const STILL_WON = 97;
/* Brilliant: material offered after what the move itself captured. The moved
   piece counts from one point up; another piece left to be taken has to be a
   real piece, given up for less than it's worth. */
const OFFER_POINTS = 1;
const LEFT_EN_PRISE_POINTS = 3;
const LEFT_EN_PRISE_NET = 2;
const BRILLIANT_AFTER = 50;
/* Great: what the runner-up would have cost, less if the opponent had just
   gone wrong (then it's the move that punishes it). */
const ONLY_MOVE_LOSS = 12;
const PUNISH_LOSS = 6;
const PUNISH_AFTER_LOSS = 20;
const GREAT_FROM = 35;
/* Miss: the opponent slipped, and this hands back about what they gave. */
const MISS_AFTER_LOSS = 10;
const MISS_MIN_LOSS = 10;
const MISS_EXTRA = 12;
const MISS_FROM = 40;
/* A mistake in a lost position: a piece given away for nothing. */
const LOST_PIECE_NET = 2;
const LOST_LINE_POINTS = 3;
const LOST_MIN_CP = 20;
/* A blunder loses material or the game. The rest are mistakes. */
const BLUNDER_NET = 2;
const LOSING_CP = -700;
/* How much of the engine's line to count material over, in half-moves. */
const LINE_PLIES = 6;

const KING = 6;
const pieceValue = (eng, sq120) => {
  const piece = Math.abs(eng.pieceAt(M120TO64[sq120]));
  return piece === KING ? 100 : PTS[piece] || 0;
};

/** What the side to move wins by capturing on a square, if both sides trade
 *  there sensibly and either can stop. 0 if capturing there doesn't pay. */
export function exchangeGain(eng, sq120) {
  const prize = pieceValue(eng, sq120);
  const attackers = eng.legalMoves().filter((m) => mTo(m) === sq120);
  if (!attackers.length) return 0;
  const cheapest = attackers.reduce((a, b) => (pieceValue(eng, mFrom(a)) <= pieceValue(eng, mFrom(b)) ? a : b));
  eng.make(cheapest);
  const gain = prize - exchangeGain(eng, sq120);
  eng.unmake();
  return Math.max(0, gain);
}

/** The just-moved side's pieces (knight or better, not the king) that can be
 *  taken at a profit, as { square: points }. Call with the opponent to move. */
export function hangingPieces(eng) {
  const mover = -eng.getSide();
  const out = {};
  for (let i = 0; i < 64; i++) {
    const piece = eng.pieceAt(i);
    if (piece === EMPTY || Math.sign(piece) !== mover || (PTS[Math.abs(piece)] || 0) < 3) continue;
    const gain = exchangeGain(eng, M64TO120[i]);
    if (gain > 0) out[i] = gain;
  }
  return out;
}

/** Our side's material minus the opponent's, in points. */
function materialFor(eng, side) {
  let sum = 0;
  for (let i = 0; i < 64; i++) {
    const piece = eng.pieceAt(i);
    if (piece !== EMPTY) sum += Math.sign(piece) * side * (PTS[Math.abs(piece)] || 0);
  }
  return sum;
}

/** Material the just-moved side loses if the opponent follows the engine's
 *  line. Counted after our reply each time, so a trade isn't a loss. */
export function materialLost(eng, line) {
  const us = -eng.getSide();
  const start = materialFor(eng, us);
  let lost = 0;
  let made = 0;
  for (const uci of (line || []).slice(0, LINE_PLIES)) {
    const move = eng.moveFromUci(uci);
    if (!move) break;
    eng.make(move);
    made++;
    if (made % 2 === 0) lost = start - materialFor(eng, us);
  }
  while (made-- > 0) eng.unmake();
  return lost;
}

/** Points of material the move offers, after what it captured, if it's a
 *  real offer: the moved piece itself (not a pawn), or another piece that
 *  wasn't already hanging last turn. 0 when nothing is offered. */
export function offeredPoints({ hanging, hangingBefore, captured, movedSq, movedPawn }) {
  const own = movedPawn ? 0 : (hanging[movedSq] || 0) - captured;
  if (own >= OFFER_POINTS) return own;
  let other = 0;
  for (const [sq, gain] of Object.entries(hanging)) {
    if (Number(sq) !== movedSq && !(sq in hangingBefore)) other = Math.max(other, gain);
  }
  return other >= LEFT_EN_PRISE_POINTS && other - captured >= LEFT_EN_PRISE_NET ? other - captured : 0;
}

/** The engine's choice, giving up material from a position that stays good. */
export const isBrilliant = ({ inCheck, after, offered }) => !inCheck && offered > 0 && after >= BRILLIANT_AFTER;

/** The one move that holds the position. Winning material outright is often
 *  the only good move too, but it's never a discovery. */
export function isGreat({ before, second, lastLoss, winsMaterial }) {
  if (second == null || winsMaterial || before < GREAT_FROM) return false;
  return before - second >= (lastLoss >= PUNISH_AFTER_LOSS ? PUNISH_LOSS : ONLY_MOVE_LOSS);
}

/** The opponent just went wrong, and this move lets them off. */
export const isMiss = ({ lastLoss, loss, before }) =>
  lastLoss >= MISS_AFTER_LOSS && loss >= MISS_MIN_LOSS && loss <= lastLoss + MISS_EXTRA && before > MISS_FROM;

const isMate = (score) => Math.abs(score) > MATE - 2000;
const mateIn = (score) => Math.max(1, Math.floor((MATE - Math.abs(score)) / 2));

/** Labels for a move that isn't the engine's when a forced mate is on the
 *  board before or after it, or null if none is. Scores are the mover's,
 *  `before` and `after` expected points. */
export function mateGrade(score, scoreAfter, before, after) {
  if (isMate(score) && score > 0) {
    const had = mateIn(score);
    if (isMate(scoreAfter) && scoreAfter > 0) {
      const now = mateIn(scoreAfter);
      if (had === 1 && now >= 4) return "miss";
      if ((had === 1 && now === 3) || (had === 2 && now >= 5) || (had === 3 && now >= 8)) return "good";
      return "excellent";
    }
    return after > STILL_WON && had > 2 ? "good" : "miss";
  }
  if (!isMate(scoreAfter) || scoreAfter > 0) return null;
  const now = mateIn(scoreAfter);
  if (isMate(score)) {
    const had = mateIn(score);
    return (now === 1 && had >= 3) || (now === 2 && had >= 5) ? "inaccuracy" : "excellent";
  }
  if (before >= LOST_BELOW) return null; // walking into mate from a live position is a plain blunder
  if (now <= 3) return "mistake";
  return score < -430 ? "good" : "inaccuracy";
}

/** Scores are per position, from the side to move's view. `secondScores` is
 *  the runner-up line at each position, `bestSans` the engine's move, `lines`
 *  its expected line (UCI moves), and `scoreOk` marks positions whose search
 *  worked. `elo` is { white, black }, null where unknown: Chess.com judges
 *  each player by their rating. Returns one label per ply, plus the numbers
 *  accuracy is computed from (null if a ply couldn't be scored). `losses` is
 *  the points each ply lost on the label curve. */
export function gradeGame({ list, scores, secondScores, bestSans, lines, scoreOk, theoryPlies, elo }) {
  const eng = createEngine();
  const grades = [];
  const plyScores = [];
  const losses = [];
  const hangingAfter = [];
  const reviewCp = (score) => (isMate(score) ? Math.sign(score) * MATE_EVAL : score);
  const skip = (grade, ply) => { grades.push(grade); plyScores.push(ply); losses.push(0); };

  for (let i = 0; i < list.length; i++) {
    const legal = eng.legalMoves();
    const move = legal.find((m) => eng.sanOf(m) === list[i]);
    if (!move) { skip(null, null); continue; }
    const forced = legal.length === 1;
    const inCheck = eng.inCheckNow();
    const toSq = mTo(move);
    const movedPawn = Math.abs(eng.pieceAt(M120TO64[mFrom(move)])) === 1;
    const enPassant = movedPawn && eng.pieceAt(M120TO64[toSq]) === EMPTY && (mFrom(move) - toSq) % 10 !== 0;
    const captured = enPassant ? 1 : eng.pieceAt(M120TO64[toSq]) === EMPTY ? 0 : pieceValue(eng, toSq);
    eng.make(move);
    const hanging = hangingPieces(eng);
    hangingAfter[i] = hanging;
    /* Book comes first, before the scoreOk gate: it's derived from
       theoryPlyCount, not an engine score, so a ply inside known theory
       stays graded even if its score failed. */
    if (i < theoryPlies) { skip("book", { before: 0, after: 0, isBest: false, forced, book: true }); continue; }
    if (!scoreOk[i] || !scoreOk[i + 1]) { skip(null, null); continue; }

    /* Two searches of nearly the same position can disagree a little, so
       the engine's own choice counts as losing nothing rather than picking
       up a false inaccuracy from that noise. */
    const isBest = bestSans[i] === list[i];
    /* The search has no score at a finished game's last position, so the
       move that delivers mate would otherwise read as a blunder. */
    const mated = eng.legalMoves().length === 0 && eng.inCheckNow();
    const scoreAfter = mated ? MATE : -scores[i + 1];
    plyScores.push({ before: reviewCp(scores[i]), after: reviewCp(scoreAfter), isBest, forced, book: false });

    const rating = i % 2 === 0 ? elo?.white : elo?.black;
    const points = (score) => labelPoints(isMate(score) ? Math.sign(score) * Infinity : score, rating);
    const before = points(scores[i]);
    const after = points(scoreAfter);
    const loss = isBest || mated ? 0 : Math.max(0, before - after);
    const lastLoss = i > 0 ? losses[i - 1] : 0;
    losses.push(loss);

    const movedSq = M120TO64[toSq];
    const net = Math.max(0, ...Object.values(hanging)) - captured;
    let tag;
    if (forced) tag = "forced";
    else if (mated) tag = "best";
    else if (isBest) {
      const offered = offeredPoints({ hanging, hangingBefore: hangingAfter[i - 2] || {}, captured, movedSq, movedPawn });
      const second = secondScores[i] == null ? null : points(secondScores[i]);
      const winsMaterial = captured > (hanging[movedSq] || 0);
      tag = isBrilliant({ inCheck, after, offered }) ? "brilliant"
        : isGreat({ before, second, lastLoss, winsMaterial }) ? "great" : "best";
    } else {
      tag = mateGrade(scores[i], scoreAfter, before, after);
      if (!tag) {
        const lineLoss = materialLost(eng, lines?.[i + 1]);
        tag = gradeFromLoss(loss);
        if (before < LOST_BELOW && (net >= LOST_PIECE_NET || lineLoss >= LOST_LINE_POINTS) && scores[i] - scoreAfter >= LOST_MIN_CP) tag = "mistake";
        else if (isMiss({ lastLoss, loss, before })) tag = "miss";
        else if (tag === "blunder" && net < BLUNDER_NET && scoreAfter >= LOSING_CP && lineLoss < 1) tag = "mistake";
      }
    }
    grades.push(tag);
  }
  return { grades, plyScores, losses };
}
