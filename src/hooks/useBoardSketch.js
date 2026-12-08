import { useEffect, useRef, useState } from "react";
import { M64TO120 } from "../engine/chessEngine";

/* Drawing on the board to think, without moving anything (like Chess.com):
   arrows from one square to another, and circles on single squares.

   - Mouse: right-click and drag to draw an arrow; right-click one square to
     circle it. Drawing the same thing again removes it. A plain left
     click on the board clears everything.
   - Touch (and anyone who prefers it): the pen. While it's on, dragging
     draws an arrow and tapping circles a square; pieces don't move. Press
     the pen again to play moves.

   Everything is cleared when the position changes (`resetKey`). The board
   element (`boardRef`) gets its own listeners, in the capture phase, so in
   pen mode the squares never see the tap and no piece is picked up.
   Squares are kept as 120-square numbers, the board's own (see
   utils/arrowGeometry.js). */
export function useBoardSketch({ boardRef, flipped, resetKey }) {
  const [arrows, setArrows] = useState([]); // [{ from, to }]
  const [marks, setMarks] = useState([]); // [sq120]
  const [pen, setPen] = useState(false);
  const startRef = useRef(null);
  const live = useRef({ flipped, pen });
  live.current = { flipped, pen };

  useEffect(() => { setArrows([]); setMarks([]); }, [resetKey]);

  useEffect(() => {
    const el = boardRef.current;
    if (!el) return undefined;
    /* The squares are the board's inside: skip its border. `el` may be the
       board itself or a box around it. */
    const squareAt = (e) => {
      const box = el.classList.contains("board") ? el : el.querySelector(".board") ?? el;
      const r = box.getBoundingClientRect();
      const w = box.clientWidth || r.width, h = box.clientHeight || r.height;
      const x = e.clientX - r.left - box.clientLeft, y = e.clientY - r.top - box.clientTop;
      if (x < 0 || y < 0 || x >= w || y >= h) return null;
      const col = Math.min(7, Math.floor((x / w) * 8)), row = Math.min(7, Math.floor((y / h) * 8));
      const f = live.current.flipped ? 7 - col : col, rk = live.current.flipped ? row : 7 - row;
      return M64TO120[rk * 8 + f];
    };
    const drawing = (e) => e.button === 2 || (live.current.pen && e.button === 0);
    const finish = (from, to) => {
      if (from == null || to == null) return;
      if (from === to) setMarks((m) => (m.includes(from) ? m.filter((s) => s !== from) : [...m, from]));
      else setArrows((a) => (a.some((x) => x.from === from && x.to === to) ? a.filter((x) => !(x.from === from && x.to === to)) : [...a, { from, to }]));
    };
    const down = (e) => {
      if (drawing(e)) {
        startRef.current = squareAt(e);
        e.stopPropagation();
        e.preventDefault();
        try { el.setPointerCapture(e.pointerId); } catch { /* already gone */ }
        return;
      }
      /* A plain left click (not in pen mode) wipes the drawings, then plays as usual. */
      if (e.button === 0) { setArrows((a) => (a.length ? [] : a)); setMarks((m) => (m.length ? [] : m)); }
    };
    const up = (e) => {
      if (startRef.current == null) return;
      const from = startRef.current;
      startRef.current = null;
      e.stopPropagation();
      finish(from, squareAt(e));
    };
    const cancel = () => { startRef.current = null; };
    /* In pen mode the tap must not reach the squares at all. */
    const swallow = (e) => { if (live.current.pen) e.stopPropagation(); };
    const noMenu = (e) => e.preventDefault();
    el.addEventListener("pointerdown", down, true);
    el.addEventListener("pointerup", up, true);
    el.addEventListener("pointercancel", cancel, true);
    el.addEventListener("click", swallow, true);
    el.addEventListener("contextmenu", noMenu);
    return () => {
      el.removeEventListener("pointerdown", down, true);
      el.removeEventListener("pointerup", up, true);
      el.removeEventListener("pointercancel", cancel, true);
      el.removeEventListener("click", swallow, true);
      el.removeEventListener("contextmenu", noMenu);
    };
  }, [boardRef]);

  const clear = () => { setArrows([]); setMarks([]); };
  return { arrows, marks, pen, setPen, clear };
}
