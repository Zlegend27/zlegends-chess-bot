/* The "collect the stars" drills in How to play chess (LessonPlayer.jsx):
   one white piece alone on the board, moving the way it moves, to collect
   every star. No engine: an empty board, so the moves are just the
   piece's own pattern. Squares are 0-63, a1 = 0, h8 = 63 (the engine's
   64-square numbering). */

export const squareIndex = (name) => (Number(name[1]) - 1) * 8 + "abcdefgh".indexOf(name[0]);

const STEPS = {
  R: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  B: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  N: [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]],
  K: [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]],
};
STEPS.Q = [...STEPS.R, ...STEPS.B];
const SLIDES = { R: true, B: true, Q: true };

/** Every square `piece` ("R", "B", "Q", "N", "K" or "P") can move to from `sq`. */
export function drillMoves(piece, sq) {
  const f = sq % 8, r = (sq / 8) | 0;
  const out = [];
  if (piece === "P") {
    if (r < 7) out.push(sq + 8);
    if (r === 1) out.push(sq + 16);
    return out;
  }
  for (const [df, dr] of STEPS[piece]) {
    for (let k = 1; k < 8; k++) {
      const nf = f + df * k, nr = r + dr * k;
      if (nf < 0 || nf > 7 || nr < 0 || nr > 7) break;
      out.push(nr * 8 + nf);
      if (!SLIDES[piece]) break;
    }
  }
  return out;
}

/** Fewest moves to collect every star, in any order (for "in N moves");
 *  Infinity if one can't be reached. Small enough to search exhaustively. */
export function fewestMoves(piece, from, stars) {
  const dist = (a, b) => {
    if (a === b) return 0;
    const seen = new Map([[a, 0]]);
    const queue = [a];
    while (queue.length) {
      const x = queue.shift();
      for (const y of drillMoves(piece, x)) {
        if (seen.has(y)) continue;
        seen.set(y, seen.get(x) + 1);
        if (y === b) return seen.get(y);
        queue.push(y);
      }
    }
    return Infinity;
  };
  let best = Infinity;
  const visit = (at, left, total) => {
    if (total >= best) return;
    if (!left.length) { best = total; return; }
    for (const s of left) visit(s, left.filter((x) => x !== s), total + dist(at, s));
  };
  visit(from, stars, 0);
  return best;
}
