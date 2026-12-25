/* What Rank Bot remembers of the last game against him, and what he says
   about it. It's worked out from the moves, so a line only ever claims what
   happened: a piece was only lost "for free" if nothing was won back for it.
   Kept on the device; a returning player's last saved game fills it in once. */
import { M120TO64, createEngine, mTo } from "../engine/chessEngine.js";
import { PTS } from "./material.js";
import { replayIntoEngine } from "./share.js";
import { loadSetting, saveSetting } from "./storage.js";

const KEY = "rankBotMemory";
/* Shorter games than this aren't worth bringing up. */
const MIN_PLIES = 8;
/* Moves both games have to share, in half-moves, to call it the same opening. */
const SAME_OPENING_PLIES = 6;
const PIECE = { 2: "knight", 3: "bishop", 4: "rook", 5: "queen" };

const moveNo = (ply) => Math.floor(ply / 2) + 1;
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

/** The biggest piece `color` lost with nothing to show for it, as { piece,
 *  move }, or null. "Nothing" means they were down by at least that piece for
 *  the two turns after it, next to the two turns before. */
export function pieceLostForFree(moves, color) {
  const eng = createEngine();
  const balance = () => {
    let sum = 0;
    for (let i = 0; i < 64; i++) { const p = eng.pieceAt(i); sum += Math.sign(p) * color * (PTS[Math.abs(p)] || 0); }
    return sum;
  };
  const balances = [balance()];
  const captured = [];
  for (const san of moves) {
    const move = eng.legalMoves().find((m) => eng.sanOf(m) === san);
    if (move === undefined) return null;
    captured.push(Math.abs(eng.pieceAt(M120TO64[mTo(move)])));
    eng.make(move);
    balances.push(balance());
  }
  let worst = null;
  captured.forEach((type, i) => {
    const his = (i % 2 === 0 ? 1 : -1) !== color;
    if (!his || !PIECE[type]) return;
    const before = balances.slice(Math.max(0, i - 3), i + 1);
    const after = balances.slice(i + 1, i + 5);
    if (Math.max(...after) > Math.min(...before) - PTS[type]) return;
    if (!worst || PTS[type] > PTS[worst.type]) worst = { type, move: moveNo(i) };
  });
  return worst && { piece: PIECE[worst.type], move: worst.move };
}

/** What he keeps of a game. `result` is "won", "lost" or "draw" from the
 *  player's side, or "left" if they walked away. `leadMove` is the move they
 *  were winning on, if he took it back from them. */
export function rememberable({ moves, color, result, leadMove = null }, before = null) {
  if (result === "left" && moves.length < MIN_PLIES) return before;
  const lost = result === "lost";
  /* Losses in a row. Walking away doesn't break it. */
  const row = lost ? (before?.row ?? 0) + 1 : result === "left" ? before?.row ?? 0 : 0;
  return {
    result, color, row, moves: moveNo(moves.length - 1),
    leadMove: lost ? leadMove : null,
    lostPiece: lost ? pieceLostForFree(moves, color) : null,
    opening: moves.slice(0, SAME_OPENING_PLIES),
  };
}

export const loadMemory = () => loadSetting(KEY, null);
export const saveMemory = (memory) => saveSetting(KEY, memory);

/** The result from the player's side. */
export const resultFor = (winner, color) => (!winner ? "draw" : winner === color ? "won" : "lost");

/** What he can truthfully open the next game with. */
export function memoryLines(m) {
  if (!m) return [];
  if (m.result === "won") return ["You beat me last time. I haven't slept since.", "Last time was a fluke. I've told everyone."];
  if (m.result === "draw") return ["Last time was a draw. I took that personally."];
  if (m.result === "left") return [`You left our last game on move ${m.moves}. I waited.`, `Back? You ran away on move ${m.moves} last time.`];
  const lines = [];
  if (m.leadMove) lines.push(`Last time you were winning on move ${m.leadMove}. Remember?`, `Move ${m.leadMove}, last game. You had me. Then you didn't.`);
  if (m.lostPiece) lines.push(`I took your ${m.lostPiece.piece} for free last time. More, please.`, `Last time I got your ${m.lostPiece.piece} on move ${m.lostPiece.move}. For free.`);
  if (m.row >= 3) lines.push(`That's ${m.row} in a row for me. Let's make it ${m.row + 1}.`);
  if (!lines.length) lines.push(`Last time took me ${m.moves} moves. I can go faster.`);
  return lines;
}

export const pickMemoryLine = (m) => pick(memoryLines(m)) ?? null;

/** Something from last game that this moment brings back, or null. Asked
 *  when it's the player's turn; `said` holds the ones already used. */
export function flashback(m, { moves, color }, said = new Set()) {
  if (!m || (m.result !== "lost" && m.result !== "won")) return null;
  const now = moveNo(moves.length);
  const say = (key, line) => { if (said.has(key)) return null; said.add(key); return line; };
  if (m.lostPiece?.move === now) return say("piece", `Move ${now}. Last time, your ${m.lostPiece.piece} died here.`);
  if (m.leadMove === now) return say("lead", `Move ${now}. You were winning here last time.`);
  const past = moves.length - SAME_OPENING_PLIES;
  if ((past === 0 || past === 1) && m.color === color && m.opening?.length === SAME_OPENING_PLIES && m.opening.every((san, i) => san === moves[i])) {
    return say("opening", m.result === "lost" ? "This opening again? It went badly last time." : "Same opening as last time? I've been studying.");
  }
  return null;
}

/** What a loss adds to the last one, for after the game, or null. */
export function afterLossLines(m, before) {
  const lines = [];
  if (m?.result !== "lost") return lines;
  if (m.row >= 3) lines.push(`That's ${m.row} in a row. Want to make it ${m.row + 1}?`);
  if (before?.result === "lost" && m.moves < before.moves) lines.push(`${m.moves} moves. You lasted ${before.moves} last time.`);
  if (before?.result === "lost" && m.moves > before.moves) lines.push(`${m.moves - before.moves} move${m.moves - before.moves === 1 ? "" : "s"} longer than last time. Aww.`);
  if (before?.result === "won") lines.push("Order is restored. I feel so much better.");
  return lines;
}

/** Memory of a game saved before he kept one, from its row in the player's
 *  game history (see gameHistory.js), or null if it doesn't replay. */
export function memoryFromHistory(row, moves) {
  const { applied } = replayIntoEngine(createEngine(), moves);
  if (!moves.length || applied.length !== moves.length) return null;
  const color = row.player_color === -1 ? -1 : 1;
  return rememberable({ moves, color, result: row.result_reason === "Abandoned" ? "left" : resultFor(row.winner, color) });
}
