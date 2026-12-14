/* No zooming while a chessboard is on screen (owner asked, 2026-12-14: a
   stray pinch or double tap zoomed the page mid-game and pushed the board
   off screen). Every board calls this, and so does Chess Tactica:

   - html.noZoom (App.css): touch-action pan-x pan-y, so scrolling works
     but pinch and double-tap zoom don't (Chrome, Android, newer iPhones).
   - Safari's own pinch gestures are cancelled, since iPhones ignore the
     page's "don't zoom" setting for pinches.
   - The viewport stops at 1x, which also stops iPhones zooming into a text
     box when it's tapped (any field under 16px text did that).

   Pages without a board keep zoom, for anyone who needs text larger. A
   count keeps it on while any board is still mounted. */
import { useEffect } from "react";

const GESTURES = ["gesturestart", "gesturechange", "gestureend"];
const LOCKED = "width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no";
let users = 0;
let savedViewport = null;
const stop = (e) => e.preventDefault();

function lock() {
  document.documentElement.classList.add("noZoom");
  const meta = document.querySelector('meta[name="viewport"]');
  if (meta) { savedViewport = meta.getAttribute("content"); meta.setAttribute("content", LOCKED); }
  for (const type of GESTURES) document.addEventListener(type, stop, { passive: false });
}

function unlock() {
  document.documentElement.classList.remove("noZoom");
  const meta = document.querySelector('meta[name="viewport"]');
  if (meta && savedViewport != null) meta.setAttribute("content", savedViewport);
  for (const type of GESTURES) document.removeEventListener(type, stop);
}

export function useNoZoom(active = true) {
  useEffect(() => {
    if (!active) return undefined;
    if (users++ === 0) lock();
    return () => { if (--users === 0) unlock(); };
  }, [active]);
}
