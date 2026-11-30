import { lazy, Suspense, useMemo, useState } from "react";
import { PUBLISHED_GUIDES } from "../data/guides";
import StarField from "./StarField";
import SocialBanner from "./SocialBanner";
import BotBubble from "./BotBubble";
import { pickWelcomeLine } from "../utils/botLines";
import { getUiTheme } from "../utils/uiTheme";
import { SUPPORT_URL } from "../utils/links";
import MiniBoard from "./MiniBoard";
import { loadSetting, saveSetting } from "../utils/storage";

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/* Below the buttons, so it loads after the first page instead of with it. */
const YouTubeTv = lazy(() => import("./YouTubeTv"));

/* Game Review is always on Home: it's a main feature, and on Chess.com
   reviews are paid, so it's the thing to point at. */
const REVIEW_ICON = "M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z";

/** The front door: the mascot's greeting, one big way straight into a game
 *  against Rank Bot (drawn on the board itself, so it feels like sitting
 *  down at it), Game Review, then the TV. Half of first visits used to
 *  leave Home without doing anything, so the first screen is one action,
 *  not a menu: the menu (AppNav.jsx) covers the full tour. Everything above
 *  the socials should fit on a phone screen. */
export default function HomePage({ onEnter, onPlay, onQuickPlay, hasLiveGame, firstVisit, rankElo, rankGames, sweetheart, boardColors, pieceImgSrc }) {
  /* Picked once per mount so it doesn't reroll mid-typewriter. */
  const [dismissed, setDismissed] = useState(false);
  /* "New here?": what the site is, for anyone arriving for the first time
     (and for search engines, which get the same words in the page's HTML).
     Stays until hidden. */
  const [newcomerHidden, setNewcomerHidden] = useState(() => !!loadSetting("newcomerHidden", false));
  const hideNewcomer = () => { setNewcomerHidden(true); saveSetting("newcomerHidden", true); };
  const welcomeLine = useMemo(
    () => pickWelcomeLine({ firstVisit, rankElo, games: rankGames }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const T = useMemo(() => getUiTheme(sweetheart), [sweetheart]);
  const card = `flex w-full items-center gap-4 rounded-2xl border ${T.cardBorder} ${T.panelBg} p-3 text-left backdrop-blur-sm transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 ${T.ring}`;

  return (
    <div className="root">
      <StarField sweetheart={sweetheart} />
      {/* On a phone everything stacks. On a laptop or wider, the buttons
          sit on the left and the TV beside them, instead of a phone-width
          column in the middle of an empty screen. */}
      <div className="relative z-10 flex w-full flex-col items-center lg:flex-row lg:items-start lg:justify-center lg:gap-12">
      <div className="flex w-full max-w-md flex-col items-center">
      {!dismissed && <BotBubble line={welcomeLine} onDismiss={() => setDismissed(true)} />}

      <div className="relative z-10 mt-3 flex w-full max-w-md flex-col gap-3">
        {/* The whole board is the button: one tap and you're in the game. */}
        <button type="button" onClick={onQuickPlay ?? onPlay}
          className={`group relative block h-[232px] w-full rounded-2xl border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}>
          {/* The board, tilted as if you'd just sat down at it, White (you) nearest. */}
          <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1 transition-transform duration-500 group-hover:scale-[1.03]"
            style={{ transform: "translateX(-50%) perspective(560px) rotateX(48deg)", transformOrigin: "50% 0", filter: "drop-shadow(0 10px 18px rgba(0,0,0,0.5))" }}>
            <MiniBoard fen={START_FEN} colors={boardColors} pieceImgSrc={pieceImgSrc} size={228} flipped={false} label="" />
          </span>
          {/* The words sit on the empty middle of the board. */}
          <span className="pointer-events-none absolute inset-x-0 top-[34%] flex flex-col items-center gap-1 px-4 text-center">
            <span className="block text-2xl tracking-wide"
              style={{ fontFamily: "var(--font-display)", color: "var(--yellow)", fontStyle: "italic", textShadow: "0 2px 0 #000, 0 0 14px rgba(0,0,0,0.9)" }}>
              {hasLiveGame ? "RESUME GAME" : "PLAY RANK BOT"}
            </span>
            <span className="block text-xs font-bold" style={{ color: "var(--white)", textShadow: "0 1px 2px #000, 0 0 10px rgba(0,0,0,0.95)" }}>
              {hasLiveGame ? "Your game is waiting." : "He finds your level, then plays one step above it."}
            </span>
          </span>
        </button>
        <button type="button" onClick={onPlay} className={`-mt-1 self-center border-0 bg-transparent py-2 text-sm font-bold underline-offset-4 hover:underline ${T.interactiveText} focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}>
          Play Sumthin Else
        </button>

        <button type="button" className={card} onClick={() => onEnter("review")}>
          <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${T.accentText}`} aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d={REVIEW_ICON} /></svg>
          </span>
          <span className="min-w-0">
            <span className={"block text-sm font-bold " + T.ink}>Game Review</span>
            <span className={"mt-1 block text-xs leading-relaxed " + T.dimText}>Paste any game, even one from Chess.com or Lichess, and see every move graded.</span>
          </span>
        </button>

        {!newcomerHidden && (
          <section aria-labelledby="newcomerTitle" className={`rounded-2xl border ${T.cardBorder} ${T.panelBg} p-4 backdrop-blur-sm`}>
            <div className="flex items-start justify-between gap-3">
              <h2 id="newcomerTitle" className={"m-0 text-base font-bold " + T.ink}>New here?</h2>
              <button type="button" onClick={hideNewcomer} className={`-mt-1 -mr-1 min-h-11 rounded-lg border-0 bg-transparent px-2 text-xs font-bold ${T.dimText} focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}>
                Hide
              </button>
            </div>
            <p className={"m-0 mt-1 text-sm leading-relaxed " + T.dimText}>
              Zlegend2700 is free chess: bots that play like real people at your level, puzzles, lessons, and free reviews of your games.
            </p>
          </section>
        )}
      </div>

      </div>
      <div className="relative z-10 mt-6 lg:mt-3 lg:shrink-0">
        <Suspense fallback={<div style={{ height: 300 }} aria-hidden="true" />}><YouTubeTv /></Suspense>
      </div>
      </div>

      <SocialBanner />

      {/* One line: who made it, how to support it, and everything legal
          (terms, privacy, accessibility, licenses and source code) behind
          one link to the legal pages. */}
      <footer className={"mt-3 text-center text-xs " + T.dimText}>
        {[
          ["Built by Zlegend27", "https://www.youtube.com/@Zlegend27", true],
          ...(PUBLISHED_GUIDES.length > 0 || import.meta.env.DEV ? [["Guides", "/guides", false]] : []),
          ["Support the site", SUPPORT_URL, true],
          ["Legal & source", "/terms", false],
        ].map(([label, href, external], i) => (
          <span key={label}>
            {i > 0 && " · "}
            <a href={href} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})} className={(sweetheart ? "text-sh-lteal" : "text-cyan") + " inline-block py-2 hover:underline"}>{label}</a>
          </span>
        ))}
      </footer>
    </div>
  );
}
