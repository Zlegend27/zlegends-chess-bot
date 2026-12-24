/* The player's accuracy over their last reviews, oldest first: a line, with
   the first and the latest number written on it. */
const W = 320, H = 72, PAD = 8;

export default function AccuracyChart({ values, T }) {
  const low = Math.min(...values), high = Math.max(...values);
  /* At least ten points top to bottom, so a small wobble doesn't look like a leap. */
  const span = Math.max(10, high - low);
  const floor = (low + high) / 2 - span / 2;
  const point = (v, i) => [PAD + (i * (W - 2 * PAD)) / (values.length - 1), H - PAD - ((v - floor) / span) * (H - 2 * PAD)];
  const points = values.map(point);
  const [endX, endY] = points[points.length - 1];
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Accuracy, oldest review first: ${values.map((v) => `${v}%`).join(", ")}`} className="block w-full">
        <polyline points={points.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--cyan)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={endX} cy={endY} r="4.5" fill="var(--cyan)" />
      </svg>
      <div className="flex justify-between text-sm" aria-hidden="true">
        <span className={T.dimText}>{values[0]}%</span>
        <b className={T.ink}>{values[values.length - 1]}%</b>
      </div>
    </div>
  );
}
