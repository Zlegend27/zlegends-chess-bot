import { lazy, Suspense, useEffect, useState } from "react";
import { BAD_NAME, nameIsClean } from "../utils/cleanName";
import { useSwipeHint } from "../hooks/useSwipeHint";
import { useNoZoom } from "../hooks/useNoZoom";
import { WN, WB, WR, WQ, WK, mPromo } from "../engine/chessEngine";
import PixelAvatar, { ZPAL, ZPIX } from "../components/PixelAvatar";
import StarField from "../components/StarField";
import Confetti from "../components/Confetti";
import KingShatter from "./KingShatter";
import Modal from "../components/Modal";
import ConfirmModal from "../components/ConfirmModal";
import AccountAvatar from "../components/AccountAvatar";
import GamePanel from "../components/GamePanel";
import BotBubble from "../components/BotBubble";
import TakenPieces from "./TakenPieces";
import MoodImg from "./MoodImg";
import { gradeInk } from "../utils/grades";
import GradeMark from "./GradeMark";
import { explainMove, GRADE_WORD } from "../utils/explainMove";
import { DIFFICULTIES, LEVELS_BY_STRENGTH } from "../utils/difficulties";
import { RANK_BOT_ASSESSMENT_EVERY } from "../utils/rankBotMath";
import { mainTheme, themeName } from "../utils/puzzleThemes";
import { RUSH_DURATIONS } from "../utils/rushDurations";
import { currentStreak, utcDay } from "../utils/dailyStreak";
import { dailyShareText, rushShareText } from "../utils/shareScore";
import { raceResult, raceScoreAt } from "../utils/rushRace";
import RushTiles from "./RushTiles";
import ShareScoreButton from "./ShareScoreButton";
import { moveCounter } from "../utils/moveNumber";
import { track } from "../utils/track";
import { loadSetting, saveSetting } from "../utils/storage";
import { useOwnPress } from "../hooks/useOwnPress";
import { useBoardSketch } from "../hooks/useBoardSketch";
import { arrowGeometry, arrowPoint } from "../utils/arrowGeometry";

/* Only loaded when someone opens their replay. */
const HeartbreakReplay = lazy(() => import("./HeartbreakReplay"));

/* Your own drawings on the board (useBoardSketch): orange, like Chess.com's. */
const SKETCH = "#F0902A";
const PenIcon = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" /></svg>;

/* A race's two scores on the Rush bar: yours, and the friend's as it stood
   this far into their run. Once yours is over, their final score. */
function RaceScores({ race, solved, startRef, over }) {
  const [theirs, setTheirs] = useState(0);
  useEffect(() => {
    if (over) return undefined;
    const tick = () => setTheirs(raceScoreAt(race, (Date.now() - startRef.current) / 1000));
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [race, startRef, over]);
  return (
    <>
      <span className="rushHudSolved">You {solved}</span>
      <span className="rushHudRival"><span>{race.name}</span> <b>{over ? race.solved : theirs}</b></span>
    </>
  );
}

/* After a Rank Bot game: one tap on how it felt. He's tuned from what real
   games show, and how a game felt is the one thing the moves can't say. */
const FEELS = [["easy", "Too easy"], ["close", "A close fight"], ["unfair", "Unfair"]];
function RankFeel({ outcome }) {
  const [answered, setAnswered] = useState(false);
  if (answered) return <div className="toast" role="status">Thanks. That helps tune him.</div>;
  return (
    <div className="newGameConfirm" role="group" aria-label="How did that game feel?">
      <span>How did that feel?</span>
      {FEELS.map(([id, label]) => (
        <button key={id} className="btn ghost" style={{ minHeight: 30, padding: "5px 10px", fontSize: 11 }}
          onClick={() => { track("rankbot_feel", { feel: id, result: outcome }); setAnswered(true); }}>{label}</button>
      ))}
    </div>
  );
}

/* After a finished bot game, for someone not logged in: what an account
   actually adds (games and the Rank Bot rating on every device), with a
   way out. At most once a visit, and "Not now" hides it for a week. It's a
   suggestion at the moment there's something worth keeping, never a wall:
   everything here works without an account. */
const NUDGE_QUIET_MS = 7 * 24 * 60 * 60 * 1000;
let nudgedThisVisit = false;
function SignInNudge({ onSignIn, rated }) {
  const [hidden, setHidden] = useState(() => nudgedThisVisit || Date.now() - Number(loadSetting("signInNudgeAt", 0)) < NUDGE_QUIET_MS);
  useEffect(() => { if (!hidden) { nudgedThisVisit = true; track("signin_nudge", { action: "shown" }); } }, [hidden]);
  if (hidden) return null;
  const small = { minHeight: 30, padding: "5px 10px", fontSize: 11 };
  return (
    <div className="newGameConfirm" role="group" aria-label="Keep your games">
      <span>{rated ? "Log in to keep your rating and your games on every device." : "Log in to keep your games on every device."}</span>
      <button className="btn ghost" style={small} onClick={() => { track("signin_nudge", { action: "open" }); onSignIn(); }}>Log in</button>
      <button className="btn ghost" style={small} onClick={() => { saveSetting("signInNudgeAt", Date.now()); setHidden(true); }}>Not now</button>
    </div>
  );
}

/* The game screen: the board, the bot card, the move list and the controls
   for a live game, a puzzle, a review or a rush. Loaded when a game starts
   (see App.jsx). Everything it reads or does comes in as a prop. */
/* Puzzle Rank's clock: seconds since the puzzle started, until it's over. */
function RankClock({ startRef, running }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, [running]);
  const s = Math.max(0, Math.floor((performance.now() - startRef.current) / 1000));
  return <span className="rankClock">{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span>;
}

export default function PlayView({ training = null, startTraining, openTraining, hints = 0, hintPuzzle, coachLine = null, missMode = false, missesLeft = 0, practiceMisses, canExplain = false, whyText = null, showWhy, rushLog = [], rushRace = null, rushStartRef, rushLoading = false, practiceMore = null, dailyStreak, rankMode, rank, rankDone, rankLoading, rankStartRef, startRankPuzzle, showRankSolution, mateFxProps, rechecking, betterMoveLine, rankTestNote, activeOpening, activePuzzle, analysisBusy, analysisContent, analysisLabel, analysisMove, analyzing, arrowLine, bestArrow, boardColorId, boardRef, boardVars, botColor, botLine, heartbreak = null, boardColors, audioContext, sfxOn, botMood, botTaken, colorPick, curMoveIdx, difficultyIdx, difficultyRef, displayName, playerName, dragCellSize, dragFrom, dragPos, eng, evalLabel, evalPawns, exitMissedAttempt, exitPractice, exitPuzzle, exitReplay, exitRush, endRush, formatClock, gameStyle, gradeDetail, gradeProgress, grading, hideEvalBar, hideRushSummary, hinting, inChk, liveOpening, missedAttempt, mode, moveGrades, moveList, nameDraft, nameEditOpen, newGame, newGameConfirm, onCopyPgn, onDifficultyChange, onHint, openLeaderboard, openReviewPage, pairs, pastedGame, pauseSpectate, pgnToast, pieceImgSrc, pieceSetId, playMove, playerAdvantageCp, playerColor, playerShare, practice, practiceMove, practiceNext, practiceReveal, promo, puzzleBand, puzzleFeedback, puzzleMove, puzzleSolved, solutionShown, unrated, quizDoneToast, quizMove, quizOpening, rankBotAssessedElo, rankBotGames, playerRating, replayFull, replayIndex, replayPlaying, replayStep, result, resumeSpectate, reviewSpectateGame, spectateFromFen, spectateFen, reviewIndex, reviewInfo, reviewMissedPuzzle, reviewing, rows, rushDuration, rushMilestone, rushMissedSolved = [], playAgain, rushMistakes, rushMode, rushResult, rushSolved, rushSummaryOpen, rushTimeLeft, saveDisplayName, setColorPick, setNameDraft, setNameEditOpen, setNewGameConfirm, setPlayerColor, setPromo, setReplayIndex, setReviewIndex, setRushSummaryOpen, setShareLinkFallback, setShareToast, setSiteView, shareLinkFallback, shareToast, spectateBlackIdx, spectateMode, spectateOpeningId, spectatePaused, spectateWhiteIdx, startPuzzle, startQuiz, startSpectate, status, stopSpectate, sweetheart, thinking, toggleAnalyze, toggleReplayPlay, uiT, undo, youDiff, youTaken, onQuit, profile, accountAvatar, signedIn, onSignIn }) {
  /* No zoom on the game screen at all (useNoZoom): pinching beside the
     board used to zoom the page mid-game and push the board off screen. */
  useNoZoom();
  /* Swiping on the board can't scroll the page: say so after a few tries. */
  const swipeHint = useSwipeHint(boardRef);
  useOwnPress(!!promo);
  const liveGame = mode === "play" && !result && moveList.length > 0;
  /* Puzzle Rank's Back, before the puzzle is answered: it counts as a miss. */
  const [leaveRank, setLeaveRank] = useState(false);
  /* The open heartbreak replay's sound output: starting one needs the tap. */
  const [replayAudio, setReplayAudio] = useState(null);
  const openReplay = () => {
    let ctx = null;
    try { ctx = audioContext(); } catch { /* no sound here */ }
    track("heartbreak_open", { move: heartbreak.moveNumber });
    setReplayAudio({ ctx });
  };
  const spokenLine = mode === "play" && !spectateMode && !activePuzzle && !rushMode ? botLine : null;
  /* When he has nothing to say, his line's place names the opening. */
  const cardNote = liveOpening ? liveOpening.name : mode === "play" && !quizOpening ? `${gameStyle.label} today` : "";
  /* What a puzzle asks, or how it went. It sits on the right of the
     puzzle's top bar, where there was nothing. */
  const toFind = `Find ${eng.getSide() === 1 ? "White" : "Black"}'s best move`;
  const puzzlePrompt = !activePuzzle ? null
    : rushMode ? (missedAttempt ? (solutionShown ? "Here's the solution" : puzzleSolved ? "Solved!" : puzzleFeedback || toFind) : rushResult ? "Rush over" : puzzleFeedback || toFind)
    : rankMode && rankDone && puzzleSolved && rankDone.solved && !puzzleFeedback
      ? `Solved in ${rankDone.seconds}s${rankDone.fast ? ". Fast!" : ""}`
    : solutionShown && !rankMode ? "Here's the solution"
    : puzzleSolved && training && !training.queue.length ? "Training done."
    : puzzleSolved && !rankMode ? "Solved! Nice work."
    : puzzleSolved ? (puzzleFeedback || "Solved (unrated)")
    : puzzleFeedback || toFind;
  /* Puzzles have no move list worth reading, so the Moves/Analysis panel
     only comes back when there's something to analyze (a finished Rush's
     last position, or a missed puzzle from its results). */
  const showGamePanel = !activePuzzle || !!missedAttempt || (rushMode && !!rushResult);
  const boardFlipped = playerColor === -1;
  const sketch = useBoardSketch({ boardRef, flipped: boardFlipped, resetKey: eng.fen() });
  const sketched = sketch.arrows.length > 0 || sketch.marks.length > 0;
  return (
    <div className={"root" + (hideEvalBar ? " noEval" : "") + (boardColorId === "standard" ? " theme-standard" : "")} style={boardVars}>
      <StarField sweetheart={sweetheart} />
      {rushMilestone > 0 && <Confetti key={rushMilestone} />}
      <div className="layout">
        <div className="boardCol">
          {rushMode ? (
            <div className="card rushHud">
              {rushDuration == null ? (
                <div className="rushClock rushClockInfinite" aria-label="No clock">&#8734;</div>
              ) : (
                <div className={"rushClock" + (rushTimeLeft <= 10 ? " low" : "")}>{formatClock(rushTimeLeft)}</div>
              )}
              <div className="rushHudBody">
                <div className="rushHudTop">
                  {rushRace ? <RaceScores race={rushRace} solved={rushSolved} startRef={rushStartRef} over={!!rushResult} /> : (
                    <>
                      <span className="rushHudBand">{activePuzzle ? `Rated ${activePuzzle.rating}` : ""}</span>
                      <span className="rushHudSolved">Solved {rushSolved}</span>
                    </>
                  )}
                </div>
                <div className="rushMistakeBoxes" role="img" aria-label={`${rushMistakes} of 3 mistakes`}>
                  {[0, 1, 2].map(i => (
                    <span key={i} className={"rushMistakeBox" + (i < rushMistakes ? " filled" : "")} />
                  ))}
                </div>
              </div>
              {activePuzzle && <div className={"hudPrompt" + (puzzleFeedback ? " said" : "")} aria-live="polite">{puzzlePrompt}</div>}
            </div>
          ) : activePuzzle ? (
            /* Neither the Rush HUD (clock/mistakes, a solo race) nor the
               bot-facing card (avatar/mood/name, an opponent framing) fit
               an untimed Daily/Ranked puzzle -- there's no clock and no
               one to "face", just a position and a rating. */
            <div className="card puzzleHud">
              <div className="avatarBox">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="var(--cyan)" aria-hidden="true">
                  <path d="M20.5 11H19V7c0-1.1-.9-2-2-2h-4V3.5C13 2.12 11.88 1 10.5 1S8 2.12 8 3.5V5H4c-1.1 0-1.99.9-1.99 2v3.8H3.5c1.49 0 2.7 1.21 2.7 2.7s-1.21 2.7-2.7 2.7H2V20c0 1.1.9 2 2 2h3.8v-1.5c0-1.49 1.21-2.7 2.7-2.7s2.7 1.21 2.7 2.7V22H17c1.1 0 2-.9 2-2v-4h1.5c1.38 0 2.5-1.12 2.5-2.5S21.88 11 20.5 11z" />
                </svg>
              </div>
              <div className="cardMeta">
                <div className="puzzleHudLabel">{rankMode ? "Puzzle Rank" : training ? "Your training" : missMode ? "Your misses" : puzzleBand ? `${puzzleBand.label} Puzzle` : "Daily Puzzle"}</div>
                {rankMode ? (
                  <div className="trayEmpty puzzleMeta rankMeta">
                    <span>Your rating <b>{rank.rating}</b></span>
                    {rankDone ? (
                      <span className={"rankDelta " + (rankDone.delta >= 0 ? "up" : "down")}>{rankDone.delta >= 0 ? "+" : "−"}{Math.abs(rankDone.delta)}</span>
                    ) : <RankClock startRef={rankStartRef} running={!rankDone} />}
                    {rankDone && <span>{["Puzzle " + activePuzzle.rating, themeName(mainTheme(activePuzzle))].filter(Boolean).join(" · ")}</span>}
                  </div>
                ) : (
                  <div className={"trayEmpty puzzleMeta" + (training ? " oneLine" : "")}>
                    {training && <span>{training.done.length + (puzzleSolved && !solutionShown ? 0 : 1)} of {training.done.length + training.queue.length} · </span>}
                    {activePuzzle.training?.from ? `Your game vs ${activePuzzle.training.from}` : `Rated ${activePuzzle.rating}`}
                  </div>
                )}
              </div>
              <div className={"hudPrompt" + (puzzleFeedback ? " said" : puzzleSolved && !solutionShown ? " done" : "")} aria-live="polite">{puzzlePrompt}</div>
            </div>
          ) : (
            <div className={"card botCard" + (pastedGame ? " quiet" : "") + (mode === "play" && !result && !thinking && !pastedGame && eng.getSide() === botColor ? " turnGlow" : "")}>
              <div className={"avatarBox" + (!pastedGame && botMood !== "neutral" ? " reactionBox " + botMood : "")}>
                {pastedGame ? <img src={pieceImgSrc(WK, botColor === 1)} alt="" className="reviewAvatarPc" /> : (
                  <>
                    {botMood === "angry" && <MoodImg src="/bot-angry.webp" alt="Zlegend2700 is furious" />}
                    {botMood === "happy" && <MoodImg src="/bot-happy.webp" alt="Zlegend2700 is thrilled" />}
                    {botMood === "neutral" && <PixelAvatar rows={ZPIX} pal={ZPAL} size={44} />}
                  </>
                )}
              </div>
              {/* Always the same rows, so nothing moves: who he is, what he's
                  taken, what he's saying. */}
              <div className="cardMeta">
                <div className="cardTop">
                  <span className="cardName bot">{pastedGame && reviewInfo ? (botColor === 1 ? reviewInfo.white : reviewInfo.black) : spectateMode ? DIFFICULTIES[botColor === 1 ? spectateWhiteIdx : spectateBlackIdx].label : "Zlegend2700"}</span>
                  {!pastedGame && <span className="cardLevel">{spectateMode ? (botColor === 1 ? "White" : "Black") : difficultyRef.current.label}</span>}
                </div>
                <TakenPieces pieces={botTaken} white={playerColor === 1} lead={-youDiff} src={pieceImgSrc} />
                {!pastedGame && (
                  <div className="cardTalk">
                    {spokenLine
                      ? <BotBubble line={spokenLine} avatar={false} muted={!sfxOn} />
                      : <span className="cardNote" title={liveOpening ? `${liveOpening.name} · ${liveOpening.eco}` : undefined}>{cardNote}</span>}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="boardWrap">
            {!hideEvalBar && (
              <div className="evalbar" title={"Eval " + evalLabel} role="img" aria-label={`Evaluation: ${evalLabel}, ${playerAdvantageCp >= 0 ? "you're ahead" : "bot is ahead"}`}>
                <div className="pfill" style={{ height: playerShare + "%" }} />
                <div className="tick" />
                {/* Numeric readout for power users, not just the fill
                   height -- only past +/-0.5 so it's not fighting the
                   tick mark right at a dead-even position. .pfill is
                   height-driven from the bottom (column-reverse), and
                   whiteShare/playerShare is clamped to [4,96] -- so the
                   very top of the bar is *always* still background, even
                   at a near-total advantage. One fixed position/color
                   that's always legible, rather than needing to track
                   which region currently owns which pixel. */}
                {Math.abs(evalPawns) >= 0.5 && (
                  <span className="evalNum">{evalLabel}</span>
                )}
              </div>
            )}
            <div style={{ position: "relative", flex: 1 }}>
              {swipeHint && <div className="boardSwipeHint" role="status">To scroll, swipe outside the board</div>}
              <div className={"board" + (mateFxProps && !mateFxProps.done ? " mateJolt" : "") + (result && !analyzing && !practice && !sketch.pen ? " boardIdle" : "")} role="grid" aria-label="Chess board" ref={boardRef}>
                {rows}
                {mateFxProps && <KingShatter {...mateFxProps} />}
                {betterMoveLine && (
                  <svg className="arrowLayer" viewBox="0 0 8 8" aria-hidden="true">
                    <path d={betterMoveLine.path} fill="none" stroke="#3FAE5A" strokeOpacity={0.85} strokeWidth="0.26" strokeLinecap="round" strokeLinejoin="round" />
                    <polygon points={betterMoveLine.head} fill="#3FAE5A" fillOpacity={0.85} />
                  </svg>
                )}
                {arrowLine && (() => {
                  /* One geometry for every theme now (see arrowLine above)
                     -- only the color differs: chess.com green on the
                     Standard board, this app's yellow everywhere else. The
                     green better-move arrow takes priority, so the two can
                     always be told apart. */
                  const std = boardColorId === "standard" && !betterMoveLine;
                  const color = std ? "#15A310" : "#F5D93E";
                  const opacity = std ? 0.8 : 0.85;
                  return (
                    <svg className="arrowLayer" viewBox="0 0 8 8">
                      <path d={arrowLine.path} fill="none" stroke={color} strokeOpacity={opacity}
                        strokeWidth="0.26" strokeLinecap="round" strokeLinejoin="round" />
                      <polygon points={arrowLine.head} fill={color} fillOpacity={opacity} />
                    </svg>
                  );
                })()}
                {sketched && (
                  <svg className="arrowLayer" viewBox="0 0 8 8" aria-hidden="true">
                    {sketch.marks.map((sq) => { const c = arrowPoint(sq, boardFlipped); return <circle key={"m" + sq} cx={c.x} cy={c.y} r="0.44" fill="none" stroke={SKETCH} strokeOpacity="0.9" strokeWidth="0.08" />; })}
                    {sketch.arrows.map((a) => { const g = arrowGeometry(a, boardFlipped); return g && (
                      <g key={a.from + "-" + a.to}>
                        <path d={g.path} fill="none" stroke={SKETCH} strokeOpacity="0.8" strokeWidth="0.22" strokeLinecap="round" strokeLinejoin="round" />
                        <polygon points={g.head} fill={SKETCH} fillOpacity="0.8" />
                      </g>
                    ); })}
                  </svg>
                )}
                {promo && (
                  /* Tapping beside the pieces cancels, like the colour picker. */
                  <div className="promoOv" onClick={(e) => { if (e.target === e.currentTarget) setPromo(null); }}>
                    <div className="promoBox pieceBox">
                      {[WQ, WR, WB, WN].map(pp => (
                        <button key={pp} onClick={() => {
                          const m = promo.moves.find(x => mPromo(x) === pp);
                          setPromo(null);
                          if (m) (activePuzzle ? puzzleMove(m) : quizOpening ? quizMove(m) : (practice && !practice.done) ? practiceMove(m) : analyzing ? analysisMove(m) : playMove(m));
                        }}>
                          <img className={"pc " + (eng.getSide() === 1 ? "w" : "b")} style={{ width: 44, height: 44 }} src={pieceImgSrc(pp, eng.getSide() === 1)} alt="" draggable="false" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {colorPick && (
                  <div className="promoOv" onClick={(e) => { if (e.target === e.currentTarget) setColorPick(false); }}>
                    <div className="promoBox pieceBox">
                      <button onClick={() => { setColorPick(false); newGame(1); }} title="Play as White" aria-label="Play as White">
                        <img className="pc w" style={{ width: 44, height: 44 }} src={pieceImgSrc(1, true)} alt="" draggable="false" />
                      </button>
                      <button onClick={() => { setColorPick(false); newGame(-1); }} title="Play as Black" aria-label="Play as Black">
                        <img className="pc b" style={{ width: 44, height: 44 }} src={pieceImgSrc(1, false)} alt="" draggable="false" />
                      </button>
                      {/* Random: a pawn split down the middle, white on the left, black on the right. */}
                      <button onClick={() => { setColorPick(false); newGame(Math.random() < 0.5 ? 1 : -1); }} title="Random color" aria-label="Play a random color">
                        <span className="relative block" style={{ width: 44, height: 44 }}>
                          <img className="pc w absolute inset-0" style={{ width: 44, height: 44, clipPath: "inset(0 50% 0 0)" }} src={pieceImgSrc(1, true)} alt="" draggable="false" />
                          <img className="pc b absolute inset-0" style={{ width: 44, height: 44, clipPath: "inset(0 0 0 50%)" }} src={pieceImgSrc(1, false)} alt="" draggable="false" />
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
              {dragFrom >= 0 && dragPos && (
                <img className={"pc dragGhost " + (eng.pieceAt(dragFrom) > 0 ? "w" : "b") + (pieceSetId === "sweetheart" && Math.abs(eng.pieceAt(dragFrom)) === 6 ? " kingBoost" : "") + (pieceSetId === "sweetheart" && eng.pieceAt(dragFrom) === -2 ? " knightBoost" : "")}
                  src={pieceImgSrc(Math.abs(eng.pieceAt(dragFrom)), eng.pieceAt(dragFrom) > 0)}
                  alt="" draggable="false"
                  style={{ left: dragPos.x, top: dragPos.y, width: dragCellSize, height: dragCellSize }} />
              )}
            </div>
          </div>

          {rankTestNote && (
            <div className="text-center font-mono text-xs" style={{ color: "var(--dim)" }}>
              Test mode{rankTestNote.step != null && <> · lead {(rankTestNote.lead / 100).toFixed(1)} · step {(rankTestNote.step / 100).toFixed(1)} · you ~{rankTestNote.playerElo} (up to {rankTestNote.potential}) · {rankTestNote.mode} · {(rankTestNote.totalMs / 1000).toFixed(1)}s</>}
            </div>
          )}
          {/* A puzzle has no one to name here: its top bar says it all. */}
          {!activePuzzle && <div className={"card youCard" + (mode === "play" && !result && !thinking && !pastedGame && eng.getSide() === playerColor ? " turnGlow" : "")}>
            <div className="avatarBox">
              {pastedGame
                ? <img src={pieceImgSrc(WK, playerColor === 1)} alt="" className="reviewAvatarPc" />
                : profile
                  ? <AccountAvatar profile={profile} avatar={accountAvatar} size={36} />
                  : <img src="/you-avatar.webp" alt="You (Challenger)" className="youAvatarImg" />}
            </div>
            <div className="cardMeta">
              <div className="cardTop">
                <span className="cardName you">{pastedGame && reviewInfo ? (playerColor === 1 ? reviewInfo.white : reviewInfo.black) : spectateMode ? DIFFICULTIES[playerColor === 1 ? spectateWhiteIdx : spectateBlackIdx].label : (playerName || "Challenger")}</span>
                {!spectateMode && !pastedGame && (
                  <button className="nameEditBtn" onClick={() => { setNameDraft(displayName); setNameEditOpen(true); }} title="Edit your name" aria-label="Edit your name">✎</button>
                )}
              {spectateMode && <span className="cardLevel">{playerColor === 1 ? "White" : "Black"}</span>}
              {/* The player's one rating (Rank Bot and ranked 1v1 only). */}
              {pastedGame ? null : !spectateMode && !activePuzzle && !rushMode && difficultyRef.current.id === "rank" && rankBotAssessedElo == null ? (
                <div className="cardLevel">
                  {`Calibrating Elo: game ${(rankBotGames % RANK_BOT_ASSESSMENT_EVERY) + 1}/${RANK_BOT_ASSESSMENT_EVERY}`}
                </div>
              ) : (
                !spectateMode && playerRating != null && (
                  <div className="cardLevel">~{playerRating} Elo</div>
                )
              )}
              {unrated && !pastedGame && !spectateMode && !activePuzzle && !rushMode && difficultyRef.current.id === "rank" && (
                <div className="trayEmpty unratedTag" role="status" title="Undo or Best Move was used: this game doesn't change your rating">Unrated</div>
              )}
              </div>
              {/* A puzzle's prompt is in the top bar (puzzlePrompt). */}
              <TakenPieces pieces={youTaken} white={playerColor !== 1} lead={youDiff} src={pieceImgSrc} />
            </div>
          </div>}

          <div className="statusRow">
            <span className={"status" + (result ? " over" : "")} aria-live="polite">{sketch.pen ? "Drag for arrows, tap to circle" : status}</span>
            {inChk && <span className="bang">!!</span>}
            {mode === "replay" && <span className="replayBadge">{activeOpening ? "Opening" : "Replay"}</span>}
            {reviewing && <span className="replayBadge">Move {moveCounter(reviewIndex, moveList.length)}</span>}
            {/* Draw arrows and circles to think a move through (right-click on a
                computer; the pen on a phone). */}
            <div className="sketchBar">
              {sketched && <button type="button" className="sketchBtn" onClick={sketch.clear}>Clear</button>}
              <button type="button" className={"sketchBtn sketchPen" + (sketch.pen ? " on" : "")} aria-pressed={sketch.pen}
                title="Draw arrows and circles without moving pieces (on a computer: right-click and drag)"
                onClick={() => sketch.setPen((p) => !p)}>
                <PenIcon /> {sketch.pen ? "Done" : "Draw"}
              </button>
            </div>
          </div>

          {mode === "replay" && (
            <div className="ctrls replayCtrls" style={{ justifyContent: "center" }}>
              <button className="btn ghost" onClick={() => setReplayIndex(0)} disabled={replayIndex === 0}>{"|◀"}</button>
              <button className="btn ghost" onClick={() => replayStep(-1)} disabled={replayIndex === 0}>{"◀"}</button>
              <button className="btn" onClick={toggleReplayPlay} disabled={replayIndex >= replayFull.length && !replayPlaying}>
                {replayPlaying ? "Pause" : "Play"}
              </button>
              <button className="btn ghost" onClick={() => replayStep(1)} disabled={replayIndex >= replayFull.length}>{"▶"}</button>
              <button className="btn ghost" onClick={() => setReplayIndex(replayFull.length)} disabled={replayIndex >= replayFull.length}>{"▶|"}</button>
              <button className={"btn" + (analyzing ? "" : " ghost")} onClick={toggleAnalyze}>
                {analyzing ? (analysisBusy ? "Analyzing…" : "Analyzing") : "Analyze"}
              </button>
              {activeOpening && <button className="btn gold" onClick={() => startQuiz(activeOpening)}>Try the Opening</button>}
              <button className={"btn " + (activeOpening ? "ghost" : "gold")} onClick={exitReplay}>Start your own game</button>
              {/* An opening from the Openings Library: the way back to it (on a
                  phone the bottom bar is hidden here). */}
              {activeOpening && <button className="btn ghost" onClick={() => { newGame(1); setSiteView("openings"); }}>Back</button>}
            </div>
          )}

          {reviewing && (() => {
            /* Modern segmented stepper + a distinct Analyze toggle. The
               .reviewCtrls class stays on the wrapper -- the mobile
               media query keys its flex `order` off it. Every plain
               button needs an explicit bg-* (no Tailwind preflight in
               this build; without one they render native gray). */
            const stepBtn = `flex h-9 w-9 items-center justify-center border-0 bg-transparent p-0 ${uiT.mutedLabel} transition-colors ${uiT.hoverInk} disabled:opacity-30 disabled:hover:${uiT.mutedLabel} focus-visible:outline-none focus-visible:ring-2 ${uiT.ring}`;
            const chev = (d) => <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={d} /></svg>;
            /* Jump between the moves that decided the game instead of
               stepping through every quiet ply -- grades[i] belongs to
               reviewIndex i+1 (the position after that move played). */
            const isKeyMoment = (g) => g === "mistake" || g === "blunder" || g === "miss";
            const prevMistake = moveGrades ? (() => {
              for (let i = reviewIndex - 1; i >= 1; i--) if (isKeyMoment(moveGrades[i - 1])) return i;
              return null;
            })() : null;
            const nextMistake = moveGrades ? (() => {
              for (let i = reviewIndex + 1; i <= moveList.length; i++) if (isKeyMoment(moveGrades[i - 1])) return i;
              return null;
            })() : null;
            const bang = (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M11 4h2v11h-2zM11 17.5h2v2.5h-2z" />
              </svg>
            );
            return (
              <div className="reviewCtrls mt-1 flex flex-wrap items-center justify-center gap-2">
                <div className={`flex items-center overflow-hidden rounded-xl border backdrop-blur-sm ${uiT.cardBorder} ${uiT.panelBg}`}>
                  <button className={stepBtn} onClick={() => setReviewIndex(0)} disabled={reviewIndex === 0} aria-label="First move">
                    {chev("M6 6h2v12H6zm3.5 6 8.5 6V6z")}
                  </button>
                  <button className={stepBtn} onClick={() => setReviewIndex(i => Math.max(0, i - 1))} disabled={reviewIndex === 0} aria-label="Previous move">
                    {chev("M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z")}
                  </button>
                  <span className={"min-w-[52px] px-1 text-center font-mono text-[11px] tabular-nums " + uiT.dimText}>
                    {moveCounter(reviewIndex, moveList.length)}
                  </span>
                  <button className={stepBtn} onClick={() => setReviewIndex(i => Math.min(moveList.length, i + 1))} disabled={reviewIndex === moveList.length} aria-label="Next move">
                    {chev("M8.59 16.59 10 18l6-6-6-6-1.41 1.41L13.17 12z")}
                  </button>
                  <button className={stepBtn} onClick={() => setReviewIndex(moveList.length)} disabled={reviewIndex === moveList.length} aria-label="Last move">
                    {chev("M16 6h2v12h-2zM6 18l8.5-6L6 6z")}
                  </button>
                  {/* Not every outside game says which side was "you".
                      playerColor only sets the orientation for these games,
                      so flipping it moves the cards, trays and eval bar
                      along with the board. */}
                  {pastedGame && (
                    <button className={stepBtn} onClick={() => setPlayerColor(c => -c)} aria-label="Flip board" title="Flip board">
                      {chev("M7 3 3 7h3v9h2V7h3L7 3zm10 18 4-4h-3V8h-2v9h-3l4 4z")}
                    </button>
                  )}
                  {moveGrades && (
                    <>
                      <span className={"h-5 w-px " + (sweetheart ? "bg-sh-rose/40" : "bg-violet/40")} aria-hidden="true" />
                      <button className={stepBtn.replace("w-9 ", "px-1 ") + (sweetheart ? " -space-x-1 text-sh-red hover:text-[#E0576B] disabled:hover:text-sh-red" : " -space-x-1 text-[#F05348] hover:text-[#FF7B6E] disabled:hover:text-[#F05348]")}
                        onClick={() => setReviewIndex(prevMistake)} disabled={prevMistake == null}
                        aria-label="Previous mistake" title="Previous mistake">
                        {chev("M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z")}{bang}
                      </button>
                      <button className={stepBtn.replace("w-9 ", "px-1 ") + (sweetheart ? " -space-x-1 text-sh-red hover:text-[#E0576B] disabled:hover:text-sh-red" : " -space-x-1 text-[#F05348] hover:text-[#FF7B6E] disabled:hover:text-[#F05348]")}
                        onClick={() => setReviewIndex(nextMistake)} disabled={nextMistake == null}
                        aria-label="Next mistake" title="Next mistake">
                        {bang}{chev("M8.59 16.59 10 18l6-6-6-6-1.41 1.41L13.17 12z")}
                      </button>
                    </>
                  )}
                </div>
                <button
                  onClick={toggleAnalyze}
                  className={`flex h-9 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 ${uiT.ring} ${
                    analyzing
                      ? (sweetheart ? "border-sh-lteal/50 bg-sh-lteal/12 text-sh-lteal" : "border-cyan/50 bg-cyan/12 text-cyan")
                      : `${uiT.cardBorder} ${uiT.panelBg} ${uiT.mutedLabel} ${sweetheart ? "hover:border-sh-lteal/40" : "hover:border-cyan/40"} ${uiT.hoverInk}`
                  }`}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 2 9.5 9.5 2 12l7.5 2.5L12 22l2.5-7.5L22 12l-7.5-2.5L12 2z" />
                  </svg>
                  {analyzing ? (grading ? `Grading ${gradeProgress}/${moveList.length}` : rechecking ? "Double-checking" : "Analyzing") : "Analyze"}
                </button>
              </div>
            );
          })()}
          {practice && (() => {
            /* Practice drill banner. States: finished the whole queue,
               wandered off the drill position (stepper), solved this one,
               or still trying. Kept under the stepper where the coaching
               line normally lives -- which stays hidden during practice,
               since it literally prints the answer. */
            const btn = `rounded-lg border ${uiT.cardBorder} bg-transparent px-2.5 py-1 text-[11px] font-bold ${uiT.mutedLabel} transition-colors ${sweetheart ? "hover:border-sh-lteal/50" : "hover:border-cyan/40"} ${uiT.hoverInk} focus-visible:outline-none focus-visible:ring-2 ${uiT.ring}`;
            const atDrill = reviewIndex === practice.queue[practice.idx];
            const ply = practice.queue[practice.idx];
            const sideName = ply % 2 === 0 ? "White" : "Black";
            return (
              <div className={`reviewCtrls mt-1.5 flex flex-wrap items-center justify-center gap-2 rounded-xl border px-3 py-2 text-[12px] backdrop-blur-sm ${uiT.accentBorder} ${uiT.panelBg} ${uiT.ink}`} style={{ maxWidth: 420 }}>
                {practice.done ? (
                  <>
                    <span>🎉 That's all {practice.queue.length}. Nice work!</span>
                    {practiceMore && <button className={btn} onClick={practiceMore}>Next game →</button>}
                    <button className={btn} onClick={exitPractice}>Done</button>
                  </>
                ) : practice.feedback === "correct" ? (
                  <>
                    <span className={"font-bold " + (sweetheart ? "text-[#1E9E5A]" : "text-[#6FCF97]")}>Correct!</span>
                    <button className={btn} onClick={practiceNext}>Next puzzle →</button>
                    <button className={btn} onClick={exitPractice}>Close practice</button>
                  </>
                ) : !atDrill ? (
                  <>
                    <span className={uiT.dimText}>Practice paused</span>
                    <button className={btn} onClick={() => setReviewIndex(ply)}>Resume</button>
                    <button className={btn} onClick={exitPractice}>Close practice</button>
                  </>
                ) : (
                  <>
                    <span>
                      <b className={uiT.accentText}>{practice.idx + 1}/{practice.queue.length}</b> · Find the better move for {sideName}
                      {practice.feedback === "wrong" && <b className={sweetheart ? "text-sh-red" : "text-[#F05348]"}>: not quite, try again</b>}
                    </span>
                    {!practice.revealed && <button className={btn} onClick={practiceReveal}>Show answer</button>}
                    <button className={btn} onClick={practiceNext}>Skip</button>
                    <button className={btn} onClick={exitPractice}>Close practice</button>
                  </>
                )}
              </div>
            );
          })()}
          {analyzing && (
            <div className="status analyzeHint" style={{ fontSize: 11, opacity: 0.85 }}>
              {bestArrow?.san
                ? <>Best move: <b style={{ color: boardColorId === "standard" ? "#4CBB47" : sweetheart ? "#F06BAE" : "#F5D93E", textTransform: "none" }}>{bestArrow.san}</b> · move any piece to explore</>
                : analysisBusy ? "Finding the best move…" : "Move any piece to explore the position"}
            </div>
          )}
        </div>

        <div className="panel">
          {/* The coach line sits at the top of the side panel, where the eye
              goes after the board (below it on a phone). */}
          {reviewing && moveGrades && reviewIndex >= 1 && !practice && (() => {
            /* The coach line for the move on the board: its grade in words,
               then why (utils/explainMove.js), for every graded move, the
               way Chess.com's review talks you through a game. */
            const i = reviewIndex - 1;
            const g = moveGrades[i];
            if (!g || !gradeDetail?.fens) return null;
            const played = moveList[i];
            const why = explainMove({ fen: gradeDetail.fens[i], san: played, bestSan: gradeDetail.bestSans?.[i], grade: g, before: gradeDetail.scores?.[i], after: gradeDetail.scores?.[i + 1] });
            return (
              <div className="reviewCoach" aria-live="polite">
                <div className="reviewCoachHead" style={{ color: gradeInk(g, sweetheart) }}>
                  <span className={"boardGrade inline " + g}><GradeMark grade={g} size={15} /></span>
                  <b>{played} is {GRADE_WORD[g]}</b>
                </div>
                {why && <p className="reviewCoachWhy">{why}</p>}
              </div>
            );
          })()}
          {showGamePanel && <div className="gamePanelSlot">
            <GamePanel
              pairs={pairs} moveGrades={moveGrades} curMoveIdx={curMoveIdx} reviewing={reviewing}
              onReviewIndex={setReviewIndex}
              hasMoves={moveList.length > 0}
              /* A puzzle or a game from a pasted position doesn't start from
                 the normal position, which a PGN (and a share link) assumes. */
              onCopyPgn={activePuzzle || spectateFromFen ? null : onCopyPgn}
              onPastePgn={activePuzzle ? null : openReviewPage}
              openAnalysis={pastedGame || (reviewing && analyzing)}
              pgnToast={pgnToast}
              analysisContent={analysisContent} analysisLabel={analysisLabel}
              sideToMove={eng.getSide() === 1 ? "White" : "Black"}
              sweetheart={sweetheart}
            />
          </div>}

          {pastedGame && mode === "play" && (
            <div className="ctrls playCtrls">
              <button className="btn gold" onClick={openReviewPage}>Review Another</button>
              <button className="btn ghost" onClick={() => { setPromo(null); setColorPick(true); }}>Play a Game</button>
            </div>
          )}
          {mode === "play" && !activePuzzle && !spectateMode && !pastedGame && (
            <div className="ctrls playCtrls">
              <button className="btn" onClick={() => {
                if (!result && eng.plyCount() > 4) setNewGameConfirm("new");
                else { setPromo(null); setColorPick(true); }
              }}>New</button>
              {!result && (
                <>
                  {moveList.length > 0 && <button className="btn" onClick={undo} disabled={thinking || eng.plyCount() === 0}>Undo</button>}
                  <button className="btn ghost" onClick={onHint}
                    disabled={thinking || hinting || !!promo || !!quizOpening || eng.getSide() !== playerColor}>
                    {hinting ? "Thinking…" : "Best Move"}
                  </button>
                </>
              )}
              {(moveList.length === 0 || !!result) && (
                <select aria-label="Bot level" value={difficultyIdx} onChange={e => onDifficultyChange(Number(e.target.value))}>
                  {LEVELS_BY_STRENGTH.map((i) => { const d = DIFFICULTIES[i]; return <option key={i} value={i}>{d.adaptive ? d.label : "Level: " + d.label}</option>; })}
                </select>
              )}
              {liveGame && (
                <button className="btn ghost" onClick={() => setNewGameConfirm("quit")}>Quit</button>
              )}
              {result && <button className="btn gold" onClick={() => newGame(playerColor)}>Rematch!</button>}
              {heartbreak && <button className="btn ghost" onClick={openReplay}>Heartbreak replay</button>}
              {/* A fair win over Rank Bot: the wall it's on, or first a name for it. */}
              {result && result.winner === playerColor && !unrated && difficultyRef.current.id === "rank" && (
                <button className="btn ghost" onClick={() => { if (displayName) openLeaderboard(undefined, "wall"); else { setNameDraft(""); setNameEditOpen(true); } }}>
                  {displayName ? "Wall of Fame" : "Put my name on the wall"}
                </button>
              )}
              {shareToast && <div className="toast">{shareToast}</div>}
              {quizDoneToast && <div className="toast">{quizDoneToast}</div>}
            </div>
          )}
          {mode === "play" && result && !pastedGame && !activePuzzle && !spectateMode && difficultyRef.current.id === "rank" && (
            <RankFeel key={moveList.length} outcome={result.winner === playerColor ? "won" : result.winner ? "lost" : "draw"} />
          )}
          {mode === "play" && result && !pastedGame && !activePuzzle && !spectateMode && !signedIn && onSignIn && moveList.length >= 8 && (
            <SignInNudge onSignIn={onSignIn} rated={difficultyRef.current.id === "rank"} />
          )}
          <ConfirmModal
            open={!!newGameConfirm}
            title={newGameConfirm === "quit" ? "Quit this game?" : "Start a new game?"}
            text="The game on the board will be left unfinished."
            yesLabel={newGameConfirm === "quit" ? "Yes, quit" : "Yes, new game"}
            onYes={() => {
              const quit = newGameConfirm === "quit";
              setNewGameConfirm(false);
              if (quit) onQuit();
              else { setPromo(null); setColorPick(true); }
            }}
            onCancel={() => setNewGameConfirm(false)}
          />

          {spectateMode && (
            <div className="ctrls playCtrls">
              {result ? (
                <>
                  <button className="btn gold" onClick={() => startSpectate(spectateWhiteIdx, spectateBlackIdx, spectateOpeningId, spectateFromFen ? spectateFen : null)}>Watch Again</button>
                  {/* The finished game, graded in Game Review; a game from a
                      pasted position can't go there, so it gets Analyze. */}
                  {spectateFromFen ? (
                    <button className={"btn" + (analyzing ? "" : " ghost")} onClick={toggleAnalyze}>
                      {analyzing ? (analysisBusy ? "Analyzing…" : "Analyzing") : "Analyze"}
                    </button>
                  ) : (
                    <button className="btn ghost" onClick={reviewSpectateGame}>Review this game</button>
                  )}
                </>
              ) : spectatePaused ? (
                <>
                  <button className="btn gold" onClick={resumeSpectate}>Resume</button>
                  <button className={"btn" + (analyzing ? "" : " ghost")} onClick={toggleAnalyze}>
                    {analyzing ? "Analyzing" : "Analyze"}
                  </button>
                </>
              ) : (
                <button className="btn ghost" onClick={pauseSpectate}>Pause</button>
              )}
              <button className="btn ghost" onClick={stopSpectate}>Stop watching</button>
            </div>
          )}
          {spectateMode && spectatePaused && analyzing && (
            <div className="status analyzeHint" style={{ fontSize: 11, opacity: 0.8 }}>
              Move any piece to explore. Resume discards exploratory moves and lets the bots continue
            </div>
          )}

          {/* In Your training he teaches: what to look for, hints, and why a
              move works or doesn't (utils/teach.js). */}
          {activePuzzle && coachLine && <BotBubble key={activePuzzle.id} line={coachLine} muted={!sfxOn} avatarSize={56} className="puzzleCoach" />}

          {/* After a wrong move, outside a live Rush: what's wrong with it. */}
          {activePuzzle && canExplain && !coachLine && (
            whyText && whyText !== "loading"
              ? <p className="whyWrong" role="status">{whyText}</p>
              : <button type="button" className="rushTextLink whyLink" onClick={showWhy} disabled={whyText === "loading"}>{whyText === "loading" ? "Checking…" : "Why was that wrong?"}</button>
          )}

          {activePuzzle && training && !rushMode && (
            <div className="ctrls puzzleCtrls">
              {!puzzleSolved && !solutionShown
                ? <button className="btn ghost" onClick={hintPuzzle}>{["Hint", "Which piece?"][hints] ?? "Show solution"}</button>
                : solutionShown && <button className="btn ghost" onClick={() => startPuzzle(activePuzzle)}>Try again</button>}
              {(puzzleSolved || solutionShown) && training.queue.length > (solutionShown ? 1 : 0) && (
                <button className={"btn " + (solutionShown ? "ghost" : "gold")} onClick={startTraining}>Next puzzle</button>
              )}
              <button className={"btn " + (puzzleSolved && !solutionShown && !training.queue.length ? "gold" : "ghost")} onClick={openTraining}>{training.queue.length ? "Back" : "Done"}</button>
            </div>
          )}

          {activePuzzle && missMode && !rushMode && !rankMode && (
            <div className="ctrls puzzleCtrls">
              {!puzzleSolved && !solutionShown
                ? <button className="btn ghost" onClick={hintPuzzle}>{["Hint", "Which piece?"][hints] ?? "Show solution"}</button>
                : solutionShown && <button className="btn ghost" onClick={() => startPuzzle(activePuzzle)}>Try again</button>}
              {missesLeft > (puzzleSolved && !solutionShown ? 0 : 1) && (
                <button className={"btn " + (puzzleSolved && !solutionShown ? "gold" : "ghost")} onClick={practiceMisses}>Next ({missesLeft - (puzzleSolved && !solutionShown ? 0 : 1)} more)</button>
              )}
              <button className="btn ghost" onClick={() => openTraining}>Back</button>
            </div>
          )}

          {activePuzzle && rankMode && !rushMode && (
            <div className="ctrls puzzleCtrls">
              {rankDone && !rankDone.solved && <button className="btn ghost" onClick={showRankSolution}>Show solution</button>}
              {rankDone && !rankDone.solved && <button className="btn ghost" onClick={() => startPuzzle(activePuzzle)}>Try again</button>}
              {rankDone && <button className="btn gold" onClick={startRankPuzzle} disabled={rankLoading}>{rankLoading ? "Finding one…" : "Next puzzle"}</button>}
              <button className="btn ghost" onClick={() => { if (rankDone) { exitPuzzle(); setSiteView("puzzlesHome"); } else setLeaveRank(true); }}>Back</button>
              <ConfirmModal
                open={leaveRank}
                title="Leave this puzzle?"
                text="A rated puzzle left before it's solved counts as a miss on your puzzle rating."
                yesLabel="Leave"
                onYes={() => { setLeaveRank(false); exitPuzzle(); setSiteView("puzzlesHome"); }}
                onCancel={() => setLeaveRank(false)}
              />
            </div>
          )}

          {activePuzzle && !rushMode && !rankMode && !missMode && !training && (
            <div className="ctrls puzzleCtrls">
              {/* Solved, the daily puzzle offers Share in Retry's place: a fourth
                 button would push Back onto a line of its own. */}
              {/* Unsolved there is nothing to retry (a wrong move goes back by
                 itself), so the answer is offered in that place. */}
              {!puzzleSolved && !solutionShown ? (
                <button className="btn ghost" onClick={showRankSolution}>Show solution</button>
              ) : puzzleSolved && !solutionShown && !puzzleBand ? (
                <ShareScoreButton kind="daily" path="/daily" text={dailyShareText(currentStreak(dailyStreak, utcDay()))} onFallback={setShareLinkFallback} />
              ) : (
                <button className="btn ghost" onClick={() => startPuzzle(activePuzzle)}>Retry</button>
              )}
              {/* After the Daily Puzzle, more puzzles means Puzzle Rank (rated, at your level). */}
              <button className={"btn " + (puzzleSolved && !solutionShown ? "gold" : "ghost")} onClick={startRankPuzzle} disabled={rankLoading}>{rankLoading ? "Finding one…" : "Puzzle Rank"}</button>
              <button className="btn ghost" onClick={() => { exitPuzzle(); setSiteView("puzzlesHome"); }}>Back</button>
            </div>
          )}

          {activePuzzle && rushMode && !rushResult && (
            <div className="ctrls puzzleCtrls">
              <button className="btn ghost" onClick={endRush}>End Rush</button>
            </div>
          )}

          {/* Once a run has ended, End Rush no longer applies -- Results
             brings the heartbreak screen back if it's been dismissed
             (never shown alongside it, no redundant control), Puzzles
             actually leaves. Not shown during a missed-puzzle attempt --
             that gets its own row below instead. */}
          {activePuzzle && rushMode && rushResult && !missedAttempt && (
            <div className="ctrls puzzleCtrls">
              {!rushSummaryOpen && (
                <button className="btn ghost" onClick={() => setRushSummaryOpen(true)}>Results</button>
              )}
              <button className="btn ghost" onClick={exitRush}>Back</button>
            </div>
          )}

          {/* Attempting a puzzle from the heartbreak screen's missed-
             puzzle stepper -- Exit goes back to the summary (with the
             other missed puzzles still there), not out of the rush. */}
          {activePuzzle && missedAttempt && (
            <div className="ctrls puzzleCtrls">
              {solutionShown || puzzleSolved
                ? <button className="btn ghost" onClick={() => startPuzzle(missedAttempt)}>Retry</button>
                : <button className="btn ghost" onClick={showRankSolution}>Show solution</button>}
              <button className={"btn" + (analyzing ? "" : " ghost")} onClick={toggleAnalyze}>
                {analyzing ? (analysisBusy ? "Analyzing…" : "Analyzing") : "Analyze"}
              </button>
              <button className="btn ghost" onClick={exitMissedAttempt}>Back to results</button>
            </div>
          )}

        </div>
      </div>

      {/* Puzzle Rush results (2026-11-24 redesign: a plain card like the rest
         of the site; the shattered-heart screen is gone). Closing it keeps
         the final position on the board, and Results brings it back. The
         run's puzzles are all there to open again, misses ticked off once
         solved. Guarded outside Modal because rushResult is null otherwise. */}
      {rushMode && rushResult && rushSummaryOpen && (
        <Modal open onClose={hideRushSummary} closeLabel="Close results" maxWidth={400} style={{ width: "min(400px, 92vw)", minWidth: undefined, color: "var(--white)" }}>
          <div className="boxHead raceTitle">{rushRace ? raceResult(rushRace, rushResult.solved) : `Puzzle Rush · ${RUSH_DURATIONS.find(d => d.seconds === rushDuration)?.label}`}</div>
          <p className="rushReason" role="status">
            {rushResult.reason === "time" ? "Time's up." : rushResult.reason === "ended" ? "You ended the run." : "Three misses end the run."}
          </p>
          <div className="rushScore">
            <span className="rushScoreNum">{rushResult.solved}</span>
            <span className="rushScoreLbl">solved</span>
          </div>
          <p className={"rushBestLine" + (rushResult.newBest ? " new" : "")}>
            {rushRace ? `${rushRace.name} solved ${rushRace.solved} · ` : ""}{rushResult.newBest ? "New best!" : `Your best: ${rushResult.best ?? 0}`}
          </p>
          {rushLog.length > 0 && <RushTiles log={rushLog} done={rushMissedSolved} onOpen={(entry) => reviewMissedPuzzle(entry.puzzle)} />}
          <button type="button" className="btn gold" style={{ width: "100%" }} onClick={playAgain} disabled={rushLoading}>{rushLoading ? "Getting puzzles…" : "Play again"}</button>
          <div className="rushEndLinks">
            {/* Runs with no clock aren't on a leaderboard. */}
            {rushDuration != null && <button type="button" className="btn ghost" onClick={() => openLeaderboard(rushDuration)}>Leaderboard</button>}
            {rushResult.solved > 0 && (
              <ShareScoreButton kind="rush" path={rushResult.share ?? "/rush"} label={rushResult.share ? "Challenge" : "Share"} text={rushShareText(rushResult.solved, rushDuration, !!rushResult.share)} onFallback={setShareLinkFallback} />
            )}
            <button type="button" className="btn ghost" onClick={exitRush}>Done</button>
          </div>
        </Modal>
      )}

      {heartbreak && replayAudio && (
        <Suspense fallback={null}>
          <HeartbreakReplay story={heartbreak} moves={moveList} color={playerColor} pieceSrc={pieceImgSrc} boardColors={boardColors}
            soundOn={sfxOn} audioCtx={replayAudio.ctx} onClose={() => setReplayAudio(null)} />
        </Suspense>
      )}

      <Modal open={nameEditOpen} onClose={() => setNameEditOpen(false)} closeLabel="Close" zIndex={51}>
            <div className="boxHead" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              Your Name
            </div>
            <div className="pv" style={{ fontSize: 12, opacity: 0.85 }}>
              Other players see this name.
            </div>
            <input
              type="text" value={nameDraft} maxLength={24} placeholder="Challenger"
              onChange={e => setNameDraft(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && nameIsClean(nameDraft)) saveDisplayName(); }}
              className="modalInput"
            />
            {!nameIsClean(nameDraft) && <p className="m-0 text-sm" role="alert" style={{ color: "var(--magenta)" }}>{BAD_NAME}</p>}
            <button className="btn gold" disabled={!nameIsClean(nameDraft)} onClick={saveDisplayName}>Save</button>
      </Modal>

      <Modal open={!!shareLinkFallback} onClose={() => setShareLinkFallback(null)} closeLabel="Close" zIndex={51} maxWidth={400}>
            <div className="boxHead" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              Share
            </div>
            <div className="pv" style={{ fontSize: 12, opacity: 0.85 }}>
              Couldn't copy automatically. Tap the link below to select it, or hit Copy.
            </div>
            <input
              type="text" readOnly value={shareLinkFallback || ""}
              onFocus={e => e.target.select()}
              className="modalInput sm"
            />
            <button className="btn gold" onClick={async () => {
              try {
                await navigator.clipboard.writeText(shareLinkFallback);
                setShareLinkFallback(null);
                setShareToast("Link copied. Send it to a viewer!");
                setTimeout(() => setShareToast(null), 2500);
              } catch { /* still selectable in the input above */ }
            }}>Copy</button>
      </Modal>

    </div>
  );
}
