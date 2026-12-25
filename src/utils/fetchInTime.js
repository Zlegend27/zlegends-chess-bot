/* fetch, but never for good. On a weak phone signal a request can hang with
   no answer and no error, and whatever waited for it (a "Loading…", the next
   puzzle) waited too. Past the limit it fails like any dropped connection,
   so the caller's own fallback or "try again" takes over. The limit covers
   the whole answer, not just its start. */
const LIMIT_MS = 15000;

export function fetchInTime(url, options = {}, ms = LIMIT_MS) {
  const stop = new AbortController();
  setTimeout(() => stop.abort(), ms);
  const theirs = options.signal;
  if (theirs?.aborted) stop.abort();
  else theirs?.addEventListener("abort", () => stop.abort(), { once: true });
  return fetch(url, { ...options, signal: stop.signal });
}
