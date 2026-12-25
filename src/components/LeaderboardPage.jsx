import { useEffect, useState } from "react";
import PageGuide from "./PageGuide";
import StarField from "./StarField";
import BackLink from "./BackLink";
import { PERIODS, periodStart, fetchLeaderboard, fetchRunLeaderboard, fetchWall, LOAD_FAILED, TACTICA_RUSH_SECONDS } from "../utils/leaderboard";
import { DEFAULT_RUSH_SECONDS, RUSH_DURATIONS } from "../utils/rushDurations";
import { getUiTheme } from "../utils/uiTheme";
import { overlayOpen } from "../utils/routes";

const getRankAccent = (sweetheart) => ({
  1: { text: sweetheart ? "text-sh-lgold" : "text-yellow", medal: "🥇" },
  2: { text: sweetheart ? "text-sh-link-dim" : "text-liliac", medal: "🥈" },
  3: { text: sweetheart ? "text-[#8A5A2B]" : "text-[#E0A968]", medal: "🥉" },
});

const BOARDS = [
  { id: "rush", label: "Puzzle Rush" },
  { id: "tactica", label: "Puzzle Rush Tactica" },
  { id: "run", label: "Chess Run" },
  { id: "wall", label: "Beat Rank Bot" },
];

/** The leaderboards (Puzzle Rush, Puzzle Rush Tactica, which is always
 *  three minutes, and Chess Run; named as the game names them) and Rank
 *  Bot's Wall of Fame, as its own page rather than a modal -- every
 *  "View Leaderboard" trigger in the app should navigate here (see
 *  App.jsx's openLeaderboard) instead of opening an overlay, so this is
 *  the one place that pattern lives. Self-contained: owns its own
 *  duration/rows state rather than lifting it into App.jsx.
 *
 *  Rebuilt on Tailwind utility classes (matching HomePage.jsx/
 *  AppNav.jsx) instead of the raw inline `style={{...}}` this page
 *  started with -- .rows/.btn/.pv are the older hand-CSS pattern used
 *  elsewhere for modals, which this page isn't. */
export default function LeaderboardPage({ initialDuration = DEFAULT_RUSH_SECONDS, initialBoard = "rush", onBack, onWatch, sweetheart }) {
  const [board, setBoard] = useState(initialBoard);
  const [duration, setDuration] = useState(initialDuration);
  const [period, setPeriod] = useState("all");
  const [rows, setRows] = useState(null);
  /* Bumped by "Try again" to fetch the same board once more. */
  const [attempt, setAttempt] = useState(0);
  const T = getUiTheme(sweetheart);
  const RANK_ACCENT = getRankAccent(sweetheart);

  useEffect(() => {
    setRows(null);
    let current = true;
    (board === "wall" ? fetchWall() : board === "run" ? fetchRunLeaderboard(10, periodStart(period)) : fetchLeaderboard(board === "tactica" ? TACTICA_RUSH_SECONDS : duration, 10, board, periodStart(period))).then((r) => { if (current) setRows(r); });
    return () => { current = false; };
  }, [duration, board, period, attempt]);

  useEffect(() => {
    const onKeyDown = (e) => { if (e.key === "Escape" && !overlayOpen()) onBack(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onBack]);

  return (
    <div className="root hub">
      <StarField sweetheart={sweetheart} />

      <div className="flex w-full max-w-md flex-col">
        <BackLink onClick={onBack} sweetheart={sweetheart} className="mb-2" />
      </div>
      <PageGuide page="leaderboard" className="mb-3" />

      <h1 className="pageTitle w-full max-w-md">Leaderboards</h1>

      <div className="mt-3 flex w-full max-w-md flex-wrap gap-2" role="group" aria-label="Which leaderboard">
        {BOARDS.map((b) => (
          <button key={b.id} className={"btn" + (board === b.id ? "" : " ghost")} aria-pressed={board === b.id}
            onClick={() => setBoard(b.id)}>{b.label}</button>
        ))}
      </div>

      {board === "rush" && <div className="mt-3 flex w-full max-w-md gap-2">
        {/* No Timer isn't a leaderboard category (unlimited time makes
           "most solved" meaningless as a comparison, and those runs are
           never submitted) -- filtered out here rather than duplicating
           RUSH_DURATIONS without it. */}
        {RUSH_DURATIONS.filter(d => d.seconds != null).map(d => (
          <button key={d.seconds} className={"btn" + (duration === d.seconds ? "" : " ghost")}
            onClick={() => setDuration(d.seconds)}>{d.label}</button>
        ))}
      </div>}

      {board === "wall" ? <p className={"mb-0 mt-4 w-full max-w-md text-sm font-bold " + T.ink}>Wall of Fame: they beat him with no Undo and no hints.</p>
        : <div className="speedPick mt-3 w-full max-w-md" role="radiogroup" aria-label="Scores from">
        {PERIODS.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={period === p.id} className={"speedOption" + (period === p.id ? " on" : "")} onClick={() => setPeriod(p.id)}>{p.label}</button>
        ))}
      </div>}

      <div className={`mt-4 w-full max-w-md overflow-hidden rounded-2xl border ${T.cardBorder} ${T.panelBg} backdrop-blur-sm`}>
        {rows === null ? (
          <div className={"px-4 py-6 text-center text-sm " + T.dimText}>Loading…</div>
        ) : rows === LOAD_FAILED ? (
          <div role="alert" className="flex flex-col items-center gap-2 px-4 py-8 text-center">
            <p className={"m-0 text-sm " + T.ink}>Couldn&apos;t load the scores.</p>
            <p className={"m-0 text-xs " + T.dimText}>Check your connection, then try again.</p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className={`mt-1 min-h-11 rounded-lg border ${T.cardBorder} bg-transparent px-4 text-sm font-bold ${T.ink} focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}>
              Try again
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
            <svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor" className={T.mutedIcon} aria-hidden="true">
              <path d="M7 4V2h10v2h4v3c0 2.21-1.79 4-4 4h-.08A6.007 6.007 0 0 1 13 15.92V18h3v2H8v-2h3v-2.08A6.007 6.007 0 0 1 7.08 9H7c-2.21 0-4-1.79-4-4V4h4zm-2 2v1c0 1.1.9 2 2 2V6H5zm12 0v3c1.1 0 2-.9 2-2V6h-2z" />
            </svg>
            <p className={"text-sm " + T.dimText}>{board === "wall" ? "Nobody's up here yet. He's very smug about it." : period === "day" ? "No scores yet today. Be the first!" : period === "week" ? "No scores yet this week. Be the first!" : "No scores yet here. Be the first!"}</p>
          </div>
        ) : board === "wall" ? (
          <div className={"divide-y " + T.divide}>
            {rows.map((row) => (
              <button key={row.created_at} type="button" onClick={() => onWatch(row)} className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 border-0 bg-transparent px-4 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset ${T.ring}`}>
                <span className="min-w-0">
                  <span className={"block truncate text-sm font-bold " + T.ink}>{row.display_name || "Anonymous"}{row.wins > 1 ? ` ×${row.wins}` : ""}</span>
                  <span className={"block text-xs " + T.dimText}>{Math.ceil(row.moves.length / 2)} moves, {new Date(row.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</span>
                </span>
                <span className={"shrink-0 text-sm font-bold " + T.interactiveText}>Watch</span>
              </button>
            ))}
          </div>
        ) : (
          <div className={"divide-y " + T.divide}>
            {rows.map((row, i) => {
              const rank = i + 1;
              const accent = RANK_ACCENT[rank];
              return (
                <div key={i} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className={`flex items-center gap-2 text-sm ${accent ? `font-bold ${accent.text}` : T.ink}`}>
                    <span className="w-6 text-right tabular-nums">{accent ? accent.medal : `#${rank}`}</span>
                    {row.display_name || "Anonymous"}
                  </span>
                  <span className="flex items-baseline gap-2">
                    {board === "run" && (
                      <span className={"text-xs " + T.dimText}>
                        {row.won ? "all 40 floors" : `floor ${row.floor}`}{row.hard ? " · hard" : ""}
                      </span>
                    )}
                    <b className={accent ? accent.text : T.ink}>{row.solved}</b>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
}
