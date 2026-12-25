/* The line sent with a shared puzzle result. It says only what's true of
   every such result: a Rush can end before its clock does, so the length is
   the run's name ("a 3-minute Puzzle Rush"), not how long it took. */
export function dailyShareText(streak) {
  return "I solved today's chess puzzle" + (streak > 1 ? `, ${streak} days in a row` : "") + ". Can you?";
}

export function rushShareText(solved, seconds, race = false) {
  const run = seconds == null ? "Puzzle Rush with no clock" : `a ${seconds / 60}-minute Puzzle Rush`;
  return `I solved ${solved} chess puzzle${solved === 1 ? "" : "s"} in ${run}. ${race ? "Race me on the same ones?" : "Can you beat that?"}`;
}
