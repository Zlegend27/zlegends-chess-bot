import { useEffect } from "react";
import StarField from "./StarField";
import PixelAvatar, { TPAL, TPIX } from "./PixelAvatar";
import { overlayOpen } from "../utils/routes";
import { getUiTheme } from "../utils/uiTheme";
import PageGuide from "./PageGuide";

/** The Puzzles tab: four ways to train, in the same rows as the Play page,
 *  with the leaderboards underneath. Sweetheart, whose corner this is,
 *  greets you in her speech bubble (PageGuide) instead of a title. Chess
 *  Tactica's option opens its puzzle mode (Puzzle Rush Tactica) directly. */
const ICONS = {
  daily: "M19 4h-1V2h-2v2H8V2H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V9h14v11z",
  ranked: "M12 2 2 12l10 10 10-10L12 2z",
  rush: "M11 21h-1l1-7H7.5c-.58 0-.57-.32-.38-.66L13 3h1l-1 7h3.5c.49 0 .56.33.44.51C12.28 17.53 11 21 11 21z",
};

export default function PuzzlesHomePage({ onBack, onDaily, onRanked, onRush, onTactica, onLeaderboard, puzzlesReady, dailySolved, sweetheart }) {
  useEffect(() => {
    const onKeyDown = (e) => { if (e.key === "Escape" && !overlayOpen()) onBack(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onBack]);

  const T = getUiTheme(sweetheart);
  const modes = [
    { id: "daily", name: "Daily puzzle", desc: dailySolved ? "Solved today ✓" : "One new puzzle every day", onClick: onDaily, needsPuzzles: true },
    { id: "ranked", name: "Ranked puzzles", desc: "Pick your level, from beginner up", onClick: onRanked, needsPuzzles: true },
    { id: "rush", name: "Puzzle Rush", desc: "Solve as many as you can on the clock", onClick: onRush, needsPuzzles: true },
    { id: "tactica", name: "Chess Tactica", desc: "A puzzle rush in the 3D bin", onClick: onTactica },
  ];

  return (
    <div className="root">
      <StarField sweetheart={sweetheart} />
      <div className="relative z-10 flex w-full max-w-md flex-col gap-3">
        <h1 className="sr-only">Puzzles</h1>
        <PageGuide page="puzzles" />

        <div className="flex flex-col gap-3">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={m.onClick}
              disabled={m.needsPuzzles && !puzzlesReady}
              className={`flex h-[76px] w-full items-center gap-3 rounded-2xl border ${T.cardBorder} ${T.panelBg} px-4 text-left backdrop-blur-sm transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 ${T.ring} disabled:cursor-default disabled:opacity-50`}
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

        <button type="button" className="btn ghost" style={{ width: "100%" }} onClick={onLeaderboard}>Leaderboards</button>
        {!puzzlesReady && <p className={"m-0 text-center text-xs " + T.dimText} role="status">Loading puzzles…</p>}
      </div>
    </div>
  );
}
