/* "Why was that wrong?" for puzzles: Stockfish finds the best answer to the
   move that missed, and it's said in one or two plain sentences read off
   the board. It never gives away the right move. */
import { createEngine, MATE } from "../engine/chessEngine.js";
import { stockfishAnalyze } from "../engine/stockfishEngine.js";
import { explainLine, materialText } from "./explainLine.js";
import { outlook } from "./explainMove.js";

const isMate = (s) => Math.abs(s) > MATE - 2000;
const THINK_MS = 600;

/** The sentences, from what Stockfish found. `after`: the position after the
 *  wrong move `san`; `pv`: the best line from there; `score`: how it stands
 *  for the opponent, who moves next, in centipawns. */
export function whyText({ after, san, pv, score }) {
  const them = after.split(" ")[1] === "w" ? "White" : "Black";
  const line = explainLine(after, pv, 5);
  const reply = line.steps[0]?.san;
  if (!reply) return "";
  if (isMate(score) && score > 0) {
    const n = Math.max(1, Math.ceil((MATE - score) / 2));
    return n === 1 ? `${them} answers ${reply}. That's checkmate.` : `${them} answers ${reply} and forces checkmate in ${n}.`;
  }
  const gain = them === "White" ? line.delta : -line.delta;
  if (gain >= 1 && score >= 100) return `${them} answers ${reply} and comes out ${materialText(gain)} ahead.`;
  if (gain >= 1) return `${them} answers ${reply} and wins ${materialText(gain)} back.`;
  if (score >= 100) return `${them} answers ${reply} and has the better position.`;
  if (score > -150) return `${them} answers ${reply} and holds on. There was much more to win.`;
  return `${san} is still good for you, but there was something much stronger.`;
}

/** What a good move gets, when that can't be seen from the move alone:
 *  the same look at the best answer, from the side of who played it. */
export async function whyRight(fen, uci) {
  const eng = createEngine();
  eng.loadFen(fen);
  const move = eng.moveFromUci(uci);
  if (!move) return "";
  const san = eng.sanOf(move);
  eng.make(move);
  if (!eng.legalMoves().length) return "";
  const { lines } = await stockfishAnalyze(eng.fen(), { moveTimeMs: THINK_MS });
  const best = lines[0];
  return best?.pv?.length ? rightText({ fen, uci, san, pv: best.pv, score: -best.score }) : "";
}

/** Its sentence. `pv`: their best line after the move; `score`: how it
 *  stands for the player, in centipawns. */
export function rightText({ fen, uci, san, pv, score }) {
  if (isMate(score) && score > 0) return `${san} forces checkmate.`;
  const { steps, delta } = explainLine(fen, [uci, ...pv], 6);
  const gain = fen.split(" ")[1] === "w" ? delta : -delta;
  if (gain >= 1 && score >= 100) return `Even after their best answer, ${steps[1].san}, you come out ${materialText(gain)} ahead.`;
  return `${san} leaves you ${{ winning: "winning", better: "with the better position", worse: "a little worse, but still in it", losing: "with the best chance you had" }[outlook(score)] ?? "about equal"}.`;
}

/** Works it out for the move `uci` played in `fen`. Resolves to { text,
 *  reply }: `reply` is the answer in UCI, or null when there isn't one. */
export async function whyWrong(fen, uci) {
  const eng = createEngine();
  eng.loadFen(fen);
  const move = eng.moveFromUci(uci);
  if (!move) return { text: "", reply: null };
  const san = eng.sanOf(move);
  eng.make(move);
  if (!eng.legalMoves().length) return { text: "That's stalemate: they have no legal move, so the game is a draw.", reply: null };
  const after = eng.fen();
  const { lines } = await stockfishAnalyze(after, { moveTimeMs: THINK_MS });
  const best = lines[0];
  if (!best?.pv?.length) return { text: "", reply: null };
  return { text: whyText({ after, san, pv: best.pv, score: best.score }), reply: best.pv[0] };
}
