import { useMemo, useState } from "react";
import BotBubble from "./BotBubble";
import { loadMemory, pickMemoryLine } from "../utils/rankBotMemory";

/* The site's two guides, at the top of a page like a little tour: the same
   speech bubble Zlegend2700 had on Home (typed out, with an ✕), saying
   something about the page you're on. Zlegend2700 on Play, Game Review and
   the leaderboards; Sweetheart, whose corner it is, on Learn and Puzzles. A
   different line each visit; ✕ hides it on that page for the rest of the
   visit. */

const LINES = {
  play: [
    "Rank Bot's the one that learns you. The rest are here for when you need a breather.",
    "Pick your poison. Rank Bot if you want a real fight.",
    "Got a friend? 1v1. Got courage? Rank Bot.",
    "Chess Tactica's the 3D one. The pieces are alive in there. Don't ask.",
    "No-Look Chess is a full game with no board. Yes, really.",
  ],
  review: [
    "Paste a game and I'll grade every move. Even the ones you'd rather forget.",
    "Chess.com or Lichess, doesn't matter. Type your username and pick a game.",
    "Free reviews, every move, as many as you want. Just saying.",
    "Lost a game? Bring it here. We'll find the exact moment it went wrong.",
  ],
  leaderboard: [
    "Top of the board. Your name could be up here. Probably not yet, but could be.",
    "These people solve puzzles fast. Like, suspiciously fast.",
    "Think you can beat these scores? Puzzle Rush is one tap away.",
  ],
  puzzles: [
    "Sweetheart's waiting. Pick how you want to train.",
    "One puzzle a day keeps the blunders away.",
    "Puzzle Rank finds your level: solve one and your rating climbs.",
    "Feeling fast? Puzzle Rush is right there.",
  ],
  learn: [
    "Wanna learn something?",
    "New to chess? How to play is a few short chapters, and you learn by doing. You've got this.",
    "The Opening Trainer teaches the ideas, not just the moves.",
    "Try the Blind Chess Trainer. It's harder than it looks.",
  ],
};
const SWEETHEART_PAGES = new Set(["puzzles", "learn"]);
const hiddenThisVisit = new Set();

export default function PageGuide({ page, className = "" }) {
  const line = useMemo(() => {
    /* On Play, half the time he brings up their last game with him instead. */
    const remembered = page === "play" && Math.random() < 0.5 ? pickMemoryLine(loadMemory()) : null;
    if (remembered) return remembered;
    const bank = LINES[page] ?? [];
    return bank[(Math.random() * bank.length) | 0] ?? null;
  }, [page]);
  const [hidden, setHidden] = useState(() => hiddenThisVisit.has(page));
  if (hidden || !line) return null;
  const sweetheart = SWEETHEART_PAGES.has(page);
  return (
    <BotBubble
      line={line}
      className={className}
      avatar={sweetheart ? <img src="/sweetheart-still.webp" alt="" width="52" height="40" className="h-10 w-auto shrink-0" /> : null}
      onDismiss={() => { hiddenThisVisit.add(page); setHidden(true); }}
    />
  );
}
