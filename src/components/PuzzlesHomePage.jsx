import { useEffect } from "react";
import LiveGameNote from "./LiveGameNote";
import StarField from "./StarField";
import PixelAvatar, { TPAL, TPIX } from "./PixelAvatar";
import { overlayOpen } from "../utils/routes";
import { getUiTheme } from "../utils/uiTheme";
import { currentStreak, utcDay } from "../utils/dailyStreak";
import PageGuide from "./PageGuide";

/** The Puzzles tab. Sweetheart, whose corner this is, greets you in her
 *  speech bubble (PageGuide) instead of a title. Then the three ways to
 *  train, in the Play page's rows: Puzzle Rank (rated, Chess.com-style),
 *  Puzzle Rush, and Chess Tactica's rush in 3D. Below them the Daily Puzzle
 *  as a calendar page (no card around it), then the leaderboards. */
const ICONS = {
  ranked: "M12 2 2 12l10 10 10-10L12 2z",
  rush: "M11 21h-1l1-7H7.5c-.58 0-.57-.32-.38-.66L13 3h1l-1 7h3.5c.49 0 .56.33.44.51C12.28 17.53 11 21 11 21z",
};

export default function PuzzlesHomePage({ onBack, onDaily, onRanked, onRush, onTactica, onLeaderboard, puzzlesReady, dailySolved, dailyStreak, rankRating, rankLoading, sweetheart, onResumeGame = null }) {
  useEffect(() => {
    const onKeyDown = (e) => { if (e.key === "Escape" && !overlayOpen()) onBack(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onBack]);

  const T = getUiTheme(sweetheart);
  const streak = currentStreak(dailyStreak, utcDay());
  const modes = [
    { id: "ranked", name: "Puzzle Rank", desc: rankLoading ? "Finding a puzzle at your level…" : rankRating != null ? `Your puzzle rating: ${rankRating}` : "Start easy and climb. Fast solves earn more.", onClick: onRanked },
    { id: "rush", name: "Puzzle Rush", desc: "Solve as many as you can on the clock.", onClick: onRush, needsPuzzles: true },
    { id: "tactica", name: "Chess Tactica Rush", desc: "A puzzle rush in the 3D bin.", onClick: onTactica },
  ];

  return (
    <div className="root hub">
      <StarField sweetheart={sweetheart} />
      <div className="relative z-10 flex w-full max-w-md flex-col gap-3">
        <h1 className="sr-only">Puzzles</h1>
        <PageGuide page="puzzles" />
        {onResumeGame && <LiveGameNote onResume={onResumeGame} sweetheart={sweetheart} />}

        <div className="flex flex-col gap-3">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={m.onClick}
              disabled={(m.needsPuzzles && !puzzlesReady) || (m.id === "ranked" && rankLoading)}
              aria-busy={m.id === "ranked" && rankLoading ? true : undefined}
              className={`flex h-[76px] w-full items-center gap-3 rounded-2xl border ${T.cardBorder} ${T.panelBg} px-4 text-left backdrop-blur-sm transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 ${T.ring} disabled:cursor-default disabled:opacity-60`}
            >
              {m.id === "tactica" ? (
                <PixelAvatar rows={TPIX} pal={TPAL} size={40} />
              ) : (
                <span className={`flex size-10 shrink-0 items-center justify-center ${T.accentText}`} aria-hidden="true">
                  <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor"><path d={ICONS[m.id]} /></svg>
                </span>
              )}
              <span className="flex flex-1 flex-col">
                <span className={"text-base font-bold " + T.ink}>{m.name}</span>
                {m.desc && <span className={"mt-0.5 text-xs leading-relaxed " + T.dimText}>{m.desc}</span>}
              </span>
            </button>
          ))}
        </div>

        {/* The Daily Puzzle: a calendar page with its name on it. */}
        <button type="button" onClick={onDaily} disabled={!puzzlesReady}
          aria-label={`Daily puzzle${dailySolved ? ", solved today" : ""}${streak > 1 ? `, ${streak} day streak` : ""}`}
          className={`dailyCal mt-2 self-center border-0 bg-transparent p-1 transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 ${T.ring} rounded-xl disabled:opacity-60`}>
          <span className="dailyCalPage" aria-hidden="true">
            <span className="dailyCalRings"><i /><i /></span>
            <span className="dailyCalTop" />
            <span className="dailyCalWords">Daily<br />puzzle</span>
            {dailySolved && <span className="dailyCalDone">✓</span>}
          </span>
          {streak > 1 && <span className={"mt-1 block text-center text-xs font-bold " + T.accentText} aria-hidden="true">{streak} day streak</span>}
        </button>

        <button type="button" className="btn ghost" style={{ width: "100%" }} onClick={onLeaderboard}>Leaderboards</button>
        {!puzzlesReady && <p className={"m-0 text-center text-xs " + T.dimText} role="status">Loading puzzles…</p>}
      </div>
    </div>
  );
}
