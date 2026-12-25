import { lazy, Suspense, useMemo, useState } from "react";
import { useInstallOffered } from "../utils/install";
import { PUBLISHED_GUIDES } from "../data/guides";
import StarField from "./StarField";
import SocialBanner from "./SocialBanner";
import { getUiTheme } from "../utils/uiTheme";
import { SUPPORT_URL } from "../utils/links";
import HomeBoardButton from "./HomeBoardButton";
import { loadSetting, saveSetting } from "../utils/storage";


/* Below the buttons, so it loads after the first page instead of with it. */
const YouTubeTv = lazy(() => import("./YouTubeTv"));

/* Game Review is always on Home: it's a main feature, and on Chess.com
   reviews are paid, so it's the thing to point at. */
const REVIEW_ICON = "M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z";

/** The front door: one big way straight into a game
 *  against Rank Bot (drawn on the board itself, so it feels like sitting
 *  down at it), Game Review, then the TV. Half of first visits used to
 *  leave Home without doing anything, so the first screen is one action,
 *  not a menu: the menu (AppNav.jsx) covers the full tour. Everything above
 *  the socials should fit on a phone screen. */
export default function HomePage({ onNavigate, onEnter, onPlay, onQuickPlay, hasLiveGame, sweetheart, boardColors, pieceImgSrc, onGetApp }) {
  const installable = useInstallOffered();
  /* "New here?": what the site is, for anyone arriving for the first time
     (and for search engines, which get the same words in the page's HTML).
     Stays until hidden. */
  /* The Chess.com name last looked up, ready to go again. */
  const [reviewName, setReviewName] = useState(() => loadSetting("reviewUser_chesscom", "") || "");
  const [newcomerHidden, setNewcomerHidden] = useState(() => !!loadSetting("newcomerHidden", false));
  const hideNewcomer = () => { setNewcomerHidden(true); saveSetting("newcomerHidden", true); };

  const T = useMemo(() => getUiTheme(sweetheart), [sweetheart]);
  const card = `flex w-full items-center gap-4 rounded-2xl border ${T.cardBorder} ${T.panelBg} p-3 text-left backdrop-blur-sm transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 ${T.ring}`;

  return (
    <div className="root hub">
      <StarField sweetheart={sweetheart} />
      {/* On a phone everything stacks. On a laptop or wider, the buttons
          sit on the left and the TV beside them, instead of a phone-width
          column in the middle of an empty screen. */}
      <div className="relative z-10 flex w-full flex-col items-center lg:flex-row lg:items-start lg:justify-center lg:gap-12">
      <div className="flex w-full max-w-md flex-col items-center">

      <div className="relative z-10 flex w-full max-w-md flex-col gap-3">
        {/* The board itself is the button: one tap and you're in the game. */}
        <HomeBoardButton boardColors={boardColors} pieceImgSrc={pieceImgSrc} hasLiveGame={hasLiveGame} onClick={onQuickPlay ?? onPlay} sweetheart={sweetheart} />
        <button type="button" onClick={onPlay} className={`-mt-1 self-center border-0 bg-transparent py-2 text-sm font-bold underline-offset-4 hover:underline ${T.interactiveText} focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}>
          Play Sumthin Else
        </button>

        {/* Game Review starts right here: type a Chess.com username and the
            review page opens with that player's games (it remembers the
            name, and the Chess.com tab, for the search). */}
        <form className={`${card} flex-col items-stretch gap-2 hover:translate-y-0`} onSubmit={(e) => {
          e.preventDefault();
          const name = reviewName.trim();
          if (name) { saveSetting("reviewUser_chesscom", name); saveSetting("reviewSource", "chesscom"); }
          onEnter("review");
        }}>
          <span className="flex items-center gap-3">
            <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${T.accentText}`} aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d={REVIEW_ICON} /></svg>
            </span>
            <span className="min-w-0">
              <label htmlFor="homeReviewName" className={"block text-sm font-bold " + T.ink}>Game Review</label>
              <span className={"mt-0.5 block text-xs leading-relaxed " + T.dimText}>Every move of your Chess.com games graded, free.</span>
            </span>
          </span>
          <span className="flex gap-2">
            <input id="homeReviewName" value={reviewName} onChange={(e) => setReviewName(e.target.value)} placeholder="Chess.com username"
              autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="search"
              className="modalInput" style={{ flex: 1, minWidth: 0 }} />
            <button type="submit" className="btn gold">Search</button>
          </span>
        </form>

        {!newcomerHidden && (
          <section aria-labelledby="newcomerTitle" className={`flex items-start gap-2 rounded-2xl border ${T.cardBorder} ${T.panelBg} py-2.5 pl-4 pr-1.5 backdrop-blur-sm`}>
            <p className={"m-0 flex-1 text-sm leading-snug " + T.dimText}>
              <strong id="newcomerTitle" className={"font-bold " + T.ink}>New here? </strong>
              Free chess: bots that play like real people at your level, puzzles, lessons and game reviews.
            </p>
            <button type="button" onClick={hideNewcomer} className={`min-h-11 shrink-0 rounded-lg border-0 bg-transparent px-2 text-xs font-bold ${T.dimText} focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}>
              Hide
            </button>
          </section>
        )}
      </div>

      </div>
      <div className="relative z-10 mt-4 lg:mt-3 lg:shrink-0">
        <Suspense fallback={<div className="h-[212px] sm:h-[350px]" aria-hidden="true" />}><YouTubeTv /></Suspense>
      </div>
      </div>

      <SocialBanner />

      {/* One quiet line: who made it, guides, support, and everything legal
          (terms, privacy, accessibility, licenses, source) behind one link.
          Then "More pages", folded: every deeper page as a plain link. The
          header and bottom bar already link the main sections; these are
          for search engines (links in a folded section still count, and
          the app's own buttons can't be followed) and for anyone looking. */}
      <footer className={"homeFooter mt-1 text-center text-xs " + T.dimText}>
        <div>
          {[
            ["Built by Zlegend27", "https://www.youtube.com/@Zlegend27", true],
            ...(PUBLISHED_GUIDES.length > 0 || import.meta.env.DEV ? [["Guides", "/guides", false]] : []),
            ["Support", SUPPORT_URL, true],
            ["Legal", "/terms", false],
          ].map(([label, href, external], i) => (
            <span key={label}>
              {i > 0 && <span aria-hidden="true"> · </span>}
              <a href={href} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{label}</a>
            </span>
          ))}
          {installable && onGetApp && (
            <span>
              <span aria-hidden="true"> · </span>
              <button type="button" className="homeGetApp" onClick={onGetApp}>Get the app</button>
            </span>
          )}
        </div>
        <details className="homeMore">
          <summary>More pages</summary>
          <nav aria-label="All pages">
            {[["Puzzle Rank", "/ranked"], ["Puzzle Rush", "/rush"], ["Daily puzzle", "/daily"], ["Openings", "/openings"],
              ["Blind Chess Trainer", "/blind"], ["Watch Bots", "/watch"], ["Chess Tactica", "/tactica"], ["Play 1v1", "/lobby"]].map(([label, href]) => (
              <a key={href} href={href} onClick={(e) => { if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && onNavigate) { e.preventDefault(); onNavigate(href); } }}>{label}</a>
            ))}
          </nav>
          {/* Chess.com asks everyone who uses its public data to say this.
              Game Review shows it unfolded, where that data is used. */}
          <div className="mt-1">Not affiliated with Chess.com or Lichess.</div>
        </details>
      </footer>
    </div>
  );
}
