import { useEffect, useState } from "react";
import { fetchSavedReviews, removeSavedReview } from "../utils/savedReviews";

const OUTCOME = { win: "Won", loss: "Lost", draw: "Draw" };
export const SITE_NAMES = { chesscom: "Chess.com", lichess: "Lichess", zlegend: "Zlegend2700", pasted: "Pasted" };
const PAGE = 20;

const day = (iso) => {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
};

/** One saved game: opponent, accuracy, where and when it was played, and how
 *  it went. Shared by the profile and Game Review. `onRemove` adds a remove
 *  button, which asks for a second tap. */
export function SavedGameRow({ game, disabled, onOpen, onRemove, T }) {
  const [sure, setSure] = useState(false);
  const meta = [SITE_NAMES[game.site], day(game.played_at || game.created_at)].filter(Boolean).join(" · ");
  return (
    <div className="recentRow" style={{ padding: 0 }}>
      <button
        type="button" disabled={disabled} onClick={() => onOpen(game.id)}
        className={`flex min-h-[56px] min-w-0 flex-1 cursor-pointer items-center justify-between gap-2.5 border-0 bg-transparent p-0 text-left font-[inherit] ${T.ink} focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}
      >
        <span className="flex min-w-0 flex-col">
          <span className="truncate"><b>vs {game.opponent}</b>{game.accuracy != null && <span className="recentMeta"> · {game.accuracy}% accuracy</span>}</span>
          <span className={"truncate text-xs " + T.dimText}>{meta}</span>
        </span>
        {game.outcome && <span className={"recentOutcome " + game.outcome}>{OUTCOME[game.outcome]}</span>}
      </button>
      {onRemove && (
        <button
          type="button" onClick={() => { if (sure) onRemove(game.id); setSure(!sure); }} onBlur={() => setSure(false)}
          aria-label={sure ? `Remove the game against ${game.opponent} for good` : `Remove the game against ${game.opponent}`}
          className={`min-h-11 min-w-11 cursor-pointer border-0 bg-transparent text-sm font-bold ${sure ? "" : T.dimText}`} style={sure ? { color: "var(--magenta)" } : undefined}
        >
          {sure ? "Remove?" : "✕"}
        </button>
      )}
    </div>
  );
}

/** Every game kept on the account, wherever it was played, newest first.
 *  A game gets here when it's reviewed (hooks/useSavedReview). Signed out,
 *  there's no account to keep them on yet. */
export default function SavedGames({ userId, onOpen, onSignIn, T }) {
  const [games, setGames] = useState(null); // null while loading
  const [error, setError] = useState(null);
  const [site, setSite] = useState("all");
  const [shown, setShown] = useState(PAGE);
  const [opening, setOpening] = useState(false);

  const load = () => {
    setError(null);
    fetchSavedReviews().then((r) => { if (r.error) setError(r.error); else setGames(r.reviews); });
  };
  useEffect(() => { setGames(null); if (userId) load(); }, [userId]);

  const open = async (id) => {
    setOpening(true);
    setError(null);
    const r = await onOpen(id);
    setOpening(false);
    if (!r.ok) setError("Couldn't open that game. Try again in a moment.");
  };
  const remove = async (id) => {
    if (await removeSavedReview(id)) setGames((list) => list.filter((g) => g.id !== id));
    else setError("Couldn't remove that game. Try again in a moment.");
  };

  if (!userId) {
    return (
      <div className="flex flex-col gap-3">
        <p className={"m-0 text-sm leading-relaxed " + T.ink}>Log in and the games you review are kept here, from Chess.com, Lichess and your games against the bots.</p>
        <button type="button" className="btn gold" onClick={onSignIn}>Log in</button>
      </div>
    );
  }
  const sites = Object.keys(SITE_NAMES).filter((id) => games?.some((g) => g.site === id));
  /* The last game of the chosen site may just have been removed. */
  const picked = sites.includes(site) ? site : "all";
  const list = (games ?? []).filter((g) => picked === "all" || g.site === picked);
  return (
    <>
      {sites.length > 1 && (
        <div className="statTabs" role="group" aria-label="Show games from">
          {["all", ...sites].map((id) => (
            <button key={id} type="button" aria-pressed={picked === id} onClick={() => { setSite(id); setShown(PAGE); }}>{id === "all" ? "All" : SITE_NAMES[id]}</button>
          ))}
        </div>
      )}
      {error && (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="pasteError m-0 text-sm">{error}</p>
          {!games && <button type="button" className="btn ghost" onClick={load}>Try again</button>}
        </div>
      )}
      {!games && !error && <p className={"m-0 text-sm " + T.dimText} role="status">Loading…</p>}
      {games?.length === 0 && <p className={"m-0 text-sm leading-relaxed " + T.dimText}>None yet. Review a game of yours and it&apos;s kept here.</p>}
      {list.length > 0 && <div>{list.slice(0, shown).map((g) => <SavedGameRow key={g.id} game={g} disabled={opening} onOpen={open} onRemove={remove} T={T} />)}</div>}
      {list.length > shown && <button type="button" className="btn ghost" style={{ width: "100%" }} onClick={() => setShown(shown + PAGE)}>Show older games</button>}
    </>
  );
}
