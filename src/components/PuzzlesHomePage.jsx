import { useEffect } from "react";
import LiveGameNote from "./LiveGameNote";
import StarField from "./StarField";
import PixelAvatar, { TPAL, TPIX } from "./PixelAvatar";
import { overlayOpen } from "../utils/routes";
import { getUiTheme } from "../utils/uiTheme";
import { currentStreak, nextDailyIn, utcDay } from "../utils/dailyStreak";
import PageGuide from "./PageGuide";
import { FINDINGS } from "../utils/chessReport";

/** The Puzzles tab. Sweetheart, whose corner this is, greets you in her
 *  speech bubble (PageGuide) instead of a title. Then the ways to train, in
 *  the Play page's cards: the Daily Puzzle (or, for a
 *  player with a chess report, today's training in its place), Puzzle Rank (rated,
 *  Chess.com-style), Puzzle Rush, Chess Tactica's rush in 3D, and any
 *  puzzles missed in those that are still to be solved. Below
 *  them, the leaderboards. */
const ICONS = {
  daily: "M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V10h14v10z",
  ranked: "M12 2 2 12l10 10 10-10L12 2z",
  misses: "M12 5V1L7 6l5 5V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z",
  rush: "M11 21h-1l1-7H7.5c-.58 0-.57-.32-.38-.66L13 3h1l-1 7h3.5c.49 0 .56.33.44.51C12.28 17.53 11 21 11 21z",
};

export default function PuzzlesHomePage({ onBack, onDaily, onRanked, onRush, onTactica, onLeaderboard, misses = 0, onMisses, puzzlesReady, dailySolved, dailyStreak, training = null, rankRating, rankLoading, sweetheart, onResumeGame = null }) {
  useEffect(() => {
    const onKeyDown = (e) => { if (e.key === "Escape" && !overlayOpen()) onBack(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onBack]);

  const T = getUiTheme(sweetheart);
  const streak = currentStreak(dailyStreak, utcDay());
  const modes = [
    training ? {
      id: "daily", name: "Your training", onClick: training.onClick, busy: training.loading, off: training.done, tick: training.done,
      desc: (training.loading ? "Getting your puzzles…" : training.done ? `Done. More in ${nextDailyIn()}.` : training.solved ? `${training.solved} of ${training.of} solved today.` : `Today's puzzles for ${FINDINGS[training.focus].fix}.`) + (streak > 1 ? ` ${streak} day streak.` : ""),
    } : { id: "daily", tick: dailySolved, name: "Daily Puzzle", desc: (dailySolved ? `Solved. The next one comes in ${nextDailyIn()}.` : "One puzzle a day, the same for everyone.") + (streak > 1 ? ` ${streak} day streak.` : ""), onClick: onDaily, needsPuzzles: true },
    { id: "ranked", name: "Puzzle Rank", desc: rankLoading ? "Finding a puzzle at your level…" : rankRating != null ? `Your puzzle rating: ${rankRating}` : "Start easy. Every solve makes the next one harder.", onClick: onRanked },
    { id: "rush", name: "Puzzle Rush", desc: "Solve as many as you can on the clock.", onClick: onRush },
    { id: "tactica", name: "Puzzle Rush Tactica", desc: "A puzzle rush in the 3D bin.", onClick: onTactica },
    ...(misses ? [{ id: "misses", name: "Practice your misses", desc: misses === 1 ? "One puzzle that got away." : `${misses} puzzles that got away.`, onClick: onMisses }] : []),
  ];

  return (
    <div className="root hub">
      <StarField sweetheart={sweetheart} />
      <div className="relative z-10 flex w-full max-w-md flex-col items-center gap-3 md:max-w-4xl">
        <h1 className="sr-only">Puzzles</h1>
        <PageGuide page="puzzles" />
        {onResumeGame && <LiveGameNote onResume={onResumeGame} sweetheart={sweetheart} />}

        <div className="hubList">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={m.onClick}
              disabled={m.busy || m.off || (m.needsPuzzles && !puzzlesReady) || (m.id === "ranked" && rankLoading)}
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
              {m.tick && <span className={"shrink-0 text-xl font-bold " + T.interactiveText} aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>

        <button type="button" className="btn ghost w-full md:w-auto md:min-w-64" onClick={onLeaderboard}>Leaderboards</button>
        {!puzzlesReady && <p className={"m-0 text-center text-xs " + T.dimText} role="status">Loading puzzles…</p>}
      </div>
    </div>
  );
}
