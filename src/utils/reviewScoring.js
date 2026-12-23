/* How Game Review turns engine evals into labels and an accuracy score.

   The constants were fitted to 750 public Chess.com games across six
   rating bands, and checked on 750 more they never saw: accuracy lands
   within 5 points of Chess.com's about 83% of the time (typical miss 3.0).
   To retune, see scripts/review-lab (variants.mjs compares the ways of
   combining moves into one score). One curve serves every rating: a
   rating-aware version scored no better, and this one also works on games
   with no ratings.

   Labels use a second, rating-aware curve (see labelPoints below). */
const EXPECTED_POINTS_K = 0.00240772;
const ACCURACY_B = 0.0699261;
const ACCURACY_G = 1.09872;
/* A side's score is its average move score with the shortfall from 100
   stretched by this much. Chess.com's scores spread wider than a plain
   average does: without the stretch weak games read several points high. */
const SHORTFALL_STRETCH = 1.84085;

/** Mate scores become this eval, so they sit at the end of the curve. */
export const MATE_EVAL = 2000;

/** Points a move must lose, on the label curve, to get a deeper look: a
 *  search this size can misjudge a position enough to change a label. */
export const RECHECK_LOSS = 1;

export const expectedPoints = (cp) => 100 / (1 + Math.exp(-EXPECTED_POINTS_K * cp));

/** Expected points a move gave up, from 0 to 100. Evals are the mover's. */
export const pointsLost = (before, after) => Math.max(0, expectedPoints(before) - expectedPoints(after));

export const moveAccuracy = (loss) => 100 * Math.exp(-ACCURACY_B * loss ** ACCURACY_G);

/* The label curve. Fitted to published Chess.com reviews that show its own
   evaluations beside its labels, where these two steps explain about 95% of
   the plain labels (excellent, good, inaccuracy).

   First, our Stockfish's eval becomes the number Chess.com's engine shows
   for the same position. They agree near zero, but Chess.com's climbs much
   faster: our +2.3 is its +4.5. */
const OUR_CP = [0, 15, 37, 52, 70, 89, 114, 143, 178, 225, 277, 333, 391, 469, 576, 732, 964, 1525, 3000];
const THEIR_CP = [0, 11, 33, 54, 83, 115, 160, 239, 337, 455, 624, 746, 812, 916, 1006, 1055, 1151, 1300, 1800];
/* Then a win/draw/loss curve turns that into expected points. */
const WIN_AT_CP = 120;
const WIN_SPREAD_CP = 100;
/* The same slip costs a beginner less, since their games turn around more.
   Evals are divided by this before the curve. Ratings above 2200 are all
   treated alike, as Chess.com does. */
const RATINGS = [400, 800, 2200];
const RATING_SCALE = [3.2, 2.6, 1.1];
const UNRATED = 1500;

function interpolate(x, xs, ys) {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) {
    if (x <= xs[i]) return ys[i - 1] + ((x - xs[i - 1]) / (xs[i] - xs[i - 1])) * (ys[i] - ys[i - 1]);
  }
  return ys[ys.length - 1];
}
const logistic = (z) => 1 / (1 + Math.exp(-z));

/** Expected points (0 to 100) for labelling a move by a player of this
 *  rating. `cp` is the mover's eval, or +-Infinity for a forced mate. */
export function labelPoints(cp, elo) {
  if (!Number.isFinite(cp)) return cp > 0 ? 100 : 0;
  const theirs = Math.sign(cp) * interpolate(Math.abs(cp), OUR_CP, THEIR_CP);
  const x = theirs / interpolate(elo || UNRATED, RATINGS, RATING_SCALE);
  const win = logistic((x - WIN_AT_CP) / WIN_SPREAD_CP);
  const loss = logistic((-x - WIN_AT_CP) / WIN_SPREAD_CP);
  return 50 * (1 + win - loss);
}

/** The plain label for points lost: Chess.com's published cutoffs. */
export function gradeFromLoss(loss) {
  if (loss >= 20) return "blunder";
  if (loss >= 10) return "mistake";
  if (loss >= 5) return "inaccuracy";
  return loss >= 2 ? "good" : "excellent";
}

/** A side's game accuracy: the average of its moves, with the distance from
 *  100 stretched (see SHORTFALL_STRETCH) and kept within 0 to 100. Forced moves are
 *  skipped, since there was no choice to judge. Book moves and the engine's
 *  own choice score full marks. Each move is { before, after, isBest,
 *  forced, book }. Returns null if nothing could be scored. */
export function sideAccuracy(moves) {
  let sum = 0;
  let count = 0;
  for (const m of moves) {
    if (m.forced) continue;
    sum += m.book || m.isBest ? 100 : moveAccuracy(pointsLost(m.before, m.after));
    count++;
  }
  return count ? Math.max(0, 100 - SHORTFALL_STRETCH * (100 - sum / count)) : null;
}

/** Both sides' accuracy for a graded game, rounded: { white, black }, each
 *  null when that side had nothing to score. `plyScores` is gradeDetail's
 *  list, White's moves at even indexes. Used by the report card and by a
 *  shared review link, so the two always agree. */
export function gameAccuracies(plyScores) {
  const side = (parity) => {
    const acc = sideAccuracy((plyScores || []).filter((m, i) => m && i % 2 === parity));
    return acc == null ? null : Math.round(acc);
  };
  return { white: side(0), black: side(1) };
}

/** The "?a=87-72" part of a shared review link, and back. Only whole
 *  numbers 0 to 100; anything else reads as no accuracy. */
export const accuracyParam = ({ white, black }) => (white == null || black == null ? null : `${white}-${black}`);
export function readAccuracyParam(text) {
  const m = /^(\d{1,3})-(\d{1,3})$/.exec(text || "");
  if (!m) return null;
  const white = Number(m[1]), black = Number(m[2]);
  return white <= 100 && black <= 100 ? { white, black } : null;
}
