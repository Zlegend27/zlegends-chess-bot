/* Consecutive days with the Daily Puzzle solved. Days are UTC to match
   dailyPuzzle in App.jsx, so the streak turns over with the puzzle itself. */
export const utcDay = (date = new Date()) =>
  Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86400000);

/** How long until the next Daily Puzzle: it changes at midnight UTC, which
 *  is often not the player's own midnight, so "tomorrow" could be wrong. */
export function nextDailyIn(now = Date.now()) {
  const minutes = Math.ceil((86400000 - (now % 86400000)) / 60000);
  const [n, unit] = minutes >= 60 ? [Math.round(minutes / 60), "hour"] : [minutes, "minute"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

/** The saved streak after solving today. Solving twice in a day is harmless. */
export function nextStreak(saved, today) {
  if (saved?.day === today) return saved;
  return { day: today, count: saved?.day === today - 1 ? saved.count + 1 : 1 };
}

/** What to show: yesterday's solve still counts, since today isn't over. */
export function currentStreak(saved, today) {
  return saved && saved.day >= today - 1 ? saved.count : 0;
}
