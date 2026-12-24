/* Opens the sign-in window (SignInSheet) from anywhere: the header, the
   profile page, the lobbies, Chess Tactica. One listener, the sheet. */
let listener = null;

/** `reason` "review": to save the review they've just done. (Also used
 *  straight as a click handler, so anything but a word is ignored.) */
export function openSignIn(reason) { listener?.(typeof reason === "string" ? reason : null); }

/* A small hop of the header's Log in button after something worth keeping
   (a finished game, a graded review, a Rush, a solved puzzle): a hint, not
   a prompt. At most three a visit; the header ignores it when signed in,
   and with reduced motion it doesn't move. */
const NUDGE_EVENT = "zl-account-nudge";
let nudges = 0;
export function nudgeAccount(delayMs = 900) {
  if (nudges >= 3 || typeof window === "undefined") return;
  nudges++;
  setTimeout(() => window.dispatchEvent(new Event(NUDGE_EVENT)), delayMs);
}
export function onAccountNudge(fn) {
  window.addEventListener(NUDGE_EVENT, fn);
  return () => window.removeEventListener(NUDGE_EVENT, fn);
}

/** For SignInSheet. Returns a function that stops listening. */
export function onSignInRequest(fn) {
  listener = fn;
  return () => { if (listener === fn) listener = null; };
}
