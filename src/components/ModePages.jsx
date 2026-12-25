import { useState } from "react";
import SubPage from "./SubPage";
import OpeningTabs from "./openings/OpeningTabs";

import { DIFFICULTIES, LEVELS_BY_STRENGTH } from "../utils/difficulties";
import { DEFAULT_RUSH_SECONDS, RUSH_DURATIONS } from "../utils/rushDurations";
import { OPENINGS } from "../utils/openings";
import { loadSetting, saveSetting } from "../utils/storage";
import { weakThemes } from "../utils/puzzleRank";
import { themeName } from "../utils/puzzleThemes";
import { checkFen } from "../utils/fenCheck";

/* The "Starting position" choice that shows the FEN box. */
const PASTE = "__paste";

/* The feature pages one level below a section: Openings, Watch Bots, Ranked
   and Puzzle Rush. Loaded only when one of them is showing (see App.jsx).
   Everything they read or do comes in as a prop. */
export default function ModePages({ rushRace = null, leaveRace, rushLoading = false, rank, rankLoading, startRankPuzzle, siteView, openLeaderboard, rushBestMap, spectateFen = "", setSpectateFen, spectateSpeed = "normal", setSpectateSpeed, setSiteView, setSpectateBlackIdx, setSpectateOpeningId, setSpectateWhiteIdx, spectateBlackIdx, spectateOpeningId, spectateWhiteIdx, startOpening, startRush, startSpectate, onCourses, sweetheart, onResumeGame = null }) {
  /* Watch Bots: a pasted position's error, shown under the box. */
  const [fenError, setFenError] = useState(null);
  if (siteView === "openings") {
    /* The Openings Library: each opening played through move by move with
       what every move is for, then a quiz. Same cards as the rest of the
       site (it used to be a plain monospace list). */
    return (
      <SubPage onBack={() => setSiteView("lessons")} boxClass="bare" sweetheart={sweetheart} liveGame={onResumeGame}>
        <h1 className="pageTitle">Opening Trainer</h1>
        <OpeningTabs on="library" onCourses={onCourses} sweetheart={sweetheart} />
        <p className="rushIntro">Pick an opening to watch it played move by move, with what each move is for, then try it yourself.</p>
        <div className="flex flex-col gap-2">
          {OPENINGS.map((op) => (
            <button key={op.id} type="button" className="libraryRow" onClick={() => startOpening(op)}>
              <span className="libraryTop">
                <span className="libraryName">{op.name}</span>
                <span className={"librarySide " + op.for}>{op.for === "white" ? "White" : "Black"}</span>
              </span>
              <span className="librarySummary">{op.summary}</span>
              <span className="libraryMeta">{op.eco} · {Math.ceil(op.moves.length / 2)} moves</span>
            </button>
          ))}
        </div>
      </SubPage>
    );
  }

  if (siteView === "watch") {
    return (
      <SubPage onBack={() => setSiteView("playHub")} sweetheart={sweetheart} liveGame={onResumeGame}>
            <h1 className="pageTitle">Watch Bots</h1>
            <p className="rushIntro">Pick a bot for each side and watch them play.</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, fontWeight: 700 }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                White
                <select value={spectateWhiteIdx} onChange={e => setSpectateWhiteIdx(Number(e.target.value))}>
                  {LEVELS_BY_STRENGTH.map((i) => { const d = DIFFICULTIES[i]; return !d.adaptive && <option key={i} value={i}>{d.label}</option>; })}
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                Black
                <select value={spectateBlackIdx} onChange={e => setSpectateBlackIdx(Number(e.target.value))}>
                  {LEVELS_BY_STRENGTH.map((i) => { const d = DIFFICULTIES[i]; return !d.adaptive && <option key={i} value={i}>{d.label}</option>; })}
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                Starting position
                <select value={spectateOpeningId} onChange={e => { setSpectateOpeningId(e.target.value); setFenError(null); }}>
                  <option value="">Standard start</option>
                  {OPENINGS.map(op => <option key={op.id} value={op.id}>{op.name}</option>)}
                  <option value={PASTE}>Paste a position (FEN)…</option>
                </select>
              </label>
              {spectateOpeningId === PASTE && (
                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                  Position (FEN)
                  <textarea className="modalInput mono" rows={2} value={spectateFen} spellCheck={false} autoCapitalize="off"
                    placeholder="r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3"
                    onChange={e => { setSpectateFen(e.target.value); setFenError(null); }} />
                  <span style={{ opacity: 0.75 }}>From Chess.com or Lichess: Share or Export, then copy the FEN.</span>
                </label>
              )}
              {fenError && <p role="alert" className="pasteError m-0 text-[13px] font-bold">{fenError}</p>}
              <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
                Speed
                <div className="speedPick" role="radiogroup" aria-label="Speed">
                  {[["fast", "Fast"], ["normal", "Normal"], ["slow", "Slow"]].map(([id, name]) => (
                    <button key={id} type="button" role="radio" aria-checked={spectateSpeed === id} className={"speedOption" + (spectateSpeed === id ? " on" : "")} onClick={() => setSpectateSpeed(id)}>{name}</button>
                  ))}
                </div>
              </div>
            </div>
            <button className="btn gold"
              onClick={() => {
                if (spectateOpeningId !== PASTE) { startSpectate(spectateWhiteIdx, spectateBlackIdx, spectateOpeningId); return; }
                const checked = checkFen(spectateFen);
                if (checked.error) { setFenError(checked.error); return; }
                setSpectateFen(checked.fen);
                startSpectate(spectateWhiteIdx, spectateBlackIdx, "", checked.fen);
              }}>Start watching</button>
      </SubPage>
    );
  }

  if (siteView === "ranked") return <PuzzleRankStart {...{ setSiteView, rank, rankLoading, startRankPuzzle, sweetheart, onResumeGame }} />;

  if (siteView === "rush") return <RushStart {...{ rushRace, leaveRace, rushLoading, setSiteView, startRush, openLeaderboard, rushBestMap, sweetheart, onResumeGame }} />;
  return null;
}

/* Puzzle Rank's own page (/ranked): your rating and record, how it works,
   and Start. The Puzzles tab starts a puzzle straight away; this is where
   a link or a search result lands. */
function PuzzleRankStart({ setSiteView, rank, rankLoading, startRankPuzzle, sweetheart, onResumeGame = null }) {
  const weak = weakThemes(rank);
  const recent = rank.history.slice(-12);
  const pct = rank.played ? Math.round((100 * rank.solved) / rank.played) : 0;
  return (
    <SubPage onBack={() => setSiteView("puzzlesHome")} sweetheart={sweetheart} liveGame={onResumeGame}>
      <h1 className="pageTitle">Puzzle Rank</h1>
      <div className="rankStats">
        <div><span className="rankStatBig">{rank.rating}</span><span className="rankStatLabel">{rank.played ? "Your rating" : "Starting rating"}</span></div>
        <div><span className="rankStatBig">{rank.best}</span><span className="rankStatLabel">Best</span></div>
        <div><span className="rankStatBig">{rank.played ? `${pct}%` : "–"}</span><span className="rankStatLabel">{rank.played ? `${rank.solved} of ${rank.played} solved` : "Solved"}</span></div>
      </div>
      {recent.length > 0 && (
        <div className="rankRecent" aria-label={`Last ${recent.length} puzzles: ${recent.filter((h) => h.ok).length} solved`}>
          {recent.map((h, i) => <span key={i} className={h.ok ? "ok" : "miss"} title={`${h.ok ? "Solved" : "Missed"} · ${h.d >= 0 ? "+" : ""}${h.d}`}>{h.d >= 0 ? "+" : "−"}{Math.abs(h.d)}</span>)}
        </div>
      )}
      {weak.length > 0 && <p className="rushIntro">You miss these most: {weak.map((t) => `${themeName(t.code)} (${t.solved} of ${t.tried} solved)`).join(", ")}.</p>}
      <p className="rushIntro">You get one try at each puzzle: solve it to gain rating, miss (or leave before answering) and you lose some. Every solve in a row makes the next one harder. Take your time: only right or wrong counts.</p>
      <button type="button" className="btn gold" style={{ width: "100%" }} onClick={startRankPuzzle} disabled={rankLoading}>{rankLoading ? "Finding a puzzle…" : rank.played ? "Keep climbing" : "Start"}</button>
    </SubPage>
  );
}

/* Puzzle Rush's start: pick a time (each shows your best), then Start.
   The leaderboard is a quiet link. Opened from a friend's link it offers
   that race instead, with their time already set. Same look as the rest of the site
   (2026-11-24 redesign: the shattered-heart theme is gone). */
function RushStart({ rushRace = null, leaveRace, rushLoading, setSiteView, startRush, openLeaderboard, rushBestMap = {}, sweetheart, onResumeGame = null }) {
  const [pick, setPick] = useState(() => {
    const saved = loadSetting("rushLastDuration", DEFAULT_RUSH_SECONDS);
    return RUSH_DURATIONS.some((d) => d.seconds === saved) ? saved : DEFAULT_RUSH_SECONDS;
  });
  const choose = (seconds) => { setPick(seconds); saveSetting("rushLastDuration", seconds); };
  if (rushRace) return (
    <SubPage onBack={() => setSiteView("puzzlesHome")} sweetheart={sweetheart} liveGame={onResumeGame}>
      <h1 className="pageTitle raceTitle">Race {rushRace.name}</h1>
      <p className="rushIntro">{rushRace.name} solved {rushRace.solved} {rushRace.seconds == null ? "with no clock" : `in a ${rushRace.seconds / 60}-minute rush`}. You get the same puzzles and see both scores as you go. Three misses end the run.</p>
      <button type="button" className="btn gold" style={{ width: "100%" }} onClick={() => startRush(rushRace.seconds, rushRace)} disabled={rushLoading}>{rushLoading ? "Getting puzzles…" : "Start"}</button>
      <button type="button" className="rushTextLink" onClick={leaveRace}>Play a normal Puzzle Rush</button>
    </SubPage>
  );
  return (
    <SubPage onBack={() => setSiteView("puzzlesHome")} sweetheart={sweetheart} liveGame={onResumeGame}>
      <h1 className="pageTitle">Puzzle Rush</h1>
      <p className="rushIntro">Solve as many puzzles as you can before the clock runs out. They start easy and get harder with every solve. Three misses end the run.</p>
      <div className="rushPick" role="radiogroup" aria-label="Time">
        {RUSH_DURATIONS.map((d) => {
          const best = rushBestMap[d.seconds == null ? "none" : String(d.seconds)] || 0;
          return (
            <button key={d.label} type="button" role="radio" aria-checked={pick === d.seconds}
              className={"rushPickOption" + (pick === d.seconds ? " on" : "")} onClick={() => choose(d.seconds)}>
              <span className="rushPickTime">{d.label}</span>
              <span className="rushPickBest">{best ? `Best ${best}` : "No score yet"}</span>
            </button>
          );
        })}
      </div>
      <button type="button" className="btn gold" style={{ width: "100%" }} onClick={() => startRush(pick)} disabled={rushLoading}>{rushLoading ? "Getting puzzles…" : "Start"}</button>
      <button type="button" className="rushTextLink" onClick={() => openLeaderboard(pick ?? DEFAULT_RUSH_SECONDS)}>See the leaderboard</button>
    </SubPage>
  );
}
