import { useLayoutEffect } from "react";

/* For a picker that opens on a board touch (promotion). The browser sends a
   click when that same finger lifts, and by then it lands on the picker:
   beside the pieces it closed it, so phones only showed it while the finger
   was held down, and on a piece it chose that piece. So until a new press
   begins, clicks are dropped. Clicks with no press of their own (Enter on a
   button, a screen reader) have detail 0 and always count. */
export function useOwnPress(open) {
  useLayoutEffect(() => {
    if (!open) return undefined;
    const stop = () => {
      window.removeEventListener("click", swallow, true);
      window.removeEventListener("pointerdown", stop, true);
    };
    const swallow = (e) => {
      if (e.detail === 0) return;
      e.stopImmediatePropagation();
      e.preventDefault();
    };
    window.addEventListener("click", swallow, true);
    window.addEventListener("pointerdown", stop, true);
    return stop;
  }, [open]);
}
