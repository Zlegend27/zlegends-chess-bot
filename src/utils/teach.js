/* What Zlegend2700 says during training: the tactic to look for, a hint
   that doesn't give the move away, and once it's over what made it work or
   what the player's own move missed. The order is Chess.com's: the goal
   first, then a hint in words, then the piece, and an explanation after
   every wrong move. Anything about the position itself is read off the
   board or comes from Stockfish (whyWrong.js). */
import { createEngine, M120TO64, M64TO120, mFrom, mTo } from "../engine/chessEngine.js";
import { moveBySan } from "./chessMoves.js";
import { attackedBy } from "./chessReport.js";
import { explainLine, materialText, uciOf } from "./explainLine.js";
import { exchangeGain } from "./gradeGame.js";
import { mainTheme } from "./puzzleThemes.js";

const PIECE = ["", "pawn", "knight", "bishop", "rook", "queen", "king"];

/* By puzzle theme (puzzleThemes.js). goal: said first. spot: how to look for
   it. why: what made it work, once it's solved. */
export const TACTICS = {
  a: { goal: "There's a checkmate here, in one move.", spot: "Look at every check. Which one leaves the king nowhere to go?", why: "The king can't move, and nothing can block the check or take the piece giving it." },
  b: { goal: "Smothered mate: a knight checks a king that's boxed in by its own pieces.", spot: "Their own pieces are in the king's way. How can a knight give check?", why: "A knight's check can't be blocked, and the king's own pieces took the squares it needed." },
  c: { goal: "Back rank mate: the king is stuck on its last row behind its own pieces.", spot: "The king can't step forward. How do you get a rook or queen onto that row?", why: "The king had no way off its last row. Its own pieces were in the way." },
  d: { goal: "You can force checkmate in two moves.", spot: "Look at every check, then at moves that take squares away from the king.", why: "Whatever they answered, checkmate was next." },
  e: { goal: "You can force checkmate in three moves.", spot: "Look at every check first. The fewer answers they have, the better.", why: "Every answer they had still ended in checkmate." },
  f: { goal: "Look for a fork: one piece attacking two things at once.", spot: "Which of your pieces can land where it hits two targets? The king counts as one.", why: "One piece, two targets. They can't save both." },
  g: { goal: "Look for a pin: a piece that can't move because something bigger is behind it.", spot: "Find two of their pieces in one line. The one in front is stuck.", why: "A pinned piece can't move without giving up what's behind it, so it can't do its job." },
  h: { goal: "Look for a skewer: attack a big piece, and take the one behind it when it moves.", spot: "Find two of their pieces in one line, with the bigger one in front.", why: "The big piece had to move, and that left the one behind it." },
  i: { goal: "Look for double check: two pieces giving check with one move.", spot: "Which piece can give check while it uncovers a check from another?", why: "You can't block or take two checks at once, so the king has to move." },
  j: { goal: "Look for a discovered attack: move one piece, and the one behind it attacks.", spot: "One of your pieces is standing in front of another. Where can it go with a threat of its own?", why: "One move made two threats, and they only get one move to answer." },
  k: { goal: "One of their pieces is running out of squares. Trap it.", spot: "Which of their pieces has nowhere safe to go?", why: "It had no safe square left, so there was no saving it." },
  l: { goal: "They left a piece without enough protection. Find it.", spot: "Go through their pieces one by one. Who's guarding each of them?", why: "It wasn't protected well enough. Look for free pieces before every move." },
  m: { goal: "One of their pieces is guarding something important. Drag it away.", spot: "What's stopping the move you'd love to play? Give that piece something it has to answer.", why: "The guard had to leave, and what it was guarding was yours." },
  n: { goal: "Lure one of their pieces onto a bad square.", spot: "Where would you like their king or queen to stand? Force it there.", why: "The bait pulled their piece onto exactly the wrong square." },
  o: { goal: "Something is protected by just one piece. Take that piece first.", spot: "What's guarding the thing you want? Can you take the guard?", why: "Once the guard was gone, nothing held the rest together." },
  p: { goal: "Don't play the obvious move yet. There's a stronger one to slip in first.", spot: "Before the move you were going to play, is there a check or a bigger threat?", why: "The bigger threat went first. The other move could wait." },
  q: { goal: "You have to give something up to win here.", spot: "Look at the moves that seem to lose a piece. What do they force?", why: "Giving something up only looks bad until you see what they had to do next." },
  r: { goal: "Get a pawn to the end of the board.", spot: "Which pawn is closest? What's in its way?", why: "A pawn that gets there becomes a queen, so they have to stop it at any cost." },
  s: { goal: "You have a pawn deep in their side. Use it.", spot: "What happens if that pawn takes another step?", why: "The closer a pawn gets to the end, the more they give up to stop it." },
  t: { goal: "You're the one in trouble here. Find the move that holds.", spot: "What do they want to do next? Stop exactly that.", why: "Seeing their threat first is what saved you." },
  u: { goal: "No check and no capture this time. The best move is a quiet one.", spot: "What would you love to play next move? Set it up.", why: "It didn't look like much, but they had no good answer to what came next." },
  v: { goal: "Their king is short on cover. Go after it.", spot: "Look at every check. Which one keeps the king running?", why: "A king without cover has to answer every threat, and that's when things fall." },
  w: { goal: "It's an endgame. Few pieces, so every move counts.", spot: "Count what each side can take or promote. What has to happen first?", why: "With so few pieces left, one exact move decides it." },
  "": { goal: "Find the best move.", spot: "Checks first, then captures, then threats.", why: "" },
};

/* A position from their own game, by what went wrong there (whySlip in
   chessReport.js): how to look for the better move. */
const SPOT = {
  hung: "Before you move, check what they could take next. Keep it all safe.",
  walked: "Picture their best answer to each move you like. Is there a trap in it?",
  mated: "Your king is in danger here. What checks could they give you next?",
  mate: "Look at every check. There's a forced checkmate here.",
  free: TACTICS.l.spot,
  missed: "You can win something here. Look at the checks and the captures.",
};

/** What he says at this point of a training puzzle. `why`: the answer to a
 *  wrong move just tried ("loading" while it's worked out); `hints`: how many
 *  hints were asked for on this move; `own`: see solvedText. */
export function coachText({ puzzle, moves, solved, solutionShown, why, hints, own }) {
  if (solved) return solvedText(puzzle, moves, own);
  if (solutionShown) return moves.length ? moveText(puzzle, moves) : "Watch this.";
  if (why) return why === "loading" ? "Hold on. Let me show you why not." : toYou(why);
  if (hints > 1) return nextMoveOf(puzzle, moves)?.text ?? spotText(puzzle);
  if (hints) return spotText(puzzle);
  return moves.length ? "Yes. You're not done yet, keep going." : goalText(puzzle);
}

/* whyWrong's "White answers Bxb3 and wins a piece.", said to the player. */
const VERBS = { "comes out": "come out", wins: "win", has: "have", holds: "hold", forces: "force" };
const toYou = (text) => text.replace(/^(?:White|Black) answers (\S+) and (comes out|wins|has|holds|forces)/, (_, san, verb) => `They answer ${san} and ${VERBS[verb]}`)
  .replace(/^(?:White|Black) answers/, "They answer");

const tacticFor = (puzzle) => {
  const own = puzzle.training?.kind;
  return TACTICS[own ? (own === "missed" && puzzle.training.tactic) || "" : mainTheme(puzzle)];
};

/** What he says as the puzzle comes up. */
export function goalText(puzzle) {
  const { from, played } = puzzle.training ?? {};
  if (!from) return tacticFor(puzzle).goal;
  return played ? `This is from your game with ${from}. You played ${played}. Find something better.` : `This is from your game with ${from}. Find the best move.`;
}

/** The hint in words. */
export function spotText(puzzle) {
  const { kind, tactic } = puzzle.training ?? {};
  return (kind && !(kind === "missed" && tactic) && SPOT[kind]) || tacticFor(puzzle).spot;
}

/** The next move to find, after `played`: { from, to, text }, in the
 *  engine's squares; null when it isn't the player's turn. */
export function nextMoveOf(puzzle, played) {
  if (played.length % 2 || played.length >= puzzle.moves.length) return null;
  const eng = createEngine();
  eng.loadFen(puzzle.fen);
  for (const san of [...played, null]) {
    const m = moveBySan(eng, san ?? puzzle.moves[played.length]);
    if (m === undefined) return null;
    if (san === null) return { from: mFrom(m), to: mTo(m), text: `It's this ${PIECE[Math.abs(eng.pieceAt(M120TO64[mFrom(m)]))]}. Where does it go?` };
    eng.make(m);
  }
  return null;
}

/* The moves from the puzzle's start, as explainLine says them, and whose
   each one is. */
function linePlayed(puzzle, sans) {
  const eng = createEngine();
  eng.loadFen(puzzle.fen);
  const ucis = [];
  for (const san of sans) {
    const m = moveBySan(eng, san);
    if (m === undefined) break;
    ucis.push(uciOf(m));
    eng.make(m);
  }
  return { ucis, eng, line: explainLine(puzzle.fen, ucis, ucis.length) };
}

/** The last move of `sans`, said to the player: "Your rook takes…". */
export function moveText(puzzle, sans) {
  const step = linePlayed(puzzle, sans).line.steps.at(-1);
  if (!step) return "";
  const mine = sans.length % 2 === 1;
  return step.text.replace(/^(White|Black)'s/, mine ? "Your" : "Their").replace(/^(White|Black) castles/, mine ? "You castle" : "They castle");
}

/* The fork in the line, piece by piece, if there is one: the line ends
   there, or something is taken next. */
function forkText(puzzle, sans) {
  const eng = createEngine();
  eng.loadFen(puzzle.fen);
  for (let i = 0; i < sans.length; i++) {
    const m = moveBySan(eng, sans[i]);
    if (m === undefined) return "";
    eng.make(m);
    if (i % 2 || (sans[i + 2] && !sans[i + 2].includes("x"))) continue;
    const sq = M120TO64[mTo(m)], hit = attackedBy(eng, sq).slice(0, 2);
    if (hit.length < 2) continue;
    const what = hit[0] === hit[1] ? `two ${PIECE[hit[0]]}s` : `the ${PIECE[hit[0]]} and the ${PIECE[hit[1]]}`;
    return `That's the fork: your ${PIECE[Math.abs(eng.pieceAt(sq))]} hits ${what} at once. They can't save both.`;
  }
  return "";
}

/* "That wins a rook.", counted from before their last move, so a trade they
   started isn't called a win, and not while they can still take back. */
function wonText(puzzle, ucis, eng) {
  const lead = puzzle.before && puzzle.lead ? [puzzle.lead] : [];
  const { delta } = explainLine(lead.length ? puzzle.before : puzzle.fen, [...lead, ...ucis], ucis.length + 1);
  const won = puzzle.fen.split(" ")[1] === "w" ? delta : -delta;
  if (won < 1) return "";
  const uci = ucis.at(-1), to = M64TO120["abcdefgh".indexOf(uci[2]) + 8 * (uci[3] - 1)];
  return exchangeGain(eng, to) >= 1 ? "" : `That wins ${materialText(won)}.`;
}

/** What he says once it's over: what made it work, and for a position from
 *  their own game what the right move gets (`better`) and what the one they
 *  played there ran into (`missed`), both from whyWrong.js. `sans`: the moves that were played. */
export function solvedText(puzzle, sans, { better = "", missed = "" } = {}) {
  const { ucis, eng } = linePlayed(puzzle, sans);
  if (!ucis.length) return "";
  const { kind, played, tactic } = puzzle.training ?? {};
  const mate = !eng.legalMoves().length && eng.inCheckNow();
  if (kind) {
    const then = played && missed ? `In the game you played ${played}. ${toYou(missed)}` : "";
    const why = mate ? "Checkmate." : kind === "mate" ? "That starts a forced checkmate."
      : kind === "free" ? `${moveText(puzzle, sans)} It was there for free.`
      : kind === "missed" ? (tactic === "f" && forkText(puzzle, sans)) || TACTICS[tactic]?.why || better || "That's how you win something here."
      : better || "Much better.";
    return [why, then].filter(Boolean).join(" ");
  }
  const theme = mainTheme(puzzle);
  const why = (theme === "f" && forkText(puzzle, sans)) || TACTICS[theme].why;
  return [why, mate || theme === "r" ? "" : wonText(puzzle, ucis, eng)].filter(Boolean).join(" ");
}
