import { useEffect, useRef, useState } from "react";
import StarField from "./StarField";
import PageGuide from "./PageGuide";
import { fetchRecentGames, summarizeGame } from "../utils/gameHistory";
import { getUiTheme } from "../utils/uiTheme";
import { overlayOpen } from "../utils/routes";
import { loadSetting, saveSetting } from "../utils/storage";
import { parsePgnHeaders } from "../utils/pgn";
import { SITES, cleanUsername, parseGameLink, fetchChessComGames, fetchLichessGames, fetchLichessGame, findChessComGame, fetchAccountStats, fetchSpeedGames, fetchChessComPlayer } from "../utils/gameImport";
import AccountAvatar from "./AccountAvatar";
import ChessReport from "./ChessReport";
import SavedGames from "./SavedGames";
import { isNotMe, isSameName, rememberNotMe, safePicture } from "../utils/chesscomLink";
import { GameRow } from "./GameHistoryPage";

/* The last few games sit in the Zlegend2700 tab for a quick review (all of
   them are on the Game History page); the stats count a few more. */
const RECENT = 5;
const STATS_GAMES = 50;
/* Games shown at first, and per "Show older games": a short list is easier
   to scan, and a busy player's month can hold hundreds. */
const PAGE = 5;

const TABS = [
  { id: "chesscom", label: "Chess.com" },
  { id: "lichess", label: "Lichess" },
  { id: "zlegend", label: "Zlegend2700" },
];
/* Less used, so they're buttons at the end of the card instead of tabs. */
const EXTRAS = [
  { id: "saved", label: "Saved games" },
  { id: "paste", label: "Paste a game" },
];
const FETCH = { chesscom: fetchChessComGames, lichess: fetchLichessGames };

/* Export steps per source, for a game that can't be found by username.
   Chess.com's are from its help center ("How do I get a PGN of my game?").
   Lichess has moved these controls over the years, so its copy names the
   two labels a player may see. */
const PGN_STEPS = [
  { title: "Chess.com website", steps: ["Open the finished game.", "Press the Share icon under the analysis panel.", "Open the PGN tab, then copy the text or download the file."] },
  { title: "Chess.com on iPhone", steps: ["Open Game Analysis for the game.", "Tap Options, then Share.", "Tap Copy."] },
  { title: "Chess.com on Android", steps: ["Open the game.", "Tap More in the lower left.", "Choose Export PGN."] },
  { title: "Lichess", steps: ["Open the game, then its analysis board.", "Look under the board for FEN & PGN or Share & export.", "Copy the PGN text."] },
  { title: "Anywhere else", steps: ["Look for Export, Share, or Download PGN on the game.", "Copy the text or save the file, and bring it here."] },
];

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const OUTCOME = { win: "Won", loss: "Lost", draw: "Draw", white: "1-0", black: "0-1" };
const OUTCOME_CLASS = { win: "win", loss: "loss", draw: "draw", white: "draw", black: "draw" };
const day = (ms) => (ms ? new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : null);
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : null);

/* One game from Chess.com or Lichess: who it was against, how it went, and
   enough detail (speed, date, colour, length) to tell it from its neighbours. */
function ImportedRow({ game, onOpen }) {
  const meta = [cap(game.speed), day(game.endedAt), game.color === 1 ? "White" : game.color === -1 ? "Black" : null, `${Math.ceil(game.plies / 2)} moves`].filter(Boolean);
  return (
    <button type="button" className="openingRow recentRow" onClick={() => onOpen(game)}>
      <span>
        <b>{game.color == null ? `${game.white} vs ${game.black}` : `vs ${game.opponent}`}</b>
        {game.color != null && game.opponentElo != null && <span className="recentMeta"> ({game.opponentElo})</span>}
        <span className="recentMeta"> · {meta.join(" · ")}</span>
      </span>
      <span className={"recentOutcome " + OUTCOME_CLASS[game.outcome]}>{OUTCOME[game.outcome]}</span>
    </button>
  );
}

const pct = (n, of) => (of ? Math.round((100 * n) / of) : 0);

/* Wins, losses and draws, as numbers and a bar. */
function RecordBar({ win, loss, draw, T }) {
  const all = win + loss + draw;
  if (!all) return null;
  return (
    <div className="flex flex-col gap-1">
      <div className="statBar" role="img" aria-label={`${win} wins, ${loss} losses, ${draw} draws`}>
        <span className="win" style={{ flexGrow: win }} /><span className="draw" style={{ flexGrow: draw }} /><span className="loss" style={{ flexGrow: loss }} />
      </div>
      <div className={"flex justify-between text-xs font-bold " + T.dimText}>
        <span className="statWin">{win} W</span><span>{draw} D</span><span className="statLoss">{loss} L</span>
      </div>
    </div>
  );
}

/* How a game ended, in a few words (ending codes from gameImport.js). */
const HOW = { checkmate: "checkmate", resignation: "resignation", time: "on time", abandonment: "abandoned", stalemate: "stalemate", agreement: "agreed", repetition: "repetition", insufficient: "not enough pieces" };
const SPEED_LABEL = { ultraBullet: "UltraBullet", bullet: "Bullet", blitz: "Blitz", rapid: "Rapid", classical: "Classical", daily: "Daily", correspondence: "Daily" };
const speedOf = (g) => (g.speed === "correspondence" ? "daily" : g.speed);
const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
const most = (xs) => { const c = {}; for (const x of xs) if (x) c[x] = (c[x] || 0) + 1; const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return top ? top[0] : null; };

/* Stats for one time control (or all): rating, record, and what the listed
   games show (form, rating change, accuracy, opponents, length, endings). */
function SpeedStats({ speed, rating, games, T }) {
  const colorOf = (g) => g.color ?? g.playerColor;
  const done = games.filter((g) => g.outcome === "win" || g.outcome === "loss" || g.outcome === "draw");
  const by = (list) => ({ win: list.filter((g) => g.outcome === "win").length, loss: list.filter((g) => g.outcome === "loss").length, draw: list.filter((g) => g.outcome === "draw").length });
  const n = (r) => r.win + r.loss + r.draw;
  const recent = by(done), white = by(done.filter((g) => colorOf(g) === 1)), black = by(done.filter((g) => colorOf(g) === -1));
  /* Newest first in the list: form reads oldest to newest, left to right. */
  const form = done.slice(0, 10).reverse();
  const mine = (g) => (colorOf(g) === 1 ? g.whiteElo : colorOf(g) === -1 ? g.blackElo : null);
  const myRatings = done.map(mine).filter(Number.isFinite);
  const change = myRatings.length >= 2 ? myRatings[0] - myRatings[myRatings.length - 1] : null;
  const accuracy = avg(done.map((g) => (g.siteAccuracy ? (colorOf(g) === 1 ? g.siteAccuracy.white : g.siteAccuracy.black) : null)).filter(Number.isFinite));
  const opp = avg(done.map((g) => g.opponentElo).filter(Number.isFinite));
  const length = avg(done.map((g) => Math.ceil((g.plies || 0) / 2)).filter((x) => x > 0));
  const winHow = most(done.filter((g) => g.outcome === "win").map((g) => g.how));
  const lossHow = most(done.filter((g) => g.outcome === "loss").map((g) => g.how));
  const record = rating?.record;
  const facts = [
    change != null && ["Rating change", `${change >= 0 ? "+" : "−"}${Math.abs(change)}`, change >= 0 ? "statWin" : "statLoss"],
    accuracy != null && ["Avg accuracy", `${accuracy}%`],
    opp != null && ["Avg opponent", String(opp)],
    length != null && ["Avg length", `${length} moves`],
    winHow && ["Most wins by", HOW[winHow] ?? winHow],
    lossHow && ["Most losses by", HOW[lossHow] ?? lossHow],
  ].filter(Boolean);
  return (
    <div className="flex flex-col gap-3">
      {rating && (
        <div className="statRatingRow">
          <span><span className="statRating">{rating.rating}</span> <span className={T.dimText}>{rating.label}</span></span>
          <span className={"text-xs " + T.dimText}>{[rating.best && `best ${rating.best}`, rating.games && `${rating.games.toLocaleString()} games`].filter(Boolean).join(" · ")}</span>
        </div>
      )}
      {record && n(record) > 0 && (
        <div className="flex flex-col gap-1">
          <div className="statHead"><span>All-time {speed === "all" ? "record" : SPEED_LABEL[speed]}</span><span className="statBig">{pct(record.win, n(record))}% wins</span></div>
          <RecordBar {...record} T={T} />
        </div>
      )}
      {done.length > 0 && (
        <div className="flex flex-col gap-1">
          <div className="statHead"><span>Last {done.length} game{done.length === 1 ? "" : "s"}</span><span className="statBig">{pct(recent.win, n(recent))}% wins</span></div>
          <RecordBar {...recent} T={T} />
          {(n(white) > 0 || n(black) > 0) && (
            <div className={"mt-1 flex justify-between text-xs " + T.dimText}>
              <span>As White: <b className={T.ink}>{n(white) ? `${pct(white.win, n(white))}%` : "–"}</b> of {n(white)}</span>
              <span>As Black: <b className={T.ink}>{n(black) ? `${pct(black.win, n(black))}%` : "–"}</b> of {n(black)}</span>
            </div>
          )}
        </div>
      )}
      {form.length > 1 && (
        <div className="flex items-center justify-between gap-2">
          <span className="statHead"><span>Form</span></span>
          <span className="statForm" aria-label={`Last ${form.length}, oldest first: ${form.map((g) => g.outcome).join(", ")}`}>
            {form.map((g, i) => <i key={i} className={g.outcome} />)}
          </span>
        </div>
      )}
      {facts.length > 0 && (
        <dl className="statFacts">
          {facts.map(([k, v, cls]) => <div key={k}><dt>{k}</dt><dd className={cls}>{v}</dd></div>)}
        </dl>
      )}
      {!rating && !done.length && <p className={"m-0 text-sm " + T.dimText}>No games here yet.</p>}
    </div>
  );
}

/* A player's stats: a tab per time control they play (the one with the
   most games first), plus All. The chess report is its other side, so it
   takes no more room. Folds away with Hide, remembered. */
function StatsCard({ account, games, rating, site, name, report, T }) {
  const [view, setView] = useState(() => (loadSetting("reviewStatsView", "report") === "stats" ? "stats" : "report"));
  const show = (v) => { setView(v); saveSetting("reviewStatsView", v); };
  const [hidden, setHidden] = useState(() => !!loadSetting("reviewStatsHidden", false));
  const toggle = () => setHidden((h) => { saveSetting("reviewStatsHidden", !h); return !h; });
  const list = games || [];
  /* Time controls: from the account (with game counts), else from the games. */
  const speeds = (() => {
    const fromAccount = (account?.ratings ?? []).map((r) => ({ id: r.speed, label: r.label, games: r.games }));
    const counts = {};
    for (const g of list) { const sp = speedOf(g); if (sp) counts[sp] = (counts[sp] || 0) + 1; }
    for (const [id, c] of Object.entries(counts)) if (!fromAccount.some((x) => x.id === id)) fromAccount.push({ id, label: SPEED_LABEL[id] ?? id, games: c });
    return fromAccount.filter((x) => x.games > 0).sort((a, b) => b.games - a.games);
  })();
  const [pick, setPick] = useState(null);
  const speed = pick ?? speeds[0]?.id ?? "all";
  /* A time control with few games in the main list (its newest games are
     mostly another speed): fetch that speed's own latest games for its stats. */
  const [more, setMore] = useState({});
  const fewListed = speed !== "all" && list.filter((g) => speedOf(g) === speed).length < 10;
  useEffect(() => {
    if (!site || !name || !fewListed || more[speed] !== undefined) return;
    setMore((m) => ({ ...m, [speed]: "loading" }));
    fetchSpeedGames(site, name, speed).then((r) => setMore((m) => ({ ...m, [speed]: r.games ?? [] })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site, name, speed, fewListed]);
  const tabs = speeds.length > 1 ? [...speeds, { id: "all", label: "All" }] : speeds;
  if (!list.length && !speeds.length && rating == null) return null;
  const listed = speed === "all" ? list : list.filter((g) => speedOf(g) === speed);
  const extra = more[speed];
  const shownGames = Array.isArray(extra) && extra.length > listed.length ? extra : listed;
  const speedRating = account?.ratings?.find((r) => r.speed === speed)
    ?? (speed === "all" && rating != null ? { rating, label: "Elo" } : null);
  const allRecord = speed === "all" ? account?.record : null;
  return (
    <section className="statsCard" aria-label="Report and stats">
      <div className="flex items-center justify-between">
        <div className="statViews" role="group" aria-label="Show">
          {[["report", "Report"], ["stats", "Stats"]].map(([id, label]) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => { show(id); if (hidden) toggle(); }}>{label}</button>
          ))}
        </div>
        <button type="button" className="statsToggle" onClick={toggle} aria-expanded={!hidden}>{hidden ? "Show" : "Hide"}</button>
      </div>
      {!hidden && view === "report" && <ChessReport {...report} games={list} T={T} />}
      {!hidden && view === "stats" && (
        <>
          {tabs.length > 0 && (
            <div className="statTabs" role="tablist" aria-label="Time control">
              {tabs.map((t) => (
                <button key={t.id} type="button" role="tab" aria-selected={t.id === speed} onClick={() => setPick(t.id)}>
                  {t.label}{t.id !== "all" && <span>{t.games >= 1000 ? `${Math.round(t.games / 100) / 10}k` : t.games}</span>}
                </button>
              ))}
            </div>
          )}
          {extra === "loading" && <p className={"m-0 text-xs " + T.dimText} role="status">Loading your {SPEED_LABEL[speed] ?? speed} games…</p>}
          <SpeedStats key={speed} speed={speed} T={T} games={shownGames}
            rating={speed === "all" ? (rating != null ? { rating, label: "Elo", record: null } : allRecord ? { label: "All", record: allRecord } : null) : speedRating} />
          {account?.puzzle && speed === "all" && <p className={"m-0 text-xs " + T.dimText}>Puzzle rating: <b className={T.ink}>{account.puzzle}</b></p>}
        </>
      )}
    </section>
  );
}

/** Game Review's front door. A game comes in one of three ways: picked from
 *  a Chess.com or Lichess player's latest games (by username, remembered on
 *  this device), or pasted as a PGN, a game link or a .pgn file. `onReview`
 *  (PGN text), `onImport` (a game from a site) and `onOpenSaved` all return
 *  the loader's result, so a problem can be shown here where the player is
 *  looking. On success App.jsx moves to the board. A Chess.com player found
 *  by name shows with their picture and is asked "Is this you?" once;
 *  `link` is the answer so far and `onLink` saves it. Saved games lists the
 *  reviewed games kept on the account, from all of those (`onOpenKept`). */
export default function GameReviewPage({ onBack, sweetheart, onReview, onImport, onOpenSaved, onHistory, hasLiveGame, rating, link, onLink, userId, onOpenKept, onSignIn, onTrain, trainingLoading }) {
  const T = getUiTheme(sweetheart);
  const [tab, setTab] = useState(() => { const t = loadSetting("reviewSource", "chesscom"); return [...TABS, ...EXTRAS].some((x) => x.id === t) ? t : "chesscom"; });
  const cardRef = useRef(null);
  const [names, setNames] = useState(() => ({ chesscom: loadSetting("reviewUser_chesscom", ""), lichess: loadSetting("reviewUser_lichess", "") }));
  /* Per site, once found: { name, games (all fetched so far), shown (how many
     are on screen), more (what to ask the site for next, if anything) }. */
  const [found, setFound] = useState({ chesscom: null, lichess: null });
  /* The account's ratings and record, per site, once a name is found. */
  const [accounts, setAccounts] = useState({ chesscom: null, lichess: null });
  /* The Chess.com player as they write their name, with their picture. */
  const [player, setPlayer] = useState(null);
  const [notMe, setNotMe] = useState(false);
  const [loading, setLoading] = useState(null); // the site being fetched
  /* Once a player's games are showing, the username box tucks away behind a
     search button (true while it's open again to look someone else up). */
  const [editing, setEditing] = useState(false);
  const [siteError, setSiteError] = useState(null);
  const [text, setText] = useState("");
  const [error, setError] = useState(null);
  const [fetching, setFetching] = useState(false); // a pasted link being fetched
  const [recent, setRecent] = useState(null); // null while loading
  const [recentError, setRecentError] = useState(null);
  /* Bumped on every search, so a slow answer to an old one is dropped. */
  const searchRef = useRef(0);
  const linkRef = useRef(link);
  linkRef.current = link;

  const loadRecent = () => {
    setRecent(null);
    setRecentError(null);
    fetchRecentGames(STATS_GAMES).then((r) => {
      if (r.error) setRecentError(r.error);
      else setRecent(r.games.map(summarizeGame));
    });
  };
  useEffect(loadRecent, []);

  useEffect(() => {
    const onKeyDown = (e) => { if (e.key === "Escape" && !overlayOpen()) onBack(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onBack]);

  const search = (site, typed, more = null) => {
    const name = cleanUsername(typed);
    if (!name) { setSiteError(`That doesn't look like a ${SITES[site].label} username.`); return; }
    const id = ++searchRef.current;
    setLoading(site);
    setSiteError(null);
    FETCH[site](name, more).then((r) => {
      if (id !== searchRef.current) return;
      setLoading(null);
      if (r.error) { setSiteError(r.error); return; }
      saveSetting("reviewUser_" + site, name);
      setNames((n) => ({ ...n, [site]: name }));
      /* A new name: its account stats too (not needed for "show older"). */
      if (!more) fetchAccountStats(site, name).then(async (a) => {
        if (id !== searchRef.current) return;
        if (!a.error) setAccounts((x) => ({ ...x, [site]: a }));
        if (site !== "chesscom") return;
        /* After the stats: Chess.com asks for one request at a time. */
        const p = await fetchChessComPlayer(name);
        if (id !== searchRef.current || !p) return;
        setPlayer(p);
        setNotMe(isNotMe(name));
        /* Theirs already, with a new picture on Chess.com: keep up with it. */
        const mine = linkRef.current;
        if (mine && isSameName(mine.username, name) && safePicture(p.avatar) !== mine.avatar) onLink(p);
      });
      setEditing(false);
      setFound((f) => {
        const old = more ? f[site] : null;
        return { ...f, [site]: { name, games: [...(old?.games ?? []), ...r.games], shown: (old?.shown ?? 0) + PAGE, more: r.more } };
      });
    });
  };

  /* A remembered username shows its latest games straight away. */
  useEffect(() => {
    saveSetting("reviewSource", tab);
    setSiteError(null);
    setEditing(false);
    if ((tab === "chesscom" || tab === "lichess") && !found[tab] && cleanUsername(names[tab])) search(tab, names[tab]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  /* Older games: first the ones already fetched, then the site's next batch. */
  const showOlder = (site) => {
    const list = found[site];
    if (list.shown < list.games.length) setFound((f) => ({ ...f, [site]: { ...list, shown: list.shown + PAGE } }));
    else search(site, list.name, list.more);
  };
  const open = (game) => { const r = onImport(game, list.name); if (!r.ok) setSiteError(r.error); };

  /* A pasted game is PGN text, a Lichess game link, or a Chess.com game
     link (which can only be looked up among a known player's games). */
  const submit = async () => {
    const link = parseGameLink(text);
    if (!link) { const r = onReview(text); if (!r.ok) setError(r.error); return; }
    setFetching(true);
    setError(null);
    let r;
    if (link.site === "lichess") {
      const got = await fetchLichessGame(link.id);
      if (got.pgn) {
        const h = parsePgnHeaders(got.pgn);
        const me = (names.lichess || "").toLowerCase();
        const color = me && (h.White || "").toLowerCase() === me ? 1 : me && (h.Black || "").toLowerCase() === me ? -1 : null;
        r = onImport({ site: "lichess", pgn: got.pgn, color, siteAccuracy: null });
      } else r = { ok: false, error: got.error };
    } else if (!cleanUsername(names.chesscom)) {
      r = { ok: false, error: "A Chess.com link only works once we know whose game it is. Open the Chess.com tab, enter the username, and pick the game from the list." };
    } else {
      const got = await findChessComGame(link.id, cleanUsername(names.chesscom));
      r = got.game ? onImport(got.game, cleanUsername(names.chesscom)) : { ok: false, error: got.error };
    }
    setFetching(false);
    if (!r.ok) setError(r.error);
  };

  /* Chess.com's PGN tab leads with Download, so a saved .pgn file has to be
     as easy as pasting. */
  const onFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // so choosing the same file again still fires
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) { setError("That file is too big. Try a file with just the one game."); return; }
    file.text().then(
      (contents) => { setText(contents); setError(null); },
      () => setError("Couldn't read that file."),
    );
  };

  const eyebrow = "text-[11px] font-bold uppercase tracking-[0.14em] " + T.dimText;
  const card = `w-full max-w-md rounded-2xl border ${T.cardBorder} ${T.panelBg} p-4 backdrop-blur-sm`;
  const site = tab === "chesscom" || tab === "lichess" ? tab : null;
  const list = site ? found[site] : null;
  /* The player on screen, if they're on Chess.com and their profile came back. */
  const face = site === "chesscom" && list && isSameName(player?.username, list.name) ? player : null;
  /* "Is this you?" is on screen. */
  const asking = !!face && !editing && !link && !notMe;
  const speeds = face ? (accounts.chesscom?.ratings ?? []).filter((r) => r.games).sort((a, b) => b.games - a.games).slice(0, 2) : [];

  return (
    <div className="root hub">
      <StarField sweetheart={sweetheart} />
      <PageGuide page="review" className="mb-3" />
      <h1 className="sr-only">Game Review</h1>

      <div ref={cardRef} className={`flex scroll-mt-20 flex-col gap-3 ${card}`}>
        <div className="flex gap-1.5" role="tablist" aria-label="Where the game is from">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === tab}
              onClick={() => setTab(t.id)}
              className={`inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border-0 px-2 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 ${T.ring} ${
                t.id === tab
                  ? (sweetheart ? "bg-sh-lteal/15 text-sh-lteal" : "bg-cyan/12 text-cyan")
                  : `bg-transparent ${T.dimText} ${T.hoverInk}`
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {site ? (
          <>
            {list && !editing && (
              <div className="flex items-center justify-between gap-2">
                {face ? (
                  <div className="flex min-w-0 items-center gap-3">
                    <AccountAvatar profile={{ name: face.username, avatarUrl: safePicture(face.avatar) }} size={56} />
                    <div className="min-w-0">
                      <h2 className={"m-0 truncate text-lg font-bold " + T.ink}>{face.username}</h2>
                      {speeds.length > 0 && <div className={"text-[13px] " + T.dimText}>{speeds.map((r) => `${r.rating} ${r.label}`).join(" · ")}</div>}
                      {isSameName(link?.username, face.username) && <div role="status" className={"text-[13px] font-bold " + T.interactiveText}>✓ Connected</div>}
                    </div>
                  </div>
                ) : <h2 className={"m-0 text-base font-bold " + T.ink}>{list.name}&apos;s games</h2>}
                <button type="button" onClick={() => setEditing(true)} aria-label={`Look up another ${SITES[site].label} username`} title="Another username"
                  className={`flex size-11 items-center justify-center rounded-lg border ${T.cardBorder} bg-transparent ${T.interactiveText} focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" /></svg>
                </button>
              </div>
            )}
            {asking && (
              <div className="flex flex-col gap-2" role="group" aria-labelledby="isThisYou">
                <h3 id="isThisYou" className={"m-0 text-[15px] font-bold " + T.ink}>Is this you?</h3>
                <div className="flex gap-2">
                  <button type="button" className="btn gold" style={{ flex: 1 }} onClick={() => onLink(face)}>Yes, connect</button>
                  <button type="button" className="btn ghost" style={{ flex: 1 }} onClick={() => { rememberNotMe(face.username); setNotMe(true); }}>Just looking</button>
                </div>
              </div>
            )}
            {(!list || editing) && <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); search(site, names[site]); }}>
              <label htmlFor="reviewUser" className={eyebrow}>{SITES[site].label} username</label>
              <div className="flex gap-2">
                <input
                  id="reviewUser"
                  value={names[site]}
                  onChange={(e) => { setNames((n) => ({ ...n, [site]: e.target.value })); setSiteError(null); }}
                  placeholder="Yours, or anyone's"
                  autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus={editing}
                  className="modalInput"
                  style={{ flex: 1, minWidth: 0 }}
                />
                <button type="submit" className="btn gold" disabled={!names[site].trim() || loading === site}>
                  {loading === site ? "Looking…" : "Find games"}
                </button>
              </div>
            </form>}
            {siteError && <p role="alert" className="pasteError m-0 text-[13px] font-bold leading-relaxed">{siteError}</p>}
            {list && !editing && <StatsCard key={site + list.name} site={site} name={list.name} account={accounts[site]} games={list.games} T={T}
              report={{
                site, name: list.name, onOpen: (game, at) => { const r = onImport(game, list.name, at); if (!r.ok) setSiteError(r.error); }, onTrain, trainingLoading, quiet: asking,
                who: site === "chesscom" && link ? (isSameName(link.username, list.name) ? "me" : "them") : site === "chesscom" && (notMe || isNotMe(list.name)) ? "them" : "maybe",
              }} />}
            {list && (
              <div>
                {list.games.length === 0
                  ? <p className={"m-0 text-sm leading-relaxed " + T.dimText}>No finished games found for {list.name}. A game shows up here once it&apos;s over; check the spelling, or use Paste a game below.</p>
                  : list.games.slice(0, list.shown).map((g) => <ImportedRow key={g.id} game={g} onOpen={open} />)}
                {(list.shown < list.games.length || list.more) && (
                  <button type="button" className="btn ghost" style={{ width: "100%", marginTop: 10 }} disabled={loading === site} onClick={() => showOlder(site)}>
                    {loading === site ? "Loading…" : "Show older games"}
                  </button>
                )}
              </div>
            )}
          </>
        ) : tab === "saved" ? (
          <>
            <h2 className={"m-0 text-base font-bold " + T.ink}>Saved games</h2>
            <SavedGames userId={userId} onOpen={onOpenKept} onSignIn={onSignIn} T={T} />
          </>
        ) : tab === "zlegend" ? (
          <>
            <h2 className={"m-0 text-base font-bold " + T.ink}>Your games here</h2>
            {recentError ? (
              <div className="flex flex-col items-start gap-2">
                <p className={"m-0 text-sm " + T.dimText}>{recentError}</p>
                <button type="button" className="btn ghost" onClick={loadRecent}>Try again</button>
              </div>
            ) : recent === null ? (
              <p className={"m-0 text-sm " + T.dimText}>Loading…</p>
            ) : recent.length === 0 ? (
              <p className={"m-0 text-sm " + T.dimText}>Games you play against the bots and in 1v1 will show up here.</p>
            ) : (
              <>
                <StatsCard games={recent} rating={rating} T={T}
                  report={{ site: "zlegend", name: "You", who: "me", onOpen: (game, at) => { const r = onImport(game, null, at); if (!r.ok) setRecentError(r.error); }, onTrain, trainingLoading }} />
                <div>
                  {recent.slice(0, RECENT).map((g) => (
                    <GameRow key={g.id} game={g} onOpen={(game) => { const r = onOpenSaved(game); if (!r.ok) setRecentError(r.error); }} />
                  ))}
                </div>
                {recent.length > RECENT && <button type="button" className="btn ghost" style={{ width: "100%" }} onClick={onHistory}>See all your games</button>}
              </>
            )}
          </>
        ) : (
          <>
            <label className="flex flex-col gap-2">
              <span className={eyebrow}>PGN or game link</span>
              <textarea
                value={text}
                onChange={(e) => { setText(e.target.value); setError(null); }}
                placeholder={"Paste the game's PGN, or a link to the game\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ..."}
                rows={6}
                className="modalInput mono"
              />
            </label>
            {error && <p role="alert" className="pasteError m-0 text-[13px] font-bold leading-relaxed">{error}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn gold" onClick={submit} disabled={!text.trim() || fetching}>{fetching ? "Getting the game…" : "Review this game"}</button>
              <label className={`cursor-pointer text-sm font-bold underline ${T.interactiveText}`}>
                or choose a .pgn file
                <input type="file" accept=".pgn,.txt,text/plain" onChange={onFile} className="sr-only" />
              </label>
            </div>
            <details>
              <summary className={`cursor-pointer text-sm font-bold ${T.interactiveText}`}>Where do I find a game&apos;s PGN?</summary>
              <p className={"m-0 mt-2 text-xs leading-relaxed " + T.dimText}>
                PGN is the plain-text format every chess site uses to save a game.
              </p>
              <div className="mt-2 flex flex-col gap-3">
                {PGN_STEPS.map((group) => (
                  <div key={group.title}>
                    <div className={"mb-1 text-xs font-bold " + T.ink}>{group.title}</div>
                    <ol className={"m-0 list-decimal space-y-1 pl-5 text-sm leading-relaxed " + T.mutedLabel}>
                      {group.steps.map((step) => <li key={step}>{step}</li>)}
                    </ol>
                  </div>
                ))}
              </div>
            </details>
          </>
        )}

        {hasLiveGame && (
          <p className={"m-0 text-xs leading-relaxed " + T.accentText}>
            You have a game in progress. Reviewing a game here will end it.
          </p>
        )}

        {/* What this is, for anyone who wants to know, out of the way. */}
        <details className="group">
          <summary className={`flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-bold ${T.interactiveText} focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z" /></svg>
            How does it work?
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="ml-auto transition-transform group-open:rotate-180"><path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z" /></svg>
          </summary>
          <p className={"m-0 mt-1 text-sm leading-relaxed " + T.mutedLabel}>
            Type a Chess.com or Lichess username and their latest finished games show up. Tap one and every move gets graded: your accuracy, your best moves and your mistakes, then practice the ones you missed. Report reads their last 30 games and finds what keeps going wrong. No password or account needed. Log in to keep your reviews on your profile. A game from anywhere else can come in as a PGN or a link, with Paste a game.
          </p>
        </details>

        <div className="flex gap-2">
          {EXTRAS.map((x) => (
            <button
              key={x.id} type="button" aria-pressed={tab === x.id} className="btn ghost"
              style={{ flex: 1, ...(tab === x.id && { borderColor: "currentColor" }) }}
              /* It opens at the top of the card, which can be far above. */
              onClick={() => { setTab(x.id); cardRef.current?.scrollIntoView({ block: "start" }); }}
            >
              {x.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chess.com asks everyone who uses its public data to say this. */}
      <p className={"m-0 mt-3 text-center text-xs " + T.dimText}>Not affiliated with Chess.com or Lichess.</p>
    </div>
  );
}
