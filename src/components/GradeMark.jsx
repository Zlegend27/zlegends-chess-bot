/* The mark for a move grade in Game Review. The annotation marks every
   chess player reads (!!, !, ?!, ?, ??) stay text; the rest are pictures
   that say what they mean: a crown for the best move, checks for excellent
   (two) and good (one), a book for opening theory, an arrow for a forced
   move, and a crossed-out eye for a miss (you didn't see what was there). Owner asked for these after
   the old set ("!" for best, a dot for good, "✗" for miss) made no sense. */
import { GRADE_TAG } from "../utils/grades";

const PATHS = {
  best: "M5 17 3 7l5.2 3.6L12 4l3.8 6.6L21 7l-2 10H5zm0 2h14v2H5z",
  excellent: "M.41 13.41 6 19l1.41-1.42L1.83 12 .41 13.41zM22.24 5.58 11.66 16.17 7.48 12l-1.43 1.41L11.66 19l12-12-1.42-1.42zM18 7l-1.41-1.42-6.35 6.35 1.42 1.41L18 7z",
  good: "M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
  book: "M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z",
  forced: "M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z",
  miss: "M12 7a5 5 0 0 1 4.64 6.83l2.92 2.92A11.8 11.8 0 0 0 23 12c-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16A4.9 4.9 0 0 1 12 7zM2 4.27l2.74 2.74A11.8 11.8 0 0 0 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84L19.73 22 21 20.73 3.27 3 2 4.27zm5.53 5.53 1.55 1.55A3 3 0 0 0 12.65 15l1.55 1.55A5 5 0 0 1 7.53 9.8z",
};

/** One grade's mark, in the current text color: `size` in px for the
 *  pictures (the text marks follow the font size around them). */
export default function GradeMark({ grade, size = 14 }) {
  const d = PATHS[grade];
  if (!d) return <span aria-hidden="true">{GRADE_TAG[grade]}</span>;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ display: "inline-block", verticalAlign: "-0.15em" }}>
      <path d={d} />
    </svg>
  );
}
