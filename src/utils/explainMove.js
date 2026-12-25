/* Game Review's coach line: one or two plain sentences on why a move got
   its grade, worked out from what the review already has (the position
   before the move, the engine's scores before and after, and its best
   move). Like Chess.com's explanations, but only from facts on the board:
   a mate it allows or misses, a piece it leaves to be taken, material the
   best move would have won, and how the position changed. */
import { createEngine, EMPTY, MATE, M120TO64, mTo } from "../engine/chessEngine.js";
import { exchangeGain, hangingPieces } from "./gradeGame.js";

const NAME = { 1: "pawn", 2: "knight", 3: "bishop", 4: "rook", 5: "queen", 6: "king" };
const FILES = "abcdefgh";
const sqName = (i64) => FILES[i64 & 7] + ((i64 >> 3) + 1);
const isMate = (s) => s != null && Math.abs(s) > MATE - 2000;
const mateIn = (s) => Math.max(1, Math.ceil((MATE - Math.abs(s)) / 2));
/** How the position looks to the mover, in words. */
export function outlook(cp) {
  if (cp >= 300) return "winning";
  if (cp >= 100) return "better";
  if (cp > -100) return "about equal";
  if (cp > -300) return "worse";
  return "losing";
}
const RANK = ["losing", "worse", "about equal", "better", "winning"];

export const GRADE_WORD = {
  brilliant: "brilliant", great: "a great move", best: "the best move", excellent: "excellent", good: "good",
  book: "a book move", forced: "forced", inaccuracy: "an inaccuracy", mistake: "a mistake", blunder: "a blunder", miss: "a miss",
};

/** `fen`: the position before the move. `before`: the engine's score there
 *  (mover's view). `after`: its score after the move (the opponent's view,
 *  as stored). Scores may be mate scores. Returns a short explanation. */
export function explainMove({ fen, san, bestSan, grade, before, after }) {
  const eng = createEngine();
  try { eng.loadFen(fen); } catch { return ""; }
  const move = eng.legalMoves().find((m) => eng.sanOf(m) === san);
  if (!move) return "";
  const forced = eng.legalMoves().length === 1;
  const takenPiece = eng.pieceAt(M120TO64[mTo(move)]);
  eng.make(move);
  if (eng.legalMoves().length === 0) return eng.inCheckNow() ? "Checkmate. Game over." : "Stalemate: no legal moves, so the game is a draw.";
  if (forced) return "The only legal move.";
  const mine = after == null ? null : -after; // mover's view after the move
  const parts = [];

  if (grade === "book") return "A standard opening move that strong players use here.";

  const slip = grade === "inaccuracy" || grade === "mistake" || grade === "blunder" || grade === "miss";
  if (!slip) {
    if (grade === "brilliant") parts.push("A sacrifice that works: you give up material and still come out on top.");
    else if (grade === "great") parts.push("The only move that keeps your position: anything else lets it slip.");
    else if (grade === "best") parts.push("The engine's top choice.");
    else if (grade === "excellent") parts.push("Nearly as strong as the engine's top choice.");
    else if (grade === "good") parts.push(`Fine, though ${bestSan} was stronger.`);
    /* Counted the chess way, including this move: Qb8+ Nxb8 Rd8# is mate in 2. */
    if (isMate(mine) && mine > 0) parts.push(`It forces mate in ${Math.ceil((MATE - mine + 1) / 2)}.`);
    else if (takenPiece !== EMPTY && grade !== "brilliant") parts.push(`It takes a ${NAME[Math.abs(takenPiece)]}.`);
    return parts.join(" ");
  }

  /* What went wrong, most serious first. */
  if (isMate(mine) && mine < 0) parts.push(`This lets your opponent force mate in ${mateIn(mine)}.`);
  else if (isMate(before) && before > 0 && !(isMate(mine) && mine > 0)) parts.push(`You had a forced mate in ${mateIn(before)} with ${bestSan}.`);
  else {
    const hanging = Object.entries(hangingPieces(eng)).sort((a, b) => b[1] - a[1])[0];
    if (hanging) parts.push(`It leaves your ${NAME[Math.abs(eng.pieceAt(Number(hanging[0])))]} on ${sqName(Number(hanging[0]))} to be taken.`);
    else {
      /* Did the best move win something? */
      const probe = createEngine();
      probe.loadFen(fen);
      const best = probe.legalMoves().find((m) => probe.sanOf(m) === bestSan);
      if (best) {
        const prize = probe.pieceAt(M120TO64[mTo(best)]);
        if (prize !== EMPTY && exchangeGain(probe, mTo(best)) > 0) parts.push(`${bestSan} would have won a ${NAME[Math.abs(prize)]}.`);
      }
    }
  }
  if (grade === "miss" && !parts.length) parts.push("Your opponent had just slipped, and this lets them off the hook.");
  if (before != null && mine != null && !isMate(before) && !isMate(mine)) {
    const was = outlook(before), now = outlook(mine);
    if (RANK.indexOf(now) < RANK.indexOf(was)) parts.push(`Your position goes from ${was} to ${now}.`);
    /* Same verdict either way: say what it cost, in pawns. */
    else if (before - mine >= 30) { const p = ((before - mine) / 100).toFixed(1); parts.push(`It costs you about ${p === "1.0" ? "a pawn" : p + " pawns"}.`); }
  }
  if (!parts.some((p) => p.includes(bestSan))) parts.push(`Best was ${bestSan}.`);
  return parts.slice(0, 3).join(" ");
}
