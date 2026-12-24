/* Pixel art as one shape per colour. The sprites are written as rows of
   letters, one a pixel ("." is empty); drawing every pixel as its own element
   put 2,000 of them on Play alone, most of what the browser had to build
   there. Pixels side by side in a colour join into one strip, and all the
   strips of a colour are one path. */
const cache = new WeakMap();

/** [{ ch, d }], one path per letter used in `rows`. `over` makes each strip
 *  that much bigger, to hide hairlines when a pixel isn't a whole number of
 *  screen pixels. */
export function pixelPaths(rows, over = 0) {
  let byOver = cache.get(rows);
  if (!byOver) cache.set(rows, (byOver = new Map()));
  if (byOver.has(over)) return byOver.get(over);
  const strips = new Map();
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const ch = row[x], from = x;
      while (x < row.length && row[x] === ch) x++;
      if (ch === ".") continue;
      const w = x - from + over;
      strips.set(ch, `${strips.get(ch) ?? ""}M${from} ${y}h${w}v${1 + over}h${-w}z`);
    }
  });
  const paths = [...strips].map(([ch, d]) => ({ ch, d }));
  byOver.set(over, paths);
  return paths;
}
