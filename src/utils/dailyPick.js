/* Which puzzle is a day's Daily Puzzle: the same for everyone, worked out
   from the date alone. Shared by dailyPuzzle.js and scripts/build-daily.mjs
   (so no imports here).

   Middling puzzles only, in a mixed order. It used to walk the set in the
   order it's stored, which is by difficulty: more than six months of Expert
   puzzles in a row. */
const EASIEST = 800, HARDEST = 1600;

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

export function dailyPick(puzzles, day) {
  const fair = puzzles.filter((p) => p.rating >= EASIEST && p.rating <= HARDEST);
  const pool = fair.length ? fair : puzzles;
  if (!pool.length) return null;
  /* A stride with no factor in common with the pool visits every puzzle
     once before any comes back. */
  let stride = Math.max(1, Math.floor(pool.length * 0.382));
  while (gcd(stride, pool.length) !== 1) stride++;
  return pool[(day * stride) % pool.length];
}
