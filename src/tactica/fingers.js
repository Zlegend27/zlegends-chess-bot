/* What two fingers on the board mean. A quick pinch changes the view: apart
   goes in to a character, together goes out to the whole board. Fingers that
   stay down turn the view: sliding sideways (one of them, or both), or
   twisting. Each touch of the board does one or the other, never both. */

/* Radians turned per pixel slid (slowed from 0.012: too fast). */
export const TURN_PER_PX = 0.0075;
/* Fingers this close together in landing may be a pinch with only one of
   them moving; one held down first and another added later is a turn. */
const TOGETHER_MS = 220;
/* How long such a one-finger pinch has to happen. */
const QUICK_MS = 350;
/* How much closer or further apart is a pinch, and how far a slide or twist
   goes before it is a turn. */
const PINCH_PX = 34, TURN_PX = 10;
/* A finger that has moved less than this is being held still. */
const STILL_PX = 8;

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** `first` and `second` are { id, x, y, at } where and when each landed.
 *  `move(id, x, y, now)` returns { pinch: "in" | "out", x, y } once (the
 *  point between the fingers), { turn: radians }, or null. */
export function twoFingers(first, second) {
  const start = [first, second].map((f) => ({ x: f.x, y: f.y }));
  const at = [first, second].map((f) => ({ x: f.x, y: f.y }));
  const ids = [first.id, second.id];
  const apart = () => Math.hypot(at[1].x - at[0].x, at[1].y - at[0].y);
  const angle = () => Math.atan2(at[1].y - at[0].y, at[1].x - at[0].x);
  const wide = apart(), lean = angle();
  const together = second.at - first.at < TOGETHER_MS;
  let is = null, moves = 0;
  return {
    ids,
    get is() { return is; },
    move(id, x, y, now) {
      const i = ids.indexOf(id);
      if (i < 0 || is === "pinch") return null;
      const dx = x - at[i].x, before = angle();
      moves++;
      at[i] = { x, y };
      const gone = at.map((p, k) => ({ x: p.x - start[k].x, y: p.y - start[k].y }));
      const both = gone.every((g) => Math.hypot(g.x, g.y) > STILL_PX);
      const against = both && gone[0].x * gone[1].x + gone[0].y * gone[1].y < 0;
      if (!is) {
        const grown = apart() - wide;
        const slid = against ? 0 : Math.max(Math.abs(gone[0].x), Math.abs(gone[1].x));
        const twist = against ? Math.abs(wrap(angle() - lean)) * wide / 2 : 0;
        const quick = together && now - second.at < QUICK_MS;
        /* Two fingers going opposite ways are a pinch or a twist, whichever
           they do more of, however slowly. */
        if (Math.abs(grown) > PINCH_PX && (against ? Math.abs(grown) / 2 > twist : quick && Math.abs(grown) > slid * 0.7)) {
          is = "pinch";
          return { pinch: grown > 0 ? "in" : "out", x: (at[0].x + at[1].x) / 2, y: (at[0].y + at[1].y) / 2 };
        }
        /* Just landed, it may still become a pinch: wait, unless the slide
           is plainly not one. */
        const patient = quick || against ? Math.abs(grown) < Math.max(slid, twist) * 0.6 : true;
        /* The fingers are reported one at a time: a big first step says
           nothing until the other has had its say. */
        if (moves > 3 && Math.max(slid, twist) > TURN_PX * (quick ? 2 : 1) && patient) is = "turn";
        return null;
      }
      /* Twisting turns the board with the fingers. Sliding counts once,
         whether one finger slides or both do. */
      if (against) return { turn: wrap(angle() - before) };
      return dx ? { turn: dx * TURN_PER_PX * (both ? 0.5 : 1) } : null;
    },
  };
}
