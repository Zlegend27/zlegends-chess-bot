/* Holds the chess report while a board is in play. On its own so App.jsx can
   set it without loading the report. */
let paused = false;
let waiting = [];
export function pauseReport(on) {
  paused = on;
  if (on) return;
  const go = waiting;
  waiting = [];
  go.forEach((f) => f());
}
export const untilResumed = () => (paused ? new Promise((r) => { waiting.push(r); }) : Promise.resolve());
