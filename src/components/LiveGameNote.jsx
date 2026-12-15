import { getUiTheme } from "../utils/uiTheme";

/** On a page that starts something on the board (a puzzle, Rush, Watch
 *  Bots, an opening, a saved game) while a game against the bot is going:
 *  starting here ends that game, so say so and offer the way back to it.
 *  Those pages used to end it without a word. */
export default function LiveGameNote({ onResume, sweetheart, className = "" }) {
  const T = getUiTheme(sweetheart);
  return (
    <div className={`flex items-center justify-between gap-3 ${className}`} role="note">
      <p className={"m-0 text-xs leading-snug " + T.accentText}>You have a game in progress. Starting something here will end it.</p>
      <button type="button" className="btn gold" style={{ flex: "none" }} onClick={onResume}>Resume</button>
    </div>
  );
}
