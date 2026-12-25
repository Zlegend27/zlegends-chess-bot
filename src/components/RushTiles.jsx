/** Every puzzle of a finished Rush, in order: solved or missed, its rating
 *  and how long it took. Tapping one opens it (`onOpen` gets the log entry).
 *  Shared by the site's results and Tactica's. `log`: [{ puzzle, ok,
 *  seconds }]; `done`: ids of misses solved since. */
export default function RushTiles({ log, done = [], onOpen }) {
  return (
    <div className="rushTiles">
      {log.map(({ puzzle, ok, seconds }, i) => {
        const fixed = !ok && done.includes(puzzle.id);
        return (
          <button key={puzzle.id + "-" + i} type="button" className={"rushTile " + (ok ? "ok" : fixed ? "miss fixed" : "miss")} onClick={() => onOpen(log[i])}
            aria-label={`Puzzle ${i + 1}, rated ${puzzle.rating}, ${ok ? "solved" : "missed"} in ${Math.round(seconds)} seconds${fixed ? ", solved since" : ""}. Look at it again`}>
            <span className="rushTileMark" aria-hidden="true">{ok || fixed ? "✓" : "✗"}</span>
            <b>{puzzle.rating}</b>
            <small>{Math.round(seconds)}s</small>
          </button>
        );
      })}
    </div>
  );
}
