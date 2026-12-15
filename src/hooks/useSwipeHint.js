/* The board takes every touch (so pieces can be dragged), which means a
   page can't be scrolled by swiping on it. Someone who swipes up or down on
   the board a few times in a row without moving anything is trying to
   scroll: tell them to swipe beside the board instead (owner asked,
   2026-12-14). Touch only; a mouse scrolls with its wheel. */
import { useEffect, useState } from "react";

const MIN_SWIPE_PX = 45;
const MAX_SWIPE_MS = 900;
const SWIPES = 3;
const WITHIN_MS = 6000;
const SHOW_MS = 3500;
/* Long enough for a tapped or dragged move to reach the board. */
const SETTLE_MS = 350;

/* What's on the board: a move changes it, a scroll attempt doesn't. */
const snapshot = (el) => [...el.querySelectorAll("[role=gridcell]")].map((c) => c.querySelector("img")?.getAttribute("src") ?? "").join("|");

/** `ref` is the board element. True while the hint should show. */
export function useSwipeHint(ref) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let start = null;
    let swipes = [];
    const timers = new Set();
    const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
    const down = (e) => {
      start = e.pointerType === "touch" ? { x: e.clientX, y: e.clientY, at: Date.now(), board: snapshot(el) } : null;
    };
    const up = (e) => {
      const s = start;
      start = null;
      if (!s || e.pointerType !== "touch") return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (Math.abs(dy) < MIN_SWIPE_PX || Math.abs(dy) < 1.5 * Math.abs(dx) || Date.now() - s.at > MAX_SWIPE_MS) return;
      later(() => {
        if (snapshot(el) !== s.board) { swipes = []; return; }
        const now = Date.now();
        swipes = [...swipes.filter((t) => now - t < WITHIN_MS), now];
        if (swipes.length >= SWIPES) {
          swipes = [];
          setShow(true);
          later(() => setShow(false), SHOW_MS);
        }
      }, SETTLE_MS);
    };
    el.addEventListener("pointerdown", down, { capture: true, passive: true });
    el.addEventListener("pointerup", up, { capture: true, passive: true });
    return () => {
      el.removeEventListener("pointerdown", down, { capture: true });
      el.removeEventListener("pointerup", up, { capture: true });
      timers.forEach(clearTimeout);
    };
  }, [ref]);
  return show;
}
