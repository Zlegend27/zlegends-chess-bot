/* The heartbreak replay's story: which moves of a lost game to show, and
   when. Worked out from the leads he measured while playing (centipawns, from
   the player's side, by how many half-moves had been played), so "I was
   winning" is only said when they were. film.js draws it. */
import { M120TO64, createEngine, mFrom, mTo } from "../engine/chessEngine.js";
import { replayIntoEngine } from "../utils/share.js";

/* A pawn and a half up is worth calling winning. */
const WINNING_CP = 150;
/* A lead past this counts the same, so a missed mate in a won game doesn't
   outweigh the move that lost it. */
const CAP_CP = 600;
/* A move that threw away less than this isn't named. */
const MISTAKE_CP = 100;

/** The story of `moves`, or null if the player (`color`) wasn't mated by him
 *  after being clearly ahead. All of these are positions in `moves`:
 *  `good` the move that got them their best lead, `slip` the one that gave
 *  most of it back, `shown` the moves played at normal speed. */
export function findHeartbreak({ moves, color, winner, leads }) {
  if (winner !== -color || !moves.at(-1)?.endsWith("#")) return null;
  const points = Object.entries(leads ?? {}).map(([ply, lead]) => ({ ply: Number(ply), lead }))
    .filter((p) => p.ply > 0 && p.ply < moves.length).sort((a, b) => a.ply - b.ply);
  if (!points.length) return null;
  const peak = points.reduce((a, b) => (b.lead > a.lead ? b : a));
  if (peak.lead < WINNING_CP) return null;
  const capped = (p) => Math.min(CAP_CP, Math.max(-CAP_CP, p.lead));
  let slip = null;
  points.forEach((p, i) => {
    const prev = points[i - 1];
    if (!prev || prev.ply < peak.ply || p.ply !== prev.ply + 2) return;
    const lost = capped(prev) - capped(p);
    if (lost >= MISTAKE_CP && (!slip || lost > slip.lost)) slip = { index: p.ply - 1, lost };
  });
  const last = moves.length - 1;
  const good = peak.ply - 1;
  const wanted = [good, good + 1, ...(slip ? [slip.index, slip.index + 1] : []), last - 2, last - 1, last];
  return {
    good, slip: slip?.index ?? null, lead: peak.lead, moveNumber: Math.floor(good / 2) + 1,
    shown: [...new Set(wanted)].filter((i) => i >= good && i <= last).sort((a, b) => a - b), points,
  };
}

const INTRO = 1.1, MOVE = 0.55, SLIP_MOVE = 0.9, SKIP = 0.6;
/* From the start of his last move: it slides, he lands, aims and fires, the
   king goes, and then the card with the site's name. */
const FINISH = { slide: 0.35, jump: 0.4, land: 0.8, fire: 1.15, beamEnd: 1.5, mate: 1.45, card: 2.45, end: 4 };

/** Every step with its time in seconds. A "skip" plays the moves between two
 *  shown ones quickly, so nothing is left out. */
export function timelineFor(story, moves) {
  const steps = [];
  let t = INTRO, at = story.good;
  for (const i of story.shown) {
    if (i > at) { steps.push({ kind: "skip", from: at, to: i, t0: t, t1: t + SKIP }); t += SKIP; }
    if (i === moves.length - 1) break;
    const length = i === story.slip ? SLIP_MOVE : MOVE;
    steps.push({ kind: "move", index: i, t0: t, t1: t + length });
    t += length;
    at = i + 1;
  }
  const finish = Object.fromEntries(Object.entries(FINISH).map(([k, v]) => [k, t + v]));
  const slip = steps.find((s) => s.kind === "move" && s.index === story.slip);
  return { steps, last: t, finish, slipAt: slip?.t0 ?? null, length: finish.end };
}

/** The board after each half-move (64 squares, engine piece numbers), and
 *  each move's squares (0 to 63). */
export function boardsFor(moves) {
  const eng = createEngine();
  const snap = () => Array.from({ length: 64 }, (_, i) => eng.pieceAt(i));
  const boards = [snap()];
  const squares = [];
  for (const san of moves) {
    const [move] = replayIntoEngine(eng, [san]).applied;
    if (move === undefined) return null;
    squares.push({ from: M120TO64[mFrom(move)], to: M120TO64[mTo(move)] });
    boards.push(snap());
  }
  return { boards, squares };
}

/** The lead to show once `ply` half-moves are played. */
export function leadAt(points, ply) {
  let lead = 0;
  for (const p of points) { if (p.ply > ply) break; lead = p.lead; }
  return lead;
}
