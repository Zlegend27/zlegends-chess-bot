/* How sharply the 3D is drawn, in screen pixels per page pixel.

   What a frame costs is measured, never guessed from how often frames come:
   an iPhone in Low Power Mode shows every web page at 30 frames a second
   however fast it draws, and the old check took that for a slow phone. It
   lowered the picture step by step to a third of the screen's sharpness,
   edge smoothing off, each step a hitch of its own, and nothing got faster.
   (Seen on a real iPhone, 2026-12-26.) */

/** The steps, sharpest first, that make sense on this screen. */
export function sharpnessSteps(screenRatio, width, height) {
  const top = Math.max(1, screenRatio || 1);
  /* Past twice the page's pixels only while the whole picture stays within
     what a phone's memory takes easily. */
  const roomy = Math.sqrt(MOST_PIXELS / Math.max(1, width * height));
  const steps = [3, 2.5, 2, 1.5].map((r) => Math.min(r, top)).filter((r) => r <= 2 || r <= roomy);
  if (top < 1.5) steps.push(top, 1);
  return [...new Set(steps)].sort((a, b) => b - a);
}
const MOST_PIXELS = 4.2e6;

/** A frame may take this long to draw (ms) when a screen opens, with few
 *  characters out yet, and at most this long in the thick of it. */
export const OPENING_BUDGET = 8, PLAY_BUDGET = 13;
/** Measured with a whole puzzle's characters out (Puzzle Rush): room is left
 *  only for a capture's effects. */
export const RACE_BUDGET = 11;

/** The sharpest step whose frames cost no more than `budget`. `cost(ratio)`
 *  draws at that sharpness and says how long a frame took. Starts at 2 (or
 *  the nearest there is) and climbs only from a cost that leaves room, so a
 *  slow phone is never made to draw a picture it has no hope with. */
export function pickSharpness(steps, cost, budget = OPENING_BUDGET) {
  const start = steps.find((r) => r <= 2) ?? steps[0];
  const first = cost(start);
  if (first > budget) return steps[steps.indexOf(start) + 1] ?? start;
  for (const r of steps) {
    if (r <= start) break;
    /* It can't cost more than its pixels say. */
    if (first * (r / start) ** 2 <= budget || cost(r) <= budget) return r;
  }
  return start;
}
