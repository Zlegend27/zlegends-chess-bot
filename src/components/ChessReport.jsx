import { useEffect, useState, useSyncExternalStore } from "react";
import { onReportJob, reportJob, startReport } from "../utils/reportJob";
import { LEAST_GAMES, REPORT_GAMES } from "../utils/chessReport";
import { SYNCED } from "../utils/progressSync";
import { gameToReview, keepReport, momentsFor, ownReport, pickGames, reportKey, savedReport, trainable } from "../utils/reportGames";

const WEEK = 7 * 24 * 60 * 60 * 1000;
/* New games that make a week-old report worth reading again by itself. */
const FRESH = 5;
const day = (ms) => new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
/* Where to read up on a finding, for the ones the site has something on. */
const TACTICS = ["Forks, pins and free pieces, explained", "/guides/chess-tactics-for-beginners"];
const LEARN = { hung: TACTICS, walked: TACTICS, free: TACTICS, missed: TACTICS, opening: ["Practice your openings", "/openings"] };

const counts = (f, games) => ({ thrown: `${f.n} of ${f.of} won positions`, clock: `${f.n} of ${f.of} losses`, opening: `${f.n} of ${f.of} games` }[f.id] ?? `${f.n} times in ${games} games`);

/** The chess report, on one side of Game Review's stats card: what keeps
 *  costing this player, each with the moves behind it. `who` is "me",
 *  "them" (someone they're just looking up) or "maybe" (nobody's said yet):
 *  only their own report becomes their training, by itself when it's "me",
 *  otherwise once they press Train on this. `quiet` when the page is
 *  already asking something, so there's one gold button at a time. */
export default function ChessReport({ site, name, who, games, onOpen, onTrain, trainingLoading, quiet = false, T }) {
  const key = reportKey(site, name);
  const job = useSyncExternalStore(onReportJob, reportJob);
  const mine = job?.key === key ? job : null;
  const reading = mine?.state === "reading";
  /* Read again whenever a report finishes, or one comes from the account. */
  const [synced, setSynced] = useState(0);
  useEffect(() => {
    const on = () => setSynced((n) => n + 1);
    window.addEventListener(SYNCED, on);
    return () => window.removeEventListener(SYNCED, on);
  }, []);
  const [saved, setSaved] = useState(() => savedReport(key));
  useEffect(() => { setSaved(savedReport(key)); }, [key, job, synced]);
  /* A player's first report is the one they train on; another of theirs
     (Lichess, say) only takes over when they press Train on this. */
  const owned = ownReport()?.key;
  const own = owned ? owned === key : who === "me";
  useEffect(() => { if (own && saved) keepOwn(saved); }, [own, saved]);

  const read = () => startReport({ key, site, name, list: games, own });
  const fresh = saved ? pickGames(games, site).filter((g) => !saved.games.some((k) => k.id === String(g.id))).length : 0;
  const due = own && saved && !mine && fresh >= FRESH && Date.now() - saved.at > WEEK;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (due) read(); }, [due]);

  const textButton = `min-h-8 cursor-pointer border-0 bg-transparent p-0 text-xs font-bold ${T.interactiveText} focus-visible:outline-none focus-visible:ring-2 ${T.ring}`;
  const quietText = "m-0 text-sm leading-relaxed " + T.dimText;
  const You = who === "them" ? "They" : "You";
  const progress = reading && (
    <div className="flex flex-col gap-2" role="status">
      <span className={"text-sm " + T.ink}>{mine.total ? `Reading game ${mine.done + 1} of ${mine.total}` : "Getting the games…"}</span>
      <div className="reportBar" aria-hidden="true"><span style={{ width: `${mine.total ? (100 * mine.done) / mine.total : 0}%` }} /></div>
      {!saved && <span className={"text-xs " + T.dimText}>Takes a few minutes. You can look around the site while it reads.</span>}
    </div>
  );
  const trouble = mine?.state === "few"
    ? <p className={quietText}>A report needs at least {LEAST_GAMES} finished games.</p>
    : mine?.state === "failed" && <p role="alert" className="pasteError m-0 text-sm">The report stopped partway. Press the button to carry on.</p>;

  if (!saved) {
    return (
      <>
        {progress || trouble || <p className={"m-0 text-sm leading-relaxed " + T.ink}>What keeps costing {who === "them" ? name : "you"} games?</p>}
        {!reading && mine?.state !== "few" && <button type="button" className={"btn " + (quiet ? "ghost" : "gold")} onClick={read}>Read {who === "them" ? "their" : "my"} last {REPORT_GAMES} games</button>}
      </>
    );
  }

  const { findings } = saved.report;
  const open = (m) => onOpen(gameToReview(m.game, site, name), m.i + 1);
  return (
    <>
      {findings.length === 0 && <p className={quietText}>Nothing keeps going wrong in {who === "them" ? "their" : "your"} last {saved.report.games} games.</p>}
      {findings.length > 0 && (
        <div>
          {findings.map((f) => (
            <details key={f.id} className="reportRow">
              <summary>
                <span className="min-w-0">
                  <span className={"block text-[15px] font-bold " + T.ink}>{You} {f.did}</span>
                  <span className={"block text-xs " + T.dimText}>{counts(f, saved.report.games)}</span>
                </span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z" /></svg>
              </summary>
              {momentsFor(f.id, saved.games).map((m) => (
                <button key={m.game.id} type="button" className="openingRow recentRow" onClick={() => open(m)}>
                  <span>
                    <b>vs {m.game.opponent}</b>
                    <span className="recentMeta"> · {Math.floor(m.i / 2) + 1}.{m.i % 2 ? ".." : ""} {m.played}{m.best ? `, best was ${m.best}` : ""}</span>
                  </span>
                </button>
              ))}
              {LEARN[f.id] && <a className={`inline-flex min-h-11 items-center text-sm font-bold ${T.interactiveText}`} href={LEARN[f.id][1]}>{LEARN[f.id][0]}</a>}
            </details>
          ))}
        </div>
      )}
      {who !== "them" && trainable(saved).length > 0 && (
        <button type="button" className={"btn " + (quiet || reading ? "ghost" : "gold")} disabled={trainingLoading} onClick={() => { keepOwn(saved); onTrain(); }}>
          {trainingLoading ? "Getting your puzzles…" : "Train on this"}
        </button>
      )}
      {progress || trouble}
      {!reading && (
        <div className={"flex items-center justify-between text-xs " + T.dimText}>
          <span>{saved.report.games} games, {day(saved.at)}</span>
          {fresh > 0 && <button type="button" className={textButton} onClick={read}>Add {fresh} new game{fresh === 1 ? "" : "s"}</button>}
        </div>
      )}
    </>
  );
}

/* Makes a report the player's own, unless it already is. */
function keepOwn(saved) {
  if (ownReport()?.key !== saved.key || ownReport().at !== saved.at) keepReport(saved, true);
}
