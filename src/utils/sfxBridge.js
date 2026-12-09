/* The site's sound effects live in App's audio engine (useMusic). Pages that
   aren't handed it, like the lesson and 1v1 boards, play a sound through
   here instead. App registers the engine once; with none registered (tests,
   or before App mounts) a sound is simply skipped. */
let player = null;

export function registerSfx(audio) { player = audio; }

export function playSfx(name) {
  try { player?.[name]?.(); } catch { /* audio unavailable */ }
}
