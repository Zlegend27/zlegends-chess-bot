import { useState, useRef, useCallback, useEffect, useLayoutEffect, useMemo, lazy, Suspense } from "react";
import InstallSheet from "./components/InstallSheet";
import PickNameSheet from "./components/PickNameSheet";
import { installOffered } from "./utils/install";
import {
  createEngine, EMPTY, WK, M64TO120, M120TO64,
  mFrom, mTo, mFlags, MATE,
} from "./engine/chessEngine";
import HomePage from "./components/HomePage";
import { AppHeader, BottomBar } from "./components/AppNav";
import PlayPage from "./components/PlayPage";
import TacticaLoading from "./tactica/TacticaLoading";
import { currentStreak, nextStreak, utcDay } from "./utils/dailyStreak";
import { historyStep, pathForView, sectionForView, viewForPath, hiddenHeadingFor, setPageTitle, titleFor } from "./utils/routes";
import { courseForPath } from "./data/openingPages";
import { gameLineBank, pickGameLine, pickOpeningLine, pickPostGameLine } from "./utils/botLines";
import { signOut, watchAuthState, accountProfile, accountInfo, saveAccountName, accountRating, saveAccountRating } from "./utils/auth";
import { storedSession } from "./utils/restApi";
import { syncTacticaAccount } from "./tactica/accountSync";
import { openSignIn, nudgeAccount } from "./utils/signInPrompt";
import { UNRATED_ELO } from "./utils/lobby";
import { track } from "./utils/track";
import { registerSfx } from "./utils/sfxBridge";
import { SAVE_KEY as RANK_KEY, loadState as loadRankState, applyResult as applyRankResult, pickNext as pickRankPuzzle, aimFor as rankAim } from "./utils/puzzleRank";
import { poolNear, expandPuzzle } from "./tactica/puzzlePool";
import { syncRank, pushRank } from "./utils/puzzleRankSync";
import { createRushFeed, warmRush } from "./utils/rushFeed";
import { DEFAULT_RUSH_SECONDS } from "./utils/rushDurations";
import { afterPuzzle, loadTraining, saveTraining, todaysTraining, trainingDone } from "./utils/training";
import { ownReport, trainable } from "./utils/reportGames";
import { SYNCED, followAccount, progressSettled } from "./utils/progressSync";
import { noteProgress } from "./utils/progressNote";
import { pauseReport } from "./utils/reportPause";
import { racePath, readRace, withoutRace } from "./utils/rushRace";
import { addMiss, clearMiss, loadMisses, nextMiss } from "./utils/missedPuzzles";
import { whyRight, whyWrong } from "./utils/whyWrong";
import { moveBySan, uciOf } from "./utils/chessMoves";
import { coachText, moveText, nextMoveOf } from "./utils/teach";
import { MATE_FX_MS } from "./hooks/useMateShatter";
import { claimAnonymousData } from "./utils/accountMigration";
import { loadSetting, saveSetting } from "./utils/storage";

import { getUiTheme } from "./utils/uiTheme";
import { CURRENT_LIST_VERSION, DIFFICULTIES, LEVELS_BY_STRENGTH, levelIdxFor, savedLevelIdx } from "./utils/difficulties";
import { RANK_BOT_DEFAULT_ELO, RANK_BOT_OPENING_PLIES, RANK_BOT_MIN_TRACKED_MOVES, RANK_BOT_ASSESSMENT_EVERY, nextRankRating } from "./utils/rankBotMath";
import { BALANCED, randomStyle, byStyle, pickPersonality } from "./utils/personalities";
import { detectOpening } from "./utils/openingDetect";
import { todayKey, dailyPuzzle, loadDailyPuzzle } from "./utils/dailyPuzzle";
import { materialState } from "./utils/material";
import { RECHECK_LOSS, gameAccuracies, accuracyParam, readAccuracyParam } from "./utils/reviewScoring";
import { flashback, loadMemory, memoryFromHistory, rememberable, resultFor, saveMemory } from "./utils/rankBotMemory";
import { readRankBotTest } from "./utils/rankBotTest";
import { judgePuzzleMove } from "./utils/puzzleSession";
import { clearLiveGame, isResumable, loadLiveGame, saveLiveGame } from "./utils/liveGame";
import { reloadIfStaleBuild } from "./utils/staleBuild";
import { pendingInvite } from "./utils/invite";
import { restoredSeat } from "./utils/lobby";
import { gradeGame } from "./utils/gradeGame";
import { buildPgn, parsePgnMoves, replayForeignPgn, parsePgnHeaders, countPgnGames, describePasteProblem, reviewInfoFromHeaders, exporterSide } from "./utils/pgn";
import { encodeGame, decodeGame, getSharedHash, replayIntoEngine } from "./utils/share";
import { getPieceSet, loadPieceSet, PIECE_SETS } from "./utils/pieceSets";
import { getBoardColor } from "./utils/boardColors";
import { fetchRecentGames, opponentName, saveGame } from "./utils/gameHistory";
import { getDisplayName, setDisplayName } from "./utils/playerIdentity";
import { submitRushScore } from "./utils/leaderboard";
import { loadLeaderboardPage, loadPuzzlesHomePage, loadLessonsPage, loadGameReviewPage, loadModePages, loadProfilePage, loadLegalPage, loadGuidesPage, loadGameHistoryPage, loadAvatarBuilderPage, loadSelfPlayPage, loadPlayView, loadBlindTrainerPage, loadLobbyPage , lazyPage } from "./pageLoaders";
const LeaderboardPage = lazyPage(loadLeaderboardPage);
const PuzzlesHomePage = lazyPage(loadPuzzlesHomePage);
const LessonsPage = lazyPage(loadLessonsPage);
const FeedbackModal = lazy(() => import("./components/FeedbackModal"));
const GameReviewPage = lazyPage(loadGameReviewPage);
const AppPopups = lazy(() => import("./components/AppPopups"));
const ModePages = lazyPage(loadModePages);
const ProfilePage = lazyPage(loadProfilePage);
const LegalPage = lazyPage(loadLegalPage);
const GuidesPage = lazyPage(loadGuidesPage);
const GameHistoryPage = lazyPage(loadGameHistoryPage);
const AvatarBuilderPage = lazyPage(loadAvatarBuilderPage);
const LobbyPage = lazyPage(loadLobbyPage);
const SelfPlayPage = lazyPage(loadSelfPlayPage);
const PlayView = lazyPage(loadPlayView);
import { findHeartbreak } from "./replay/heartbreak";
import { syncRankBotToSupabase, fetchRankBotFromSupabase, logRankBotMove } from "./utils/rankBot";
import { ENGINE_VERSION } from "./utils/version";
import { OPENINGS } from "./utils/openings";
import { fullMoves } from "./utils/moveNumber";
import { gameResult } from "./utils/gameResult";
import GradeMark from "./components/GradeMark";
import AnalysisPanel from "./components/AnalysisPanel";
import useMusic from "./hooks/useMusic";
import { avatarFromSession, saveAvatar, claimLocalAvatar, hasLocalAvatar } from "./utils/avatar";
import { isNotMe, isSameName, linkFor, linkNeedsSaving, normalizeLink, saveLink } from "./utils/chesscomLink";
import { fetchSavedReview, markPracticed, restoreGrades, saveReview, slipPlies, takeHeldReview } from "./utils/savedReviews";
import { useSavedReview } from "./hooks/useSavedReview";
import { arrowGeometry as arrowGeometryFor, arrowPoint as arrowPointAt } from "./utils/arrowGeometry";
import { loadEcoOpenings, detectEcoOpening } from "./utils/ecoOpenings";
import { loadBook, bookPlyCount, fensOf } from "./utils/bookMoves";
import { engineSearch, restEngine, warmEngine } from "./engine/searchWorker";
import { stockfishBestMove, stockfishInTime, stockfishAnalyze, warmUpStockfish, isStockfishWarm } from "./engine/stockfishEngine";
import "./tokens.css";
import "./App.css";

/* Loaded on demand: blind mode brings its own parser/describer/speech
   stack, none of which the main board ever needs. */
const BlindTrainerPage = lazyPage(loadBlindTrainerPage);
/* The characters' models come with the page, so no board is ever shown
   without them (loadCarved gives up quietly on a dead connection). */
let tacticaOpens = null; // the mode it is about to open in (see headStart)
const TacticaPage = lazy(() => Promise.all([
  import("./tactica/TacticaPage"),
  import("./tactica/pieces/carved.js").then((m) => m.loadCarved()),
  import("./tactica/headStart.js").then((m) => m.headStart(tacticaOpens)),
]).then(([page]) => page));

const FILES = "abcdefgh";
const PIECE_NAME = { 1: "pawn", 2: "knight", 3: "bishop", 4: "rook", 5: "queen", 6: "king" };

/* "book" = memorized theory (tagged via the ECO line data, not engine
   judgment); "miss" = the opponent just blundered and this move let the
   punishment slip -- chess.com's vocabulary, and the distinction players
   actually learn from: a miss is a found-nothing, not a played-badly. */
/* The bot's remark goes after this many plies, and he nags a player who has
   been thinking for this long. */
const LINE_PLIES = 6;
const SLOW_MS = 40000;
/* Rank Bot first: he's the one to suggest. */
const PLAY_LEVELS = LEVELS_BY_STRENGTH
  .map((idx) => { const d = DIFFICULTIES[idx]; return d.id === "rank" ? { label: "Zlegend2700 (Rank Bot)", suggested: true, idx } : { label: d.label, idx }; })
  .sort((a, b) => Number(!!b.suggested) - Number(!!a.suggested));

const formatClock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
/* Matches the .15s used for the app's other quick UI transitions. */
const PIECE_SLIDE_MS = 150;
/* Watch Bots: the pause between the bots' moves, in ms. */
const SPECTATE_SPEEDS = { fast: 150, normal: 600, slow: 1600 };
/* Where the phone's Back goes from a page inside a section (see onPopState). */
/* Every address the board can have (see the board-address effect). */
const BOARD_PATHS = ["/game", "/daily", "/ranked", "/rush", "/watch", "/review", "/openings"];
const BACK_PARENT = { ranked: "puzzlesHome", rush: "puzzlesHome", openings: "lessons", watch: "playHub", lobby: "playHub", avatar: "profile" };
/* Settings > Piece movement: how long a move slides on the board. */
const PIECE_SPEEDS = { normal: PIECE_SLIDE_MS, slow: 320, off: 0 };
/* The board part of the engine's FEN: which position an analysis arrow
   was worked out for. */
const posKey = (eng) => eng.fen().split(" ").slice(0, 2).join(" ");
/* How long the board waits in a puzzle: before the reply, and before the
   next Rush puzzle after a solve or a miss. Short in a Rush, where the clock
   is running. */
const REPLY_MS = 500, RUSH_REPLY_MS = 300, RUSH_NEXT_MS = 250, RUSH_MISS_MS = 700;
const ENGINE_REST_MS = 15000;

export default function ZlegendsBot() {
  const initialHash = useRef(getSharedHash()).current;
  const initialShared = useRef(initialHash ? decodeGame(initialHash) : null).current;
  /* A shared game's own /g/ link, kept as the address while it's shown. */
  const sharedPathRef = useRef(initialShared && window.location.pathname.startsWith("/g/") ? window.location.pathname : null);
  /* A shared game link (?/#g=...) always drops straight into Play with
     that game loaded -- a viewer clicking a friend's shared link should
     never have to click through the home page first to see the position
     they were sent. */
  const [siteView, setSiteView] = useState(() => (initialShared ? "play" : viewForPath(window.location.pathname)));
  const siteViewRef = useRef(siteView);
  siteViewRef.current = siteView;

  const initRef = useRef(null);
  if (!initRef.current) {
    const engine = createEngine();
    const saved = initialShared ? null : loadLiveGame();
    const line = initialShared ? initialShared.moveList : isResumable(saved) ? saved.moves : [];
    const applied = replayIntoEngine(engine, line).applied;
    const resumed = isResumable(saved) && applied.length === line.length ? saved : null;
    if (saved && !resumed) { engine.reset(); applied.length = 0; }
    initRef.current = { engine, applied, resumed, expired: saved && !resumed ? saved : null };
  }
  const eng = initRef.current.engine;
  const resumed = initRef.current.resumed;

  /* Standard (the familiar tournament pieces) unless the player picked another set. */
  const [pieceSetId, setPieceSetId] = useState(() => loadSetting("pieceSet", "standard"));
  const [boardColorId, setBoardColorId] = useState(() => loadSetting("boardColor", "default"));
  /* Single source of truth for the app-wide light theme, Sweetheart's, chosen
     in Settings and independent of the board and pieces (see tokens.css's
     [data-theme="sweetheart"] block and getUiTheme in utils/uiTheme.js). It
     used to follow her board color, so anyone on that board starts light.
     Mirrored onto the real document root (not just .root's className)
     because Home/Leaderboard/Lessons render as separate top-level trees
     outside .root's subtree and still need the palette to cascade. */
  const [sweetheart, setSweetheart] = useState(() => loadSetting("lightTheme", boardColorId === "sweetheart"));
  const chooseTheme = (light) => { setSweetheart(light); saveSetting("lightTheme", light); };
  useEffect(() => {
    document.documentElement.dataset.theme = sweetheart ? "sweetheart" : "";
  }, [sweetheart]);
  const uiT = getUiTheme(sweetheart);
  const [musicOpen, setMusicOpen] = useState(false);
  /* Blind Chess (the voice game and the trainer) is its own page; music
     pauses while it's open so the coach can be heard. */
  const blindOpen = siteView === "blind";
  /* Which screen /blind opens on: the trainer's menu, or straight into the
     voice game (from Play's Blind Chess card). */
  /* The openings library's "Courses" tab: open Learn on the Opening Trainer. */
  const [trainerStart, setTrainerStart] = useState(false);
  /* Learn opens on Your training: on the way back from one of its puzzles. */
  const [trainingStart, setTrainingStart] = useState(false);
  const [blindStart, setBlindStart] = useState("home");
  const { volume, audio, musicSource, mp3Tracks, mp3Idx, mp3Duration, mp3CurrentTime, mp3Buffering, mp3Shuffle, trackName, setMusicSource, toggleShuffle, sfxOn, toggleSfx, pickMp3Track, toggleMusic, nextTrack, prevTrack, onVolume, seekMp3, fmtTime, isMp3Source, jbTrackLabel, jbPlaying, jbDisabled } = useMusic({ musicOpen, blindOpen });
  registerSfx(audio); // lets the lesson-style boards (1v1, Play with yourself) play the checkmate sound
  /* The eval bar is off unless the player turns it on in Settings. (A new
     key, evalBarOn, so everyone started with it hidden when this changed.) */
  const [hideEvalBar, setHideEvalBar] = useState(() => !loadSetting("evalBarOn", false));
  const [ecoData, setEcoData] = useState(null);
  /* The full ECO book is a ~480KB chunk that only matters once there's a
     game to name openings for -- don't make home-page visitors download
     it. detectOpening (the small built-in book) covers the gap while it
     streams in after the player first enters the play view. */
  useEffect(() => {
    if (siteView !== "play" || ecoData) return;
    loadEcoOpenings().then(setEcoData, () => { /* the small book names openings until the next visit to the board */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteView]);
  /* warmUpStockfish() has existed since this engine was added specifically
     to avoid the first bot move absorbing the whole WASM download+init --
     but nothing was actually calling it, so it was dead code and every
     new player's first move (default difficulty is "2000 Elo", a
     Stockfish tier) paid that stall in full. Same defer-until-play timing
     as the ECO book above; the existing "Zlegend2700 is calculating…"
     thinking state already covers the rare case someone moves faster than
     a small single-threaded WASM build can finish loading. */
  /* Tracked in state so the status line can switch from "warming up" to
     "calculating" once the engine is ready -- the worker boots outside
     React, so nothing else would re-render the moment it finishes. */
  const [engineWarm, setEngineWarm] = useState(() => isStockfishWarm());
  const pieceImgSrc = (type, isWhite) => getPieceSet(pieceSetId).svgUrl(type, isWhite);
  /* Standard and Wood load on demand (see pieceSets.js); redraw once ready. */
  const [, setPieceSetLoads] = useState(0);
  useEffect(() => { loadPieceSet(pieceSetId).then(() => setPieceSetLoads((n) => n + 1)); }, [pieceSetId]);
  /* Read once, before the "mark visited" effect below flips the flag --
     HomePage's welcome beat needs to know if this is a genuine first
     visit, independent of whether theme-music autoplay is armed (that
     one also requires musicSource === "chiptune"). */
  const isFirstVisitRef = useRef(!loadSetting("visitedBefore", false));
  /* A brand-new visitor arriving on Home gets a one-screen welcome, once. */
  /* Flips for every first-time visitor once this render has read it. It also
     arms the first-visit theme music (see hooks/useMusic.js), which reads
     the flag before this effect runs. */
  useEffect(() => {
    saveSetting("visitedBefore", true);
  }, []);

  /* The homemade engine's searches run in a worker (engine/searchWorker.js),
     so they never block the sound or the page. It carries the ~500KB opening
     book, so it starts on the way into a game (see boardIs) rather than on every
     page load. */
  /* Away from the board, it and Rank Bot's model are put down: together they
     hold a few hundred MB, and an iPhone short of memory reloads the page.
     Straight away for Chess Tactica, which needs the room; elsewhere after a
     moment, in case the player comes right back. */
  const shadowBotRef = useRef(null); // the module, once Rank Bot has played
  useEffect(() => {
    if (siteView === "play") {
      if (shadowStateRef.current) shadowBotRef.current?.warmMaia();
      return undefined;
    }
    const t = setTimeout(() => { restEngine(); shadowBotRef.current?.restMaia(); }, siteView === "tactica" ? 0 : ENGINE_REST_MS);
    return () => clearTimeout(t);
  }, [siteView]);
  const runSearch = useCallback((searchMoveList, timeMs, blunderChance = 0, opts = {}) => engineSearch({
    moveList: searchMoveList, timeMs, blunderChance,
    personality: opts.personality, useBook: !!opts.useBook, bookStyle: opts.bookStyle || null, startFen: opts.startFen || null,
  }), []);

  const [, force] = useState(0);
  const rerender = () => force(n => n + 1);
  const [mode, setMode] = useState(initialShared ? "replay" : "play");
  const [replayFull, setReplayFull] = useState(initialShared ? initialShared.moveList : []);
  const [replayIndex, setReplayIndex] = useState(initialShared ? initialShared.moveList.length : 0);
  const [replayPlaying, setReplayPlaying] = useState(false);

  const [playerColor, setPlayerColor] = useState(initialShared ? initialShared.playerColor : resumed?.color ?? 1);
  const [selected, setSelected] = useState(-1);
  const [targets, setTargets] = useState([]);
  const [lastMove, setLastMove] = useState(() => {
    const applied = initRef.current.applied;
    if (!applied.length) return null;
    const last = applied[applied.length - 1];
    return { from: mFrom(last), to: mTo(last) };
  });
  const [moveList, setMoveList] = useState(() => initialShared ? initialShared.moveList : resumed?.moves ?? []);
  const moveListRef = useRef(moveList);
  moveListRef.current = moveList;
  const [thinking, setThinking] = useState(false);
  const [info, setInfo] = useState(null);
  const [result, setResult] = useState(null);
  /* ZLEGEND2700's post-game one-liner -- picked once when `result`
     transitions from null to a real result object (a fresh object every
     time a game actually ends), not recomputed on unrelated re-renders.
     Deliberately cheap: no move grading involved (that's a whole
     Stockfish pass now), just the final result + material + which
     "personality of the day" the bot was playing as. */
  const [botLine, setBotLine] = useState(null);
  const [mateFx, setMateFx] = useState(null);
  const [promo, setPromo] = useState(null);
  const [colorPick, setColorPick] = useState(false);
  /* Inline "abandon this game?" step before New wipes a game that's
     actually in progress -- New used to jump straight to the color
     picker regardless, so one misclick could lose a real game with zero
     warning. Only gates past a few opening moves (nothing worth losing
     yet before that) and skips entirely once the game already ended
     (New after checkmate isn't "abandoning" anything). */
  const [newGameConfirm, setNewGameConfirm] = useState(false);
  const [difficultyIdx, setDifficultyIdx] = useState(() => {
    /* Nobody who hasn't picked a level has one saved: they get Rank Bot. */
    const stored = loadSetting("difficultyIdx", null);
    const saved = stored == null ? levelIdxFor("Rank Bot") : savedLevelIdx(stored, loadSetting("levelListVersion", 0));
    if (stored != null) saveSetting("difficultyIdx", saved);
    saveSetting("levelListVersion", CURRENT_LIST_VERSION);
    const level = resumed ? levelIdxFor(resumed.label) : -1;
    return level >= 0 ? level : saved;
  });
  const [gameStyle, setGameStyle] = useState(() => (resumed?.style ? byStyle(resumed.style) : randomStyle()));
  const [evalCp, setEvalCp] = useState(() => eng.evalWhite());
  const [hintMove, setHintMove] = useState(null);
  const [hinting, setHinting] = useState(false);
  const [reviewIndex, setReviewIndex] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [moveGrades, setMoveGrades] = useState(null);
  /* Everything else gradeMoves computes along the way, kept instead of
     discarded: per-ply eval scores (side-to-move perspective, length
     N+1) drive the eval graph + accuracy numbers, bestSans powers the
     "best was X" coaching line on graded mistakes. */
  const [gradeDetail, setGradeDetail] = useState(null);
  /* Practice-your-mistakes drill state: { queue, idx, feedback, revealed,
     done } while a drill is running, null otherwise. See startPractice. */
  const [practice, setPractice] = useState(null);
  const [grading, setGrading] = useState(false);
  const [gradeProgress, setGradeProgress] = useState(0);
  const [rechecking, setRechecking] = useState(false);
  const [gradeStopped, setGradeStopped] = useState(false);
  /* Bumped whenever the game grading was analyzing gets replaced out from
     under it (new game, undo, a fresh pasted PGN) -- gradeMoves checks
     this after every await and abandons silently if it's changed, so a
     slow in-flight run from a previous game can't land its grades on
     whatever's on the board now. */
  const gradeRunIdRef = useRef(0);
  const [pastedGame, setPastedGame] = useState(false);
  /* Who played and how it ended, for a game opened in Game Review. Without
     this the cards would label someone else's game as Zlegend2700 vs you. */
  const [reviewInfo, setReviewInfo] = useState(null);
  const [bestArrow, setBestArrow] = useState(null);
  const [analysisBusy, setAnalysisBusy] = useState(false);
  const [analysisExtra, setAnalysisExtra] = useState([]);
  const [posVersion, setPosVersion] = useState(0);
  const [shareToast, setShareToast] = useState(null);
  const [shareLinkFallback, setShareLinkFallback] = useState(null);
  const [pgnToast, setPgnToast] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  /* Feedback (profile menu): report a bug or send an idea. */
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  /* A 1v1 match is being played (PvpMatch reports it). */
  const [pvpLive, setPvpLive] = useState(false);
  const openInstall = (from) => { track("install_open", { from }); setInstallOpen(true); };
  const openSettings = () => setSettingsOpen(true);
  /* Sign-in: Google, Discord or an email code (see utils/auth.js, SignInSheet). watchAuthState fires once
     immediately with whatever session already exists (page reload after
     a previous sign-in), then again on every future sign-in/out --
     session is the single source of truth `profile` and the account
     modal below are derived from. */
  const [session, setSession] = useState(null);
  useEffect(() => watchAuthState(setSession), []);
  const baseProfile = accountProfile(session);
  const account = accountInfo(session);
  /* Folds this browser's anonymous client_id data (Rank Bot rating, game
     history, Rush scores) onto the account, so a returning player who just
     signed in doesn't look like they're starting from zero. */
  useEffect(() => {
    if (session?.user?.id) claimAnonymousData(session.user.id);
  }, [session?.user?.id]);
  /* Someone opened a friend's 1v1 invite link, then signed in (which brings
     them back to Home): take them on to the lobby, where they're seated at
     their friend's table (utils/invite.js). The same for someone with an
     invite still open who left to send it and whose phone closed the app
     meanwhile (an installed app reopens on Home): back to their table. */
  useEffect(() => {
    if (!session?.user?.id) return;
    const to = pendingInvite() || restoredSeat(loadSetting("pvpActiveSeat", null)) ? "lobby"
      : pendingInvite("tactica") || restoredSeat(loadSetting("tacticaPvpActiveSeat", null)) ? "tactica" : null;
    if (to) setSiteView((v) => (v === "home" ? to : v));
  }, [session?.user?.id]);
  /* Which Tactica mode to open directly (the Puzzles tab opens "blitz"). */
  const [tacticaStart, setTacticaStart] = useState(null);
  const closeMusic = () => setMusicOpen(false);
  const closeSettings = () => setSettingsOpen(false);

  /* Keeps the address bar in step with siteView, and lets the back gesture
     drive siteView. See historyStep for why back only ever goes one step.
     Landing straight on a page puts Home underneath it, so that one step
     exists from the start. */
  const firstRouteRef = useRef(true);
  /* Set by a page that handles Back itself (see onPopState). */
  const backInterceptRef = useRef(null);
  const innerViewRef = useRef("home");
  useEffect(() => {
    /* An opening's own address (/openings/vienna-game) is Learn too, and
       stays as it is: LessonsPage keeps it in step with the open course. */
    /* An opening's or a guide's own address stays as it is. */
    const onCoursePage = (siteView === "lessons" && !!courseForPath(window.location.pathname)) || (siteView === "guides" && window.location.pathname.startsWith("/guides/"));
    const keepShared = siteView === "play" && !!sharedPathRef.current && window.location.pathname === sharedPathRef.current;
    /* A friend's race stays in the address only until it starts. */
    const search = siteView === "rush" ? window.location.search : withoutRace(window.location.search);
    const url = (onCoursePage || keepShared ? window.location.pathname : pathForView(siteView)) + search + window.location.hash;
    const onSubPage = !!history.state?.subPage;
    if (firstRouteRef.current) {
      firstRouteRef.current = false;
      if (siteView === "home" || onSubPage) return;
      history.replaceState(null, "", "/");
      history.pushState({ subPage: true }, "", url);
      return;
    }
    if (onCoursePage || keepShared || window.location.pathname === pathForView(siteView)) return;
    const step = historyStep(siteView, onSubPage);
    if (step === "back") history.back();
    else if (step === "push") history.pushState({ subPage: true }, "", url);
    else history.replaceState(siteView === "home" ? null : { subPage: true }, "", url);
  }, [siteView]);
  /* What gets used: one event per page opened, and per sign-in. */
  useEffect(() => {
    track("page", { view: siteView });
    /* A course page's title is the opening's (set by LessonsPage). */
    if (!(siteView === "lessons" && courseForPath(window.location.pathname)) && siteView !== "guides") setPageTitle(titleFor(siteView));
  }, [siteView]);
  const signedInId = session?.user?.id;
  /* Only a real sign-in during this visit: a visit that starts already
     signed in used to count too, so "sign-ins" were mostly signed-in visits
     (app_open's signedIn already counts those). */
  const signedInAtStartRef = useRef(null);
  if (signedInAtStartRef.current == null) signedInAtStartRef.current = !!storedSession();
  useEffect(() => {
    if (signedInId && signedInAtStartRef.current) return;
    if (signedInId) { signedInAtStartRef.current = true; track("sign_in", { providers: session.user.app_metadata?.providers ?? [] }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedInId]);
  /* Back is held only where leaving loses something: a game, a Rush, a
     game being watched. A single puzzle (today's, or Puzzle Rank) goes back
     like any page. */
  const holdBackRef = useRef(false);
  /* A puzzle on the board steps back to Puzzles, like its Back button, and
     an opening (its replay or Try the Opening) to the Openings Library. */
  const puzzleBackRef = useRef(null);
  const openingBackRef = useRef(false);
  /* The board's own address: /daily while today's puzzle is on it. */
  const boardPathRef = useRef("/game");
  const leaveActivityRef = useRef(null);
  useEffect(() => {
    const onPopState = () => {
      /* A page with its own screens (the Blind Chess Trainer, Chess Tactica)
         takes Back first: "stay" means it stepped back inside itself, so its
         own address goes back on; "moved" means it went somewhere itself.
         (Tactica used to fall into the stray-swipe rule below, which did
         nothing and changed the address to /game.) */
      const inner = backInterceptRef.current?.();
      if (inner === "stay") { history.pushState({ subPage: true }, "", pathForView(innerViewRef.current)); return; }
      if (inner === "moved") return;
      /* A stray edge swipe shouldn't pull anyone out of a game, so undo it.
         Leaving is still one tap away on the logo. */
      if (holdBackRef.current) {
        history.pushState({ subPage: true }, "", siteViewRef.current === "lobby" ? pathForView("lobby") : boardPathRef.current);
        return;
      }
      const view = viewForPath(window.location.pathname);
      /* A page inside a section steps back to that section (Ranked puzzles
         to Puzzles, the Openings Library to Learn...), like its own Back
         button, instead of jumping straight to Home. */
      const parent = puzzleBackRef.current ? puzzleBackRef.current : openingBackRef.current ? "openings" : BACK_PARENT[siteViewRef.current];
      if (parent && view === "home") {
        history.pushState({ subPage: true }, "", pathForView(parent));
        setMusicOpen(false);
        setSettingsOpen(false);
        leaveActivityRef.current();
        setTrainingStart(parent === "lessons" && !!puzzleBackRef.current);
        setSiteView(parent);
        return;
      }
      setMusicOpen(false);
      setSettingsOpen(false);
      /* Same exception as enterMode: Leaderboard and the board keep a Rush
         result alive so the player can step back to it. */
      if (view !== "leaderboard" && view !== "play") leaveActivityRef.current();
      setSiteView(view);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  const [displayName, setDisplayNameState] = useState(() => getDisplayName());
  const displayNameRef = useRef(displayName);
  displayNameRef.current = displayName;
  const [nameEditOpen, setNameEditOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const saveProfileName = (name) => {
    const saved = setDisplayName(name);
    setDisplayNameState(saved);
    saveAccountName(saved);
    /* Picked signed out: the person at this device chose it, not the last account. */
    saveSetting("nameOwner", session?.user?.id ?? null);
    /* Their entry on the Wall of Fame shows the new name. */
    if (rankBotGamesRef.current > 0) syncRankBotToSupabase({ rankElo: rankBotEloRef.current, rankGames: rankBotGamesRef.current, displayName: saved });
  };
  /* The name picked on the profile follows the account: logging in on a new
     device brings it along, and a name picked before logging in is kept. */
  const accountName = baseProfile?.chosenName;
  /* "nameOwner" is the account the device's name came from. A name left by
     another account that signed in here before isn't carried onto this one
     (on a shared device it used to be). */
  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid) return;
    const nameOwner = loadSetting("nameOwner", null);
    if (accountName) { if (accountName !== displayNameRef.current) setDisplayNameState(setDisplayName(accountName)); }
    else if (displayNameRef.current && (nameOwner == null || nameOwner === uid)) saveAccountName(displayNameRef.current);
    else if (displayNameRef.current) setDisplayNameState(setDisplayName(""));
    saveSetting("nameOwner", uid);
  }, [session?.user?.id, accountName]);
  /* Their Chess.com name and picture, if they've said which player they are,
     and the one picture they use everywhere. Both live on the account, or on
     this device while signed out, so a change there needs a fresh look. */
  const [, refreshMe] = useState(0);
  const link = linkFor(session);
  const avatar = avatarFromSession(session, link);
  const linkPlayer = async (player) => {
    const ok = await saveLink(player && normalizeLink(player), session);
    if (player) track("chesscom_link");
    refreshMe((n) => n + 1);
    return ok;
  };
  const savePicture = async (next) => {
    const ok = await saveAvatar(next, !!session?.user?.id);
    refreshMe((n) => n + 1);
    return ok;
  };
  const profile = baseProfile && { ...baseProfile, name: displayName || link?.username || baseProfile.name, chesscomUrl: link?.avatar ?? null };
  /* Signed out: who they've said they are, for their own screens. */
  const guest = { name: displayName || link?.username || "Challenger", avatarUrl: null, chesscomUrl: link?.avatar ?? null };
  const guestHasPicture = !session?.user?.id && (!!link?.avatar || hasLocalAvatar());
  /* Log-in: what they chose signed out goes onto the account, and a review
     that was waiting for it is saved. */
  const [unsavedReview, setUnsavedReview] = useState(null);
  const keepHeldReview = async (row, userId) => {
    const ok = !!(await saveReview(row, userId));
    setUnsavedReview(ok ? null : row);
    return ok;
  };
  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid) return;
    (async () => {
      await claimLocalAvatar(session);
      if (linkNeedsSaving(session)) await saveLink(linkFor(session), session);
    })();
    const held = takeHeldReview();
    /* Still on the board (logged in with an email code): it's saved there. */
    if (!held || siteViewRef.current === "play") return;
    keepHeldReview(held, uid).then(() => setSiteView("profile"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user?.id]);
  /* What to call the player on their own screens: the name they picked, else
     their Chess.com name, else their account's (the header and profile show
     the same one). Not for anyone else's: the lobbies get baseProfile, since
     a Chess.com name isn't proved just by saying so. */
  const playerName = displayName || link?.username || baseProfile?.name || "";
  /* Logged in without ever picking a name: ask once (PickNameSheet), on any
     page that isn't a game. */
  const [nameAskedFor, setNameAskedFor] = useState(() => loadSetting("nameAskedFor", null));
  const doneAskingName = () => { saveSetting("nameAskedFor", session.user.id); setNameAskedFor(session.user.id); };
  const askName = !!session?.user?.id && !accountName && !displayName && nameAskedFor !== session.user.id
    && !["play", "blind", "tactica"].includes(siteView) && !pvpLive;
  const playerNameRef = useRef(playerName);
  playerNameRef.current = playerName;
  /* The pencil on the game screen: the same save as the profile, so a
     signed-in name follows the account (it used to revert on reload). */
  const saveDisplayName = () => {
    saveProfileName(nameDraft);
    setNameEditOpen(false);
  };
  /* Leaderboard lives on its own page (LeaderboardPage.jsx), not a modal
     -- every "View Leaderboard" trigger should call this rather than
     opening an overlay, now and for any future leaderboard entry point.
     Back returns to whichever view the player actually came from (home
     tile vs the Rush modals on the play screen), not a hardcoded one. */
  const [leaderboardDuration, setLeaderboardDuration] = useState(DEFAULT_RUSH_SECONDS);
  const leaderboardReturnRef = useRef("puzzlesHome");
  /* Which leaderboard opens: "rush" (Puzzle Rush) or "tactica". */
  const [leaderboardBoard, setLeaderboardBoard] = useState("rush");
  const openLeaderboard = (duration, board = "rush") => {
    setLeaderboardDuration(duration);
    setLeaderboardBoard(board);
    leaderboardReturnRef.current = siteView === "leaderboard" ? leaderboardReturnRef.current : siteView;
    setSiteView("leaderboard");
  };
  /* One-time recalibration (v2): the original dial logic could only ever
     drift down -- its step-up bar sat under the probe searches' noise
     floor, confirmed from the logged rank_bot_moves data -- so anyone who
     never completed a full assessment restarts from the new, higher
     default rather than keeping a rating the old math dragged down. */
  /* Rank Bot's choices live in engine/shadowBot.js. This state is what it has
     learned about the player this session, and the private readout that
     ?rankbot=test shows under the board. */
  const [rankBotTest] = useState(readRankBotTest);
  const [rankTestNote, setRankTestNote] = useState(null);
  const shadowStateRef = useRef(null);
  /* The player's lead when he measured it (centipawns, by half-moves
     played), for the heartbreak replay after a loss. */
  const leadsRef = useRef(resumed?.leads ?? {});
  /* What he remembers of the last game (see rankBotMemory.js), and of the
     one before it. */
  const memoryRef = useRef(undefined);
  if (memoryRef.current === undefined) memoryRef.current = loadMemory();
  const memoryBeforeRef = useRef(null);
  /* How a lost game slipped away from a winning position, or null. */
  const heartbreakFor = (moves, winner) => (difficultyRef.current.id === "rank"
    ? findHeartbreak({ moves, color: playerColorRef.current, winner, leads: leadsRef.current }) : null);
  const rememberGameRef = useRef(null);
  rememberGameRef.current = (result, moves) => {
    if (difficultyRef.current.id !== "rank") return;
    const before = memoryRef.current;
    const memory = rememberable({ moves, color: playerColorRef.current, result, leadMove: result === "lost" ? heartbreakFor(moves, -playerColorRef.current)?.moveNumber : null }, before);
    if (memory === before) return;
    memoryBeforeRef.current = before;
    memoryRef.current = memory;
    saveMemory(memory);
  };
  /* The bot's talking this game: the ply he last spoke on, what he's said,
     and the captures as of his last move (see botLines.js). */
  const talkRef = useRef(null);
  talkRef.current ??= { ply: moveList.length, said: new Set(), flashed: new Set(), seen: moveList.length, taken: null, lost: null, endgame: false };
  const sayLine = (bank, ply) => { setBotLine(pickGameLine(bank, talkRef.current.said)); talkRef.current.ply = ply; };
  const sayLineRef = useRef(sayLine);
  sayLineRef.current = sayLine;
  /* The latest estimate of this player, once it's based on enough moves. */
  const rankLevelRef = useRef(null);

  const [rankBotElo, setRankBotElo] = useState(() => {
    if (loadSetting("rankBotVersion", 1) < 2) {
      if (loadSetting("rankBotElo", null) != null && loadSetting("rankBotAssessedElo", null) == null) {
        saveSetting("rankBotElo", 1400);
        saveSetting("rankBotGames", 0);
        saveSetting("rankBotRecentGameElos", []);
      }
      saveSetting("rankBotVersion", 2);
    }
    /* Version 3: everyone starts at 1000, like ranked 1v1 (it was 1400).
       Someone still calibrating keeps what's been measured so far, counted
       from the new start; a finished rating isn't touched. */
    if (loadSetting("rankBotVersion", 1) < 3) {
      if (loadSetting("rankBotElo", null) != null && loadSetting("rankBotAssessedElo", null) == null) {
        saveSetting("rankBotElo", loadSetting("rankBotElo", 0) - 400);
        saveSetting("rankBotRecentGameElos", loadSetting("rankBotRecentGameElos", []).map((elo) => elo - 400));
      }
      saveSetting("rankBotVersion", 3);
    }
    return loadSetting("rankBotElo", RANK_BOT_DEFAULT_ELO);
  });
  const [rankBotGames, setRankBotGames] = useState(() => loadSetting("rankBotGames", 0));
  const rankBotEloRef = useRef(rankBotElo);
  rankBotEloRef.current = rankBotElo;
  const rankBotGamesRef = useRef(rankBotGames);
  rankBotGamesRef.current = rankBotGames;
  /* The displayed, checkpointed Elo (see RANK_BOT_ASSESSMENT_EVERY above)
     -- null until the player's first batch of games completes. Recent
     game-ending dial values accumulate in rankBotRecentGameElosRef until
     there are enough for a new checkpoint, then reset. */
  const [rankBotAssessedElo, setRankBotAssessedElo] = useState(() => loadSetting("rankBotAssessedElo", null));
  /* The player's one rating. It comes from two places only: Rank Bot's
     assessment of their play, and ranked 1v1 games, which move it up and
     down by the usual Elo rule. Games against the fixed bots, casual 1v1
     and puzzles don't touch it. Unrated until one of the two has happened. */
  const [pvpRating, setPvpRating] = useState(() => loadSetting("pvpRating", { change: 0, games: 0 }));
  /* When the rating last changed on this device, to tell which copy is
     newer: this one or the account's. */
  const [ratingAt, setRatingAt] = useState(() => loadSetting("ratingAt", loadSetting("rankBotAssessedElo", null) != null ? 1 : 0));
  const stampRating = () => { const at = Date.now(); setRatingAt(at); saveSetting("ratingAt", at); };
  const onRated = (change) => {
    setPvpRating((r) => {
      const next = { change: r.change + change, games: r.games + 1 };
      saveSetting("pvpRating", next);
      return next;
    });
    stampRating();
  };
  /* The rating follows the account: signing in on another device brings the
     newer copy along, and a change here is saved to the account a moment
     later. */
  /* Chess Tactica's progress follows the account the same way (its own
     merge rules in tactica/accountSync.js). */
  /* An open Tactica screen reloads what the sync changed (its bests). */
  useEffect(() => { if (syncTacticaAccount(session)) window.dispatchEvent(new Event("zl:tactica-synced")); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user?.id]);
  const savedRating = accountRating(session);
  const savedRatingAt = savedRating?.at ?? 0;
  const signedInAs = session?.user?.id;
  useEffect(() => {
    if (!signedInAs) return undefined;
    /* Whose rating this device is holding. If a different account signs in
       here, the numbers on the device are someone else's: they must not be
       saved onto this account, so its own copy (or none) replaces them. */
    const owner = loadSetting("ratingOwner", null);
    const someoneElses = owner != null && owner !== signedInAs;
    saveSetting("ratingOwner", signedInAs);
    /* The first sign-in on a device: an account that already has a rating
       keeps it. A few guest games here used to replace it outright, being
       "newer". */
    const firstHere = owner == null && !!savedRating;
    if (someoneElses || firstHere || (savedRating && savedRatingAt > ratingAt)) {
      const theirs = savedRating ?? { assessed: null, change: 0, games: 0, at: 0 };
      setRankBotAssessedElo(theirs.assessed);
      saveSetting("rankBotAssessedElo", theirs.assessed);
      const pvp = { change: theirs.change, games: theirs.games };
      setPvpRating(pvp);
      saveSetting("pvpRating", pvp);
      setRatingAt(theirs.at);
      saveSetting("ratingAt", theirs.at);
      return undefined;
    }
    if (ratingAt <= savedRatingAt) return undefined;
    const t = setTimeout(() => saveAccountRating({ assessed: rankBotAssessedElo, change: pvpRating.change, games: pvpRating.games, at: ratingAt }), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedInAs, savedRatingAt, ratingAt]);
  const playerRating = rankBotAssessedElo != null ? rankBotAssessedElo + pvpRating.change
    : pvpRating.games > 0 ? UNRATED_ELO + pvpRating.change : null;
  const rankBotRecentGameElosRef = useRef(loadSetting("rankBotRecentGameElos", []));
  /* How many post-opening moves Rank Bot tracked this game --
     an abandoned game with enough of these still counts toward the
     assessment (see maybeCountAbandonedRankGame). */
  const rankBotTrackedRef = useRef(resumed?.tracked ?? 0);
  /* Client-generated id linking one Rank Bot game's rank_bot_moves rows
     back to its single games-table row (that insert is fire-and-forget
     and doesn't return its own id) -- lazily created on this game's first
     tracked move, cleared once the game ends so the next game gets a
     fresh one. */
  const rankBotGameUidRef = useRef(resumed?.uid ?? null);
  /* Undo or Best Move makes a Rank Bot game unrated: it doesn't move the
     rating, count toward calibration, or teach him the player's level. */
  const [unrated, setUnrated] = useState(!!resumed?.unrated);
  const unratedRef = useRef(unrated);
  const makeUnrated = () => {
    if (unratedRef.current || difficultyRef.current.id !== "rank" || quizOpening) return;
    unratedRef.current = true;
    setUnrated(true);
    /* What he learned from this game's earlier moves goes too. */
    const before = loadSetting("rankBotProfileBefore", null);
    if (before) saveSetting("rankBotProfile", before);
  };
  const clearUnrated = () => {
    if (!unratedRef.current) return;
    unratedRef.current = false;
    setUnrated(false);
    shadowStateRef.current = null; // reloaded from what was saved
  };
  const ensureRankBotGameUid = () => {
    if (!rankBotGameUidRef.current) {
      rankBotGameUidRef.current = (typeof crypto !== "undefined" && crypto.randomUUID)
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
    return rankBotGameUidRef.current;
  };
  const ensureRankBotGameUidRef = useRef(ensureRankBotGameUid);
  /* Recovers a returning player's rating on a fresh browser/device --
     only if localStorage has never seen a Rank Bot game here, so it
     can't clobber an in-progress session's own local state. */
  useEffect(() => {
    if (loadSetting("rankBotElo", null) != null) return;
    fetchRankBotFromSupabase().then(saved => {
      /* Before the first assessment there's nothing worth bringing along. */
      const measured = saved?.rankGames >= RANK_BOT_ASSESSMENT_EVERY;
      const elo = measured ? saved.rankElo : RANK_BOT_DEFAULT_ELO;
      const games = measured ? saved.rankGames : 0;
      setRankBotElo(elo);
      setRankBotGames(games);
      saveSetting("rankBotElo", elo);
      saveSetting("rankBotGames", games);
    });
  }, []);
  const [pieceDesignsOpen, setPieceDesignsOpen] = useState(false);
  useEffect(() => {
    if (pieceDesignsOpen) Promise.all(PIECE_SETS.map((s) => loadPieceSet(s.id))).then(() => setPieceSetLoads((n) => n + 1));
  }, [pieceDesignsOpen]);
  const [boardColorsOpen, setBoardColorsOpen] = useState(false);
  const [activeOpening, setActiveOpening] = useState(null);
  const [quizOpening, setQuizOpening] = useState(null);
  const [quizFeedback, setQuizFeedback] = useState(null);
  const [quizDoneToast, setQuizDoneToast] = useState(null);
  const [puzzlesData, setPuzzlesData] = useState(null);
  const puzzlesLoadingRef = useRef(false);
  const pz = puzzlesData || { PUZZLES: [], RATING_BANDS: [] };
  const ensurePuzzlesLoaded = () => {
    if (puzzlesData || puzzlesLoadingRef.current) return;
    puzzlesLoadingRef.current = true;
    import("./utils/puzzles").then(m => setPuzzlesData({ PUZZLES: m.PUZZLES, RATING_BANDS: m.RATING_BANDS }));
  };
  useEffect(() => {
    if (["puzzlesHome", "ranked"].includes(siteView)) ensurePuzzlesLoaded();
    if (siteView === "rush" || siteView === "puzzlesHome") {
      warmRush(rushRaceRef.current?.set);
      /* The pages a tap here leads to, so the tap opens them at once. */
      for (const load of [loadModePages, loadPlayView]) load().catch(() => {});
    }
    /* Chess Tactica's code is large: fetched once this page has been up for a
       moment, unless the phone is set to save data. */
    if (siteView === "puzzlesHome" && !navigator.connection?.saveData) {
      let live = true;
      const later = setTimeout(async () => {
        try {
          await import("./tactica/TacticaPage");
          /* About half of Tactica's Rushes start from here, the slowest way
             in: its world's pictures and models come next, 1.7 MB, unless
             the connection is a slow one. */
          if (live && !/2g|3g/.test(navigator.connection?.effectiveType ?? "")) (await import("./tactica/headStart.js")).fetchAhead();
        } catch { /* they load when it opens */ }
      }, 2500);
      return () => { live = false; clearTimeout(later); };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteView]);
  /* Today's puzzle for the Daily card, from a small calendar rather than the
     whole pool (see utils/dailyPuzzle.js). Refreshed on the way back home,
     so a page left open past midnight moves on to the new day's puzzle. */
  const [homeDaily, setHomeDaily] = useState(null);
  useEffect(() => {
    if (siteView !== "home" && siteView !== "puzzlesHome") return;
    let live = true;
    loadDailyPuzzle().then((p) => { if (live) setHomeDaily(p); });
    return () => { live = false; };
  }, [siteView]);
  const [puzzleBand, setPuzzleBand] = useState(null);
  const [activePuzzle, setActivePuzzle] = useState(null);
  const activePuzzleRef = useRef(null); activePuzzleRef.current = activePuzzle;
  const [puzzleFeedback, setPuzzleFeedback] = useState(null);
  const [puzzleSolved, setPuzzleSolved] = useState(false);
  /* The answer was played out for them: not a solve, and the board is closed
     until Retry. */
  const [solutionShown, setSolutionShown] = useState(false);
  /* The last wrong move on this puzzle ({ fen, uci }), for "Why was that
     wrong?", and its answer: null, "loading", or the text. */
  const [wrongTry, setWrongTry] = useState(null);
  const [whyText, setWhyText] = useState(null);
  /* While the refutation is being shown on the board, it takes no moves. */
  const whyPlayingRef = useRef(false);
  /* Practising the misses kept from Rush and Puzzle Rank. */
  const [missMode, setMissMode] = useState(false);
  const missModeRef = useRef(false); missModeRef.current = missMode;
  /* Training hints asked for on this move. ownMiss: for a position from their
     own game, what their move ran into and what the right one gets. */
  const [hints, setHints] = useState(0);
  const [ownMiss, setOwnMiss] = useState({ id: null });
  /* Puzzle Rank (utils/puzzleRank.js): rated puzzles. rank is the saved
     rating and record; rankDone is the result once this puzzle's one rated
     try is over (later tries are unrated); rankLoading while the next
     puzzle is fetched. */
  const [rankMode, setRankMode] = useState(false);
  const [rank, setRank] = useState(() => loadRankState(loadSetting(RANK_KEY, null)));
  const [rankDone, setRankDone] = useState(null);
  const [rankLoading, setRankLoading] = useState(false);
  const rankRef = useRef(rank); rankRef.current = rank;
  const rankModeRef = useRef(false); rankModeRef.current = rankMode;
  const rankDoneRef = useRef(null); rankDoneRef.current = rankDone;
  const rankStartRef = useRef(0);
  /* Signed in: the account's puzzle rating comes along (once per account a
     visit), so the profile and Puzzles show it before the first puzzle. */
  const rankSyncRef = useRef({ id: null, done: null });
  const syncRankNow = () => {
    const id = storedSession()?.user?.id;
    if (!id) return Promise.resolve();
    if (rankSyncRef.current.id === id) return rankSyncRef.current.done;
    const before = rankRef.current;
    const done = syncRank({ ...before, updatedAt: Date.now() - 1 }).then((merged) => {
      /* Didn't work (offline, say): try again before the next puzzle. */
      if (!merged) { rankSyncRef.current = { id: null, done: null }; return; }
      if (rankRef.current !== before && merged.played <= rankRef.current.played) return;
      const m = loadRankState(merged);
      rankRef.current = m; setRank(m); saveSetting(RANK_KEY, m);
    });
    rankSyncRef.current = { id, done };
    return done;
  };
  useEffect(() => { syncRankNow(); }, [session?.user?.id]);
  /* Development only: the puzzle on the board, for scripted checks. */
  if (import.meta.env.DEV) window.__puzzle = activePuzzle;
  const [dailyStreak, setDailyStreak] = useState(() => loadSetting("dailyStreak", null));
  const [dailySolvedDate, setDailySolvedDate] = useState(() => loadSetting("dailyPuzzleSolvedDate", null));
  /* Today's training, for players with a chess report (utils/training.js).
     The puzzle on the board says it's part of it (activePuzzle.training). */
  const [training, setTraining] = useState(loadTraining);
  const [trainingLoading, setTrainingLoading] = useState(false);
  const countDailyDone = () => {
    setDailySolvedDate(todayKey());
    saveSetting("dailyPuzzleSolvedDate", todayKey());
    const streak = nextStreak(dailyStreak, utcDay());
    setDailyStreak(streak);
    saveSetting("dailyStreak", streak);
    noteProgress("training");
  };
  /* Signed in: the chess report, training, streak and missed puzzles follow
     the account (utils/progressSync.js), and this shows what came in. */
  useEffect(() => { followAccount(session?.user?.id); }, [session?.user?.id]);
  useEffect(() => {
    const on = () => {
      setTraining(loadTraining());
      setDailyStreak(loadSetting("dailyStreak", null));
      setDailySolvedDate(loadSetting("dailyPuzzleSolvedDate", null));
    };
    window.addEventListener(SYNCED, on);
    return () => window.removeEventListener(SYNCED, on);
  }, []);
  /* The chess report waits while a board is in play. */
  useEffect(() => { pauseReport(["play", "tactica", "lobby", "blind", "practice"].includes(siteView)); }, [siteView]);
  const [rushMode, setRushMode] = useState(false);
  /* Both engines (5.5 MB to download, and a few hundred MB once running) are
     for games. They used to start for every board, so on a weak connection a
     Puzzle Rush's own puzzles queued behind them. A Rush never needs them; a
     puzzle only for its "why", so Stockfish follows a little later there. */
  const boardIs = siteView !== "play" ? null : rushMode ? "rush" : activePuzzle ? "puzzle" : "game";
  useEffect(() => {
    if (!boardIs || boardIs === "rush") return undefined;
    if (boardIs === "game") warmEngine();
    const t = setTimeout(() => warmUpStockfish().then(() => setEngineWarm(isStockfishWarm())), boardIs === "game" ? 0 : 4000);
    return () => clearTimeout(t);
  }, [boardIs]);
  /* In Your training (today's five, or the misses) Zlegend2700 teaches:
     utils/teach.js. */
  const coached = !!activePuzzle && !rushMode && (missMode || !!activePuzzle.training);
  /* The friend's run being raced (utils/rushRace.js), from the link that
     opened the site, through its start page, the run and its results. Null
     for a normal Rush. */
  const [rushRace, setRushRaceState] = useState(() => (viewForPath(window.location.pathname) === "rush" ? readRace(window.location.search) : null));
  const rushRaceRef = useRef(rushRace);
  const setRushRace = (race) => { rushRaceRef.current = race; setRushRaceState(race); };
  /* When the run's clock started, moved on by any wait for a puzzle, as the
     deadline is. */
  const rushStartRef = useRef(0);
  /* A race on puzzles already seen here (their own link, or a second go)
     is for fun: no leaderboard, no personal best. */
  const rushCountsRef = useRef(true);
  const [rushDuration, setRushDuration] = useState(DEFAULT_RUSH_SECONDS);
  const [rushTimeLeft, setRushTimeLeft] = useState(DEFAULT_RUSH_SECONDS);
  /* The first puzzles are on their way (the clock starts once they're here). */
  const [rushLoading, setRushLoading] = useState(false);
  const [rushMistakes, setRushMistakes] = useState(0);
  const [rushSolved, setRushSolved] = useState(0);
  const [rushResult, setRushResult] = useState(null);
  /* The heartbreak-screen Modal's own visibility, independent of whether
     the run itself is over -- closing it (X, backdrop, Escape) used to
     call exitRush() and boot the player back to the Puzzles menu, losing
     the final position. Now it just clears this flag; rushResult/rushMode
     stay put so the board keeps showing where the run ended, and the
     puzzleCtrls row below grows a Results button to bring it back. */
  const [rushSummaryOpen, setRushSummaryOpen] = useState(true);
  /* Puzzles from the last run solved since from its results (their ids), so
     the results can tick them off. */
  const [rushMissedSolved, setRushMissedSolved] = useState([]);
  /* The run's clock counts down to a fixed moment (not one-second timers,
     which run slow on a busy phone and stop while the app is in the
     background), and a run finishes exactly once. */
  const rushDeadlineRef = useRef(0);
  const rushFinishedRef = useRef(false);
  /* A Rush puzzle just missed, with the next one about to come in: its board
     takes no more moves. A second quick move there used to count as another
     miss, or as a solve. */
  const rushMissRef = useRef(false);
  /* Set while attempting a puzzle from the heartbreak screen's missed-
     puzzle stepper -- distinct from a normal Daily/Ranked attempt (its own
     Retry/Analyze/Exit control row) and distinct from live Rush (rushMode/
     rushResult deliberately stay untouched the whole time, so Exit can
     drop straight back into the summary with the other missed puzzles
     still there instead of ending the rush session). */
  const [missedAttempt, setMissedAttempt] = useState(null);
  /* For puzzleMove, a memoized callback that doesn't re-read state. */
  const missedAttemptRef = useRef(null);
  /* The puzzle whose failure was already counted (see the puzzle tracking). */
  const puzzleFailTrackedRef = useRef(null);
  missedAttemptRef.current = missedAttempt;
  const exitMissedAttemptRef = useRef(() => {});
  /* The board position at the moment a rush actually ended -- captured so
     a missed-puzzle attempt (which loads a different position onto the
     same shared engine) can be undone on Exit, restoring what Analyze on
     the heartbreak screen is supposed to be analyzing. */
  const rushFinalRef = useRef({ puzzle: null, moves: [] });
  /* Best single-run solved count per duration (keyed by seconds, "none"
     for No Timer), shown on the heartbreak screen instead of the lifetime
     total -- "how does this run compare to your best at this speed" is a
     more useful number in the moment than an ever-climbing lifetime sum. */
  const [rushBestMap, setRushBestMap] = useState(() => loadSetting("rushBestByDuration", {}));
  /* The run so far: { puzzle, ok, seconds, at } for each puzzle answered, for
     the results screen and for a friend to race (`at`: seconds into the run). */
  const [rushLog, setRushLog] = useState([]);
  const rushLogRef = useRef([]);
  const rushPuzzleAtRef = useRef(0); // when the puzzle on the board came up
  /* Where this run's puzzles come from (utils/rushFeed.js), and a number
     that goes up when a run starts or is left, so a puzzle still being
     fetched for an old one is dropped. */
  const rushFeedRef = useRef(null);
  const rushRunRef = useRef(0);
  /* puzzleMove's own follow-up timers (auto-reply move, advance to the
     next rush puzzle, end the rush) -- tracked so leaveActivity() can
     cancel a pending one when the player exits mid-delay, instead of it
     firing 400-700ms later against whatever's on the board by then. */
  const puzzleTimeoutRef = useRef(null);
  /* Lifetime rush-solve counter, independent of any single run -- for
     players doing many rushes in one sitting. Persisted so it survives a
     reload; user-resettable from the Rush start menu. */
  const [rushLifetime, setRushLifetime] = useState(() => loadSetting("rushLifetimeSolved", 0));
  const rushLifetimePrevRef = useRef(rushLifetime);
  const [rushMilestone, setRushMilestone] = useState(0);
  const rushSolvedRef = useRef(0);
  const rushMistakesRef = useRef(0);
  const difficultyRef = useRef(DIFFICULTIES[difficultyIdx]);
  difficultyRef.current = DIFFICULTIES[difficultyIdx];
  const gameStyleRef = useRef(gameStyle);
  gameStyleRef.current = gameStyle;
  const playerColorRef = useRef(playerColor);
  playerColorRef.current = playerColor;
  const [spectateMode, setSpectateMode] = useState(false);
  const [spectatePaused, setSpectatePaused] = useState(false);
  const [spectateWhiteIdx, setSpectateWhiteIdx] = useState(2);
  const [spectateBlackIdx, setSpectateBlackIdx] = useState(2);
  const [spectateOpeningId, setSpectateOpeningId] = useState("");
  /* Watch Bots: a pasted starting position (FEN; "" for none), and how
     fast the bots move. */
  const [spectateFen, setSpectateFen] = useState("");
  const spectateStartFenRef = useRef(null);
  const [spectateSpeed, setSpectateSpeedState] = useState(() => (SPECTATE_SPEEDS[loadSetting("spectateSpeed", "normal")] ? loadSetting("spectateSpeed", "normal") : "normal"));
  const spectateSpeedRef = useRef(spectateSpeed);
  spectateSpeedRef.current = spectateSpeed;
  const setSpectateSpeed = (id) => { setSpectateSpeedState(id); saveSetting("spectateSpeed", id); };
  const spectateModeRef = useRef(false);
  const spectatePausedRef = useRef(false);
  const spectateWhiteRef = useRef(DIFFICULTIES[2]);
  const spectateBlackRef = useRef(DIFFICULTIES[2]);

  const checkGameOver = useCallback(() => gameResult(eng), [eng]);

  /* The checkmate moment, for games played out here. Reviewed games and
     puzzles have their own endings. */
  useEffect(() => {
    if (result?.reason !== "Checkmate" || pastedGame || activePuzzle || rushMode) { setMateFx(null); return; }
    const loser = eng.getSide();
    let sq = -1;
    for (let i = 0; i < 64; i++) if (eng.pieceAt(i) === loser * WK) sq = i;
    if (sq < 0) return;
    setMateFx({ sq, loser, winner: result.winner, done: false });
    try { audio.sfxCheckmate(); } catch { /* audio unavailable */ }
    const timer = setTimeout(() => setMateFx((fx) => fx && { ...fx, done: true }), MATE_FX_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  /* replay mode: rebuild the position from the shared move list whenever the step changes */
  const replayFirstRun = useRef(true);
  useEffect(() => {
    if (mode !== "replay") return;
    eng.reset();
    const { applied, lastCaptured } = replayIntoEngine(eng, replayFull.slice(0, replayIndex));
    if (applied.length) {
      const last = applied[applied.length - 1];
      setLastMove({ from: mFrom(last), to: mTo(last) });
      if (!replayFirstRun.current) {
        try { lastCaptured ? audio.sfxCapture() : audio.sfxMove(); } catch { /* audio unavailable */ }
      }
    } else {
      setLastMove(null);
    }
    replayFirstRun.current = false;
    setMoveList(replayFull.slice(0, replayIndex));
    setEvalCp(eng.evalWhite());
    setSelected(-1); setTargets([]); setHintMove(null);
    setResult(replayIndex === replayFull.length ? checkGameOver() : null);
    setAnalysisExtra([]); setBestArrow(null);
    setPosVersion(v => v + 1);
    rerender();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, replayIndex, replayFull, eng]);

  useEffect(() => {
    if (!replayPlaying) return;
    if (replayIndex >= replayFull.length) { setReplayPlaying(false); return; }
    const t = setTimeout(() => setReplayIndex(i => Math.min(i + 1, replayFull.length)), 800);
    return () => clearTimeout(t);
  }, [replayPlaying, replayIndex, replayFull.length]);

  /* post-game review: step through the just-finished game without altering its record */
  const reviewing = mode === "play" && (!!result || pastedGame) && reviewIndex !== null;
  /* Analyze is available both in post-game review and while browsing an
     opening/shared replay -- anywhere the board is showing a fixed,
     already-decided position rather than a live game the player is
     mid-move in. */
  const canAnalyze = reviewing || mode === "replay" || (spectateMode && (spectatePaused || !!result)) || (rushMode && !!rushResult) || !!missedAttempt;

  /* Arrow keys step through a review or replay, which is how Chess.com's
     Game Review moves too: left/right one move, up/down to the ends.
     Ignored while typing or with a modal open, and when a modifier is held
     so browser shortcuts like Alt+Left still work. */
  useEffect(() => {
    if (!reviewing && mode !== "replay") return;
    const total = reviewing ? moveList.length : replayFull.length;
    const setIndex = reviewing ? setReviewIndex : setReplayIndex;
    const onKeyDown = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.target.closest?.("input, textarea, select") || document.querySelector(".promoOv")) return;
      const step = { ArrowLeft: (i) => i - 1, ArrowRight: (i) => i + 1, ArrowUp: () => 0, ArrowDown: () => total }[e.key];
      if (!step) return;
      e.preventDefault();
      setIndex((i) => Math.max(0, Math.min(total, step(i))));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [reviewing, mode, moveList.length, replayFull.length]);
  const reviewFirstRun = useRef(true);
  useEffect(() => {
    if (!reviewing) {
      reviewFirstRun.current = true;
      if (mode !== "replay" && !(spectateMode && (spectatePaused || result))) { setAnalyzing(false); setBestArrow(null); setAnalysisExtra([]); }
      return;
    }
    if (spectateModeRef.current && spectateStartFenRef.current) eng.loadFen(spectateStartFenRef.current); else eng.reset();
    setAnalysisExtra([]);
    const { applied, lastCaptured } = replayIntoEngine(eng, moveList.slice(0, reviewIndex));
    if (applied.length) {
      const last = applied[applied.length - 1];
      setLastMove({ from: mFrom(last), to: mTo(last) });
      if (!reviewFirstRun.current) {
        try { lastCaptured ? audio.sfxCapture() : audio.sfxMove(); } catch { /* audio unavailable */ }
      }
    } else {
      setLastMove(null);
    }
    reviewFirstRun.current = false;
    setEvalCp(eng.evalWhite());
    setSelected(-1); setTargets([]);
    setPosVersion(v => v + 1);
    rerender();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewing, reviewIndex, moveList, eng]);

  /* leaving both analyzable modes (e.g. starting a fresh game) should
     always clear analysis state, even though the effect above only runs
     on reviewing's own transitions */
  useEffect(() => {
    if (canAnalyze) return;
    setAnalyzing(false); setBestArrow(null); setAnalysisExtra([]);
  }, [canAnalyze]);

  /* A new puzzle (or leaving a missed-puzzle attempt) swaps the position
     under the board while analysis can stay available, so exploratory
     moves and the old arrow belong to a position that's gone. */
  useEffect(() => {
    setAnalysisExtra([]); setBestArrow(null);
  }, [missedAttempt, activePuzzle]);

  /* analysis mode: while reviewing or browsing a replay, continuously
     suggest the engine's best move as an arrow */
  useEffect(() => {
    if (!canAnalyze || !analyzing) return;
    /* A graded game already knows Stockfish's move and score for every
       position, so the arrow and eval are instant and always agree with the
       labels. Searching again would use the far weaker homemade engine, and
       stepping through moves would queue up searches. */
    const knownBest = reviewing && !analysisExtra.length ? gradeDetail?.bestSans?.[reviewIndex] : null;
    if (knownBest && gradeDetail.fens) {
      const probe = createEngine();
      probe.loadFen(gradeDetail.fens[reviewIndex]);
      const move = probe.legalMoves().find((m) => probe.sanOf(m) === knownBest);
      if (move !== undefined) {
        const score = gradeDetail.scores[reviewIndex];
        setBestArrow({ from: mFrom(move), to: mTo(move), san: knownBest, at: posKey(eng) });
        setEvalCp(probe.getSide() === 1 ? score : -score);
        setAnalysisBusy(false);
        return;
      }
    }
    setBestArrow(null);
    setAnalysisBusy(true);
    let cancelled = false;
    const fullLine = (reviewing ? moveList.slice(0, reviewIndex) : moveList).concat(analysisExtra);
    const at = posKey(eng);
    /* Puzzles and Watch games from a pasted position start from their own
       position, not the normal start (the arrow used to be for the wrong one). */
    runSearch(fullLine, 800, 0, { personality: BALANCED, useBook: false, startFen: activePuzzle?.fen || spectateStartFenRef.current || null }).then((res) => {
      if (cancelled) return;
      /* The board moved on while the engine thought: drop the answer
         rather than draw it on the wrong position. */
      if (posKey(eng) !== at) { setAnalysisBusy(false); return; }
      if (res && res.move) {
        /* SAN of the suggestion, for the "Best: Nf3" text next to the
           board -- on a phone the arrow alone is easy to misread. eng is
           already replayed to this exact position by the review effect;
           sanOf can still throw if the player slipped in an exploratory
           move mid-search, so treat the label as best-effort. */
        let san = null;
        try { san = eng.sanOf(res.move); } catch { /* stale position */ }
        setBestArrow({ from: mFrom(res.move), to: mTo(res.move), san, at });
        const whiteScore = eng.getSide() === 1 ? -res.score : res.score;
        setInfo({ depth: res.depth, score: whiteScore, nodes: res.nodes, time: res.time, pv: res.pv });
      } else {
        setBestArrow(null);
      }
      setAnalysisBusy(false);
    });
    return () => { cancelled = true; };
  }, [canAnalyze, reviewing, analyzing, posVersion, moveList, reviewIndex, analysisExtra, gradeDetail, eng, runSearch, activePuzzle?.fen]);

  const isCaptureMove = useCallback((m) => eng.pieceAt(M120TO64[mTo(m)]) !== EMPTY || (mFlags(m) & 1), [eng]);

  const analysisMove = useCallback((m) => {
    const cap = isCaptureMove(m);
    const san = eng.sanOf(m);
    eng.make(m);
    try { cap ? audio.sfxCapture() : audio.sfxMove(); } catch { /* audio unavailable */ }
    setLastMove({ from: mFrom(m), to: mTo(m) });
    setSelected(-1); setTargets([]);
    setEvalCp(eng.evalWhite());
    setBestArrow(null);
    setAnalysisExtra(prev => [...prev, san]);
    setPosVersion(v => v + 1);
    rerender();
  }, [eng, audio, isCaptureMove]);

  const toggleAnalyze = () => {
    if (!canAnalyze) return;
    /* The analyze arrow is the answer key -- practice mode can't coexist
       with it, so flipping analysis on (or off) ends the drill. */
    if (practice) { setPractice(null); setHintMove(null); }
    setAnalyzing(a => {
      const next = !a;
      if (next && reviewing && !moveGrades && !grading) gradeMoves();
      return next;
    });
    setSelected(-1); setTargets([]); setBestArrow(null);
  };

  /* ---- practice-your-mistakes: replay each graded slip as a mini-puzzle
     (lichess's "learn from your mistakes"). The queue is the plies whose
     move earned mistake/blunder/miss -- your own moves for games played
     here, both sides' for pasted/shared games. Each drill parks the
     review at the position before the slip and checks whatever the
     player moves against the best move the grading pass already found;
     analysis stays off the whole time so the arrow can't leak the
     answer. */
  const practiceQueue = (moveGrades && gradeDetail) ? (() => {
    const ownGame = mode !== "replay" && !pastedGame;
    /* "Your mistakes" means yours whenever we know which side that was. Only
       a game with no known player drills both sides. */
    return slipPlies(moveGrades, gradeDetail.bestSans, ownGame ? playerColor : reviewInfo?.you ?? null);
  })() : [];
  /* A game against the bot, analyzed on the board it ended on, is kept like
     one opened from Game History. Worked out once per result: the flip
     button changes playerColor afterwards. */
  const finishedGame = useMemo(() => {
    if (!result || pastedGame || mode !== "play" || spectateMode || rushMode || activePuzzle || quizOpening || activeOpening) return null;
    const you = playerColorRef.current;
    return {
      you,
      keep: {
        site: "zlegend", pgn: buildPgn(moveListRef.current, result.text), opponent: opponentName(difficultyRef.current.label),
        outcome: !result.winner ? "draw" : result.winner === you ? "win" : "loss", playedAt: Date.now(), auto: true,
      },
    };
  }, [result, pastedGame, mode, spectateMode, rushMode, activePuzzle, quizOpening, activeOpening]);
  const saving = useSavedReview({
    info: pastedGame ? reviewInfo : finishedGame, moves: moveList, grades: grading ? null : moveGrades, detail: gradeDetail,
    settling: rechecking, userId: session?.user?.id ?? null,
  });

  const startPractice = () => {
    if (!practiceQueue.length) return;
    setAnalyzing(false); setBestArrow(null); setHintMove(null);
    setSelected(-1); setTargets([]);
    setPractice({ queue: practiceQueue, idx: 0, feedback: null, revealed: false, done: false });
    setReviewIndex(practiceQueue[0]);
  };

  /* Practice from the profile: saved reviews one after another. `left` are
     the ids still to come; the drill starts once the board has the grades. */
  const [practiceRun, setPracticeRun] = useState(null); // { left, start }
  const practiceSaved = async ([id, ...left]) => {
    const r = await openSavedReview(id);
    if (r.ok) setPracticeRun({ left, start: true });
    return r;
  };
  useEffect(() => {
    if (!practiceRun?.start || grading || !gradeDetail) return;
    setPracticeRun({ ...practiceRun, start: false });
    if (practiceQueue.length) startPractice();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [practiceRun, grading, gradeDetail]);
  /* A saved review practiced to the end isn't offered again. */
  const practicedId = practice?.done ? saving.savedId : null;
  useEffect(() => { if (practicedId) markPracticed(practicedId); }, [practicedId]);

  const exitPractice = () => {
    setPractice(null);
    setHintMove(null);
    setSelected(-1); setTargets([]);
  };

  const practiceNext = () => {
    const p = practice;
    if (!p) return;
    setHintMove(null);
    const idx = p.idx + 1;
    if (idx >= p.queue.length) { setPractice({ ...p, done: true, feedback: null }); return; }
    setPractice({ ...p, idx, feedback: null, revealed: false });
    setReviewIndex(p.queue[idx]);
  };

  const practiceReveal = () => {
    const p = practice;
    if (!p || p.done) return;
    const best = gradeDetail?.bestSans?.[p.queue[p.idx]];
    const mv = eng.legalMoves().find(x => { try { return eng.sanOf(x) === best; } catch { return false; } });
    if (mv) setHintMove({ from: mFrom(mv), to: mTo(mv) });
    setPractice({ ...p, revealed: true });
  };

  const practiceMove = (m) => {
    const p = practice;
    if (!p || p.done) return;
    const ply = p.queue[p.idx];
    const best = gradeDetail?.bestSans?.[ply];
    let san = null;
    try { san = eng.sanOf(m); } catch { /* stale */ }
    if (san && best && san === best) {
      analysisMove(m); // plays it on the board, with the usual move sfx
      setHintMove(null);
      const last = p.idx + 1 >= p.queue.length;
      if (last) { try { audio.sfxWin(); } catch { /* audio unavailable */ } }
      setPractice({ ...p, feedback: "correct", done: last });
    } else {
      try { audio.sfxWrong(); } catch { /* audio unavailable */ }
      setSelected(-1); setTargets([]);
      setPractice({ ...p, feedback: "wrong" });
    }
  };

  /* Move-quality grading, powered by the real Stockfish worker (already
     vendored for bot moves) instead of the homemade engine's fixed-time
     search -- a grade is only as trustworthy as the engine judging it,
     and 250ms of the homemade engine was never in the same league as
     Stockfish. Full strength (no UCI_Elo limiting -- that's for playing
     weak on purpose, irrelevant to judging a move that already
     happened), MultiPV 2 so the runner-up line's score is available too
     (that's what "great" needs -- see below).

     Labels come from utils/gradeGame.js and accuracy from
     utils/reviewScoring.js, which is tuned against Chess.com's own scores. */

  /* A fixed search size rather than a time limit, so the same game grades
     the same on every device. The curves in reviewScoring were fitted at
     this size. */
  const GRADE_NODES = 100000;
  /* Enough to settle most close calls: on real games this took labels from
     67% to 86% agreement with a far deeper search. */
  const GRADE_RECHECK_NODES = 300000;

  /* One Stockfish search per grading position was slow: a 60-ply game
     meant 61 sequential ~500ms searches, and 10-16 of the leading ones
     are almost always still inside a recognized opening -- theoryPlies
     already tags them "book" regardless of what the engine says, so
     searching each individually was pure waste. This scores those
     positions off ONE real search (at the first out-of-book position)
     instead: each step back through the book range just flips the sign
     of the position after it (negamax's own convention -- whoever's
     turn it is next sees the position from the opposite side), which is
     exactly what a flat, "theory says this is fine" evaluation should
     look like, and costs nothing extra. */
  function scoreBookRange(bookBoundary, scores, scoreOk) {
    // If the one real search this range depends on itself failed, there's
    // nothing honest to backfill -- propagate "unscored" instead of a
    // fabricated 0, same as any other failed position.
    for (let k = bookBoundary - 1; k >= 0; k--) {
      scores[k] = scoreOk[bookBoundary] ? -scores[k + 1] : 0;
      scoreOk[k] = scoreOk[bookBoundary];
    }
  }

  /* `elo` is each side's rating when the game carries them: Chess.com judges
     the same slip more gently for a beginner than for a master. */
  const gradeMoves = async (elo = pastedGame ? reviewInfo?.elo : null) => {
    /* No "already grading" check here. A new run replaces any older one
       through gradeRunIdRef below, and `grading` in this closure can be
       stale, which used to make a second game's grading silently never
       start. toggleAnalyze checks before calling. */
    const list = moveListRef.current;
    if (!list.length) return;
    const myRunId = ++gradeRunIdRef.current;
    setGrading(true);
    setGradeStopped(false);
    setGradeProgress(0);
    const book = await loadBook().catch(() => null);
    if (gradeRunIdRef.current !== myRunId) return;
    /* FENs are cheap to build (just replaying moves, no search) -- do
       that up front so every grading search below is a single Stockfish
       call against a known position instead of re-deriving it. */
    const fens = fensOf(createEngine(), list);
    /* Plies still inside known opening theory get tagged "book" instead
       of an engine grade -- shallow probes "grading" memorized theory
       was pure noise. Falls back to 0 (no book tags) if the book file
       couldn't be fetched. */
    /* The opening data names some traps, like Fool's Mate. A game that ends
       inside theory still needs its final blunder graded. */
    const theoryPlies = book ? Math.min(bookPlyCount(fens, book), Math.max(0, list.length - 2)) : 0;
    const bookBoundary = Math.min(theoryPlies, list.length);
    const scores = new Array(list.length + 1);
    const secondScores = new Array(list.length + 1);
    const scoreOk = new Array(list.length + 1).fill(true);
    const bestSans = new Array(list.length);
    const bestLines = new Array(list.length + 1);
    const storeSearch = (k, res) => {
      /* A rejected search (worker error, dropped connection) is not the
         same as "the engine found nothing" -- defaulting that to a score
         of 0 used to fabricate a fake blunder/brilliancy on whichever
         plies touched it. Only mark a position unscored when the search
         itself failed; a resolved-but-empty `lines` (e.g. checkmate, no
         legal moves) is a genuine result and 0 is the correct score. */
      if (res === null) scoreOk[k] = false;
      const lines = res?.lines || [];
      scores[k] = lines[0] ? lines[0].score : 0;
      secondScores[k] = lines[1] ? lines[1].score : null;
      bestLines[k] = lines[0]?.pv;
      if (k < list.length && res?.uci) {
        try {
          const probe = createEngine();
          probe.loadFen(fens[k]);
          const mv = probe.moveFromUci(res.uci);
          if (mv) bestSans[k] = probe.sanOf(mv);
        } catch { /* unknown uci -- leave bestSans[k] unset */ }
      }
    };
    for (let k = bookBoundary; k <= list.length; k++) {
      const search = () => stockfishAnalyze(fens[k], { nodes: GRADE_NODES, multiPv: 2 }).catch(() => null);
      /* If the engine stopped, a new one takes over from the same move. */
      const res = await search() ?? (gradeRunIdRef.current === myRunId ? await search() : null);
      /* The board this run was grading may not even be the current game
         anymore (new game, undo, a fresh pasted PGN all bump this) --
         bail out now rather than keep burning searches, and definitely
         don't let a stale run's eventual setMoveGrades land on top of
         whatever's on screen at that point. */
      if (gradeRunIdRef.current !== myRunId) return; // whoever replaced this run owns `grading` now
      if (!res) {
        /* Twice in a row: it can't run here now. Say so, rather than show a
           report with nothing behind it. Analyze tries again. */
        setGrading(false);
        setAnalyzing(false);
        setGradeStopped(true);
        return;
      }
      storeSearch(k, res);
      setGradeProgress(k + 1);
    }
    scoreBookRange(bookBoundary, scores, scoreOk);
    const grade = () => gradeGame({ list, scores, secondScores, bestSans, lines: bestLines, scoreOk, theoryPlies, elo });
    const { grades, plyScores, losses } = grade();
    setMoveGrades(grades);
    setGradeDetail({ scores, bestSans, scoreOk, plyScores, fens });
    setGrading(false);

    /* The report is usable now, so the close calls get their deeper look in
       the background and labels firm up as a second step. Accuracy stays on
       the first pass, since its curves were fitted at that search size. */
    const unsure = plyScores.flatMap((p, i) => (p && !p.book && !p.isBest && losses[i] >= RECHECK_LOSS ? [i, i + 1] : []));
    if (!unsure.length) return;
    setRechecking(true);
    for (const k of new Set(unsure)) {
      const res = await stockfishAnalyze(fens[k], { nodes: GRADE_RECHECK_NODES, multiPv: 2 }).catch(() => null);
      if (gradeRunIdRef.current !== myRunId) { setRechecking(false); return; }
      if (res) storeSearch(k, res);
    }
    setMoveGrades(grade().grades);
    setGradeDetail((d) => d && { ...d, scores: [...scores], bestSans: [...bestSans] });
    setRechecking(false);
  };

  /* Stockfish names moves by their squares ("d8h4"); the Analysis tab shows
     the expected line in chess notation like everything else. */
  const sanLine = (fen, uciMoves) => {
    const probe = createEngine();
    const out = [];
    try {
      probe.loadFen(fen);
      for (const uci of uciMoves || []) {
        const m = probe.moveFromUci(uci);
        if (!m) break;
        out.push(probe.sanOf(m));
        probe.make(m);
      }
    } catch { /* a line that doesn't fit the position is just cut short */ }
    return out;
  };

  /* Stockfish tiers report score/depth/nodes/time/pv the same shape the
     homemade engine's worker does, so the .then() handler below can stay
     identical either way -- see stockfishEngine.js for why Stockfish was
     brought in for these three tiers instead of tuning search time. */
  const stockfishMove = useCallback((diff) => {
    const fen = eng.fen();
    const mainSearch = stockfishBestMove(fen, diff.stockfishElo, diff.moveTimeMs || 1000);
    return mainSearch.then(({ uci, info }) => {
      if (!uci) return null;
      let move = eng.moveFromUci(uci);
      const score = info ? info.score : 0;
      if (move && diff.blunderChance && Math.random() < diff.blunderChance) {
        const legal = eng.legalMoves();
        if (legal.length) move = legal[(Math.random() * legal.length) | 0];
      }
      if (!move) return null;
      return {
        move, san: eng.sanOf(move),
        score, depth: info ? info.depth : 0,
        nodes: info ? info.nodes : 0, time: info ? info.time : (diff.moveTimeMs || 1000),
        pv: info ? sanLine(fen, info.pv) : [], book: false,
      };
    });
  }, [eng]);

  const shadowMove = useCallback(async () => {
    await stockfishInTime();
    const started = Date.now();
    const [shadowBot, { newGameState }] = await Promise.all([
      import("./engine/shadowBot"), import("./utils/rankBotShadow"),
    ]);
    shadowBotRef.current = shadowBot;
    shadowStateRef.current ??= newGameState(loadSetting("rankBotProfile", {}));
    const ply = eng.plyCount();
    if (ply <= 1 && !unratedRef.current) saveSetting("rankBotProfileBefore", loadSetting("rankBotProfile", {}));
    const fen = eng.fen();
    const res = await shadowBot.chooseShadowMove(fen, ply, shadowStateRef.current);
    const move = res && eng.moveFromUci(res.uci);
    if (!move) return null;
    const { recent, peakElo } = shadowStateRef.current;
    if (!unratedRef.current) saveSetting("rankBotProfile", { recent, peakElo });
    setRankTestNote(res.note);
    /* Measured afresh from here if moves were taken back. */
    leadsRef.current = Object.fromEntries(Object.entries(ply <= 1 ? {} : leadsRef.current).filter(([p]) => Number(p) < ply));
    leadsRef.current[ply] = -res.note.lead;
    rankLevelRef.current = res.note.trusted ? res.note.playerElo : null;
    if (ply > RANK_BOT_OPENING_PLIES) rankBotTrackedRef.current += 1;
    if (!unratedRef.current) logRankBotMove({
      gameUid: ensureRankBotGameUidRef.current(), ply, loss: res.note.cost ?? 0,
      eloBefore: res.note.playerElo, eloAfter: res.note.playerElo, detail: res.note,
    });
    const san = eng.sanOf(move);
    /* Some searches finish so fast that the reply would feel inhuman, and
       people don't take the same time over every move. */
    await new Promise((r) => setTimeout(r, Math.max(0, res.thinkMs - (Date.now() - started))));
    return {
      move, san, score: res.score, moment: res.moment,
      depth: res.info.depth, nodes: res.info.nodes, time: res.note.totalMs, pv: sanLine(fen, res.info.pv), book: false,
    };
  }, [eng]);

  /* Bot games, for the site numbers: "game_start" on the first move,
     "game_end" when it's decided or left (a new game, quitting, another
     mode). Starts with no end are games closed with the page. */
  const trackGameEnd = (over, plies) => track("game_end", {
    bot: difficultyRef.current.id, reason: over.reason ?? null, plies,
    won: over.winner == null ? null : over.winner === playerColorRef.current,
  });
  const engineSearchIdRef = useRef(0);
  const engineMove = useCallback((currentMoveList) => {
    setThinking(true);
    /* The position this search was asked about, same check as onHint. New
       Game isn't disabled while the bot thinks, so without this the old
       reply landed on the fresh board: 1.h3, New Game, and 12 seconds
       later the board read "1.h3 d5" on a position where h3 was never
       played, with the turn flipped to the bot and no search running. The
       game stayed frozen until a reload. The id means only the newest
       search may clear `thinking`. */
    const askedAt = moveListRef.current;
    const searchId = ++engineSearchIdRef.current;
    const finish = () => {
      if (searchId !== engineSearchIdRef.current) return;
      setThinking(false);
      rerender();
    };
    const diff = difficultyRef.current;
    if (currentMoveList.length === 0) track("game_start", { bot: diff.id, side: "black" });
    const botColorNow = -playerColorRef.current;
    const whiteEvalNow = eng.evalWhite();
    const botAdvantagePawns = (botColorNow === 1 ? whiteEvalNow : -whiteEvalNow) / 100;
    const personality = pickPersonality(gameStyleRef.current, eng.plyCount(), botAdvantagePawns);
    const searchPromise = diff.id === "rank" ? shadowMove() : diff.stockfishElo
      ? stockfishMove(diff)
      : runSearch(currentMoveList, diff.ms, diff.blunderChance || 0, { personality, useBook: diff.book, bookStyle: diff.styleBook ? gameStyleRef.current.label : null });
    /* If Stockfish or Rank Bot can't answer (the engine failed to load on a
       flaky connection, or found nothing), the homemade engine moves
       instead. The game used to sit on "Bot to move" for good. */
    const fallback = () => runSearch(currentMoveList, 1200, 0, { personality, useBook: false });
    const answered = diff.id === "rank" || diff.stockfishElo
      ? searchPromise.then((res) => (res && res.move ? res : fallback()), (e) => { reloadIfStaleBuild(e); return fallback(); })
      : searchPromise;
    answered.then((res) => {
      if (moveListRef.current !== askedAt) { finish(); return; }
      if (res && res.move) {
        const cap = isCaptureMove(res.move);
        eng.make(res.move);
        try { cap ? audio.sfxCapture() : audio.sfxMove(); } catch { /* audio unavailable */ }
        setLastMove({ from: mFrom(res.move), to: mTo(res.move) });
        const newMoveList = [...currentMoveList, res.san];
        moveListRef.current = newMoveList;
        setMoveList(newMoveList);
        const whiteScore = eng.getSide() === 1 ? -res.score : res.score;
        setEvalCp(whiteScore);
        setInfo({ depth: res.depth, score: whiteScore, nodes: res.nodes, time: res.time, pv: res.pv, book: res.book });
        const over = checkGameOver();
        if (res.moment && !over) sayLineRef.current(res.moment, newMoveList.length);
        setResult(over);
        if (over) {
          setReviewIndex(eng.plyCount());
          trackGameEnd(over, newMoveList.length);
          const isRankBot = difficultyRef.current.id === "rank";
          saveGame({
            difficultyLabel: difficultyRef.current.label, playerColor: playerColorRef.current, moveList: newMoveList,
            result: over, finalEval: whiteScore, style: gameStyleRef.current.label, engineVersion: ENGINE_VERSION,
            gameUid: isRankBot ? rankBotGameUidRef.current : null, rankEloAtGame: isRankBot ? rankBotEloRef.current : null, fair: isRankBot && !unratedRef.current,
          });
          rememberGameRef.current(resultFor(over.winner, playerColorRef.current), newMoveList);
          finishRankBotGame();
        }
      }
      finish();
    }).catch((e) => {
      reloadIfStaleBuild(e);
      /* A rejected search (Stockfish worker failed to boot, WASM fetch
         dropped) still has to clear `thinking` -- onSquare returns
         "blocked" the whole time it's set, so leaving it true locks the
         board for the rest of the session with "Zlegend2700 is
         calculating…" on screen permanently. runSearch (the homemade
         worker) only ever resolves; this covers the Stockfish tiers. */
      finish();
    });
  }, [eng, audio, checkGameOver, runSearch, stockfishMove, shadowMove, isCaptureMove]);
  const engineMoveRef = useRef(engineMove);
  engineMoveRef.current = engineMove;

  /* Bot-vs-bot spectator mode: a dedicated mover (same shape as
     engineMove/playMove elsewhere in this file follow the one-function-
     per-mode convention) since BOTH sides are automated here rather than
     one bot answering a human click -- picks whichever tier is assigned
     to the side currently on move and keeps calling itself until the
     game ends or spectating is stopped. Games here aren't saved (no
     saveGame call) since neither side is the visitor playing. */
  const spectateMove = useCallback(() => {
    if (!spectateModeRef.current) return;
    setThinking(true);
    const askedAt = moveListRef.current; // see engineMove
    const diff = eng.getSide() === 1 ? spectateWhiteRef.current : spectateBlackRef.current;
    const personality = pickPersonality(gameStyleRef.current, eng.plyCount(), 0);
    /* An engine that can't answer is stood in for, as in engineMove. */
    const fallback = () => runSearch(askedAt, 1200, 0, { personality, startFen: spectateStartFenRef.current });
    const searchPromise = diff.stockfishElo
      ? stockfishMove(diff).then((res) => (res && res.move ? res : fallback()), fallback)
      : runSearch(moveListRef.current, diff.ms, diff.blunderChance || 0, { personality, useBook: diff.book && !spectateStartFenRef.current, bookStyle: diff.styleBook ? gameStyleRef.current.label : null, startFen: spectateStartFenRef.current });
    searchPromise.then((res) => {
      if (res && res.move && spectateModeRef.current && moveListRef.current === askedAt) {
        const cap = isCaptureMove(res.move);
        eng.make(res.move);
        try { cap ? audio.sfxCapture() : audio.sfxMove(); } catch { /* audio unavailable */ }
        setLastMove({ from: mFrom(res.move), to: mTo(res.move) });
        const newMoveList = [...moveListRef.current, res.san];
        moveListRef.current = newMoveList;
        setMoveList(newMoveList);
        const whiteScore = eng.getSide() === 1 ? -res.score : res.score;
        setEvalCp(whiteScore);
        setInfo({ depth: res.depth, score: whiteScore, nodes: res.nodes, time: res.time, pv: res.pv, book: res.book });
        const over = checkGameOver();
        setResult(over);
        setThinking(false);
        rerender();
        if (!over) setTimeout(() => { if (!spectatePausedRef.current) spectateMoveRef.current(); }, SPECTATE_SPEEDS[spectateSpeedRef.current] ?? 600);
      } else {
        setThinking(false);
        rerender();
      }
    }).catch(() => {
      /* Same stuck-`thinking` hazard as engineMove above -- here it also
         stalls the bot-vs-bot loop, since the next spectateMove is only
         scheduled from inside the resolve path. */
      setThinking(false);
      rerender();
    });
  }, [eng, audio, checkGameOver, runSearch, stockfishMove, isCaptureMove]);
  const spectateMoveRef = useRef(spectateMove);
  spectateMoveRef.current = spectateMove;

  /* `fen`: start from a pasted position (already checked by checkFen). */
  const startSpectate = (whiteIdx, blackIdx, openingId, fen = null) => {
    setSiteView("play");
    maybeSaveAbandonedGame();
    maybeCountAbandonedRankGame();
    setSpectateWhiteIdx(whiteIdx); setSpectateBlackIdx(blackIdx);
    spectateWhiteRef.current = DIFFICULTIES[whiteIdx];
    spectateBlackRef.current = DIFFICULTIES[blackIdx];
    spectateStartFenRef.current = fen || null;
    if (fen) eng.loadFen(fen); else eng.reset();
    const opening = !fen && openingId ? OPENINGS.find(op => op.id === openingId) : null;
    const { applied } = opening ? replayIntoEngine(eng, opening.moves) : { applied: [] };
    const startMoves = opening ? opening.moves.slice(0, applied.length) : [];
    moveListRef.current = startMoves;
    setGameStyle(randomStyle());
    setActiveOpening(null); setQuizOpening(null); setActivePuzzle(null); setRankMode(false); setRankDone(null); setMissMode(false);
    setSelected(-1); setTargets([]); setHintMove(null);
    setLastMove(applied.length ? { from: mFrom(applied[applied.length - 1]), to: mTo(applied[applied.length - 1]) } : null);
    setMoveList(startMoves); setInfo(null); setResult(null); setPromo(null); setEvalCp(eng.evalWhite()); setReviewIndex(null);
    setMoveGrades(null); setGradeDetail(null); setPractice(null); setGrading(false); setGradeProgress(0);
    setPastedGame(false);
    setMode("play");
    spectatePausedRef.current = false;
    setSpectatePaused(false);
    spectateModeRef.current = true;
    setSpectateMode(true);
    /* A starting line can already be over (Scholar's Mate ends in mate):
       show the result instead of asking a bot to move. */
    const over = checkGameOver();
    setResult(over);
    rerender();
    if (!over) setTimeout(() => spectateMoveRef.current(), 60);
  };

  /* "Stop watching" goes back to Watch Bots, where the match was picked.
     It used to start a game against the bot right there instead. */
  const stopSpectate = () => {
    spectateModeRef.current = false;
    spectatePausedRef.current = false;
    setSpectateMode(false);
    setSpectatePaused(false);
    newGame(1);
    setSiteView("watch");
  };

  const pauseSpectate = () => {
    spectatePausedRef.current = true;
    setSpectatePaused(true);
  };

  /* Resuming discards any exploratory moves made while paused/analyzing
     (analysisMove only ever appends to analysisExtra, never to the real
     moveListRef) by resetting the shared engine back to the real game
     position before letting the bots continue. */
  const resumeSpectate = () => {
    spectatePausedRef.current = false;
    setSpectatePaused(false);
    setAnalyzing(false); setBestArrow(null); setAnalysisExtra([]);
    if (spectateStartFenRef.current) eng.loadFen(spectateStartFenRef.current); else eng.reset();
    replayIntoEngine(eng, moveListRef.current);
    setPosVersion(v => v + 1);
    rerender();
    setTimeout(() => spectateMoveRef.current(), 60);
  };

  /* A finished bot game into Game Review: every move graded, the report,
     the graph. (Game Review only takes games from the normal start, so a
     game from a pasted position gets Analyze on the board instead.) */
  const reviewSpectateGame = () => {
    const white = `${DIFFICULTIES[spectateWhiteIdx].label} (bot)`, black = `${DIFFICULTIES[spectateBlackIdx].label} (bot)`;
    const text = moveListRef.current.map((san, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${san}` : san)).join(" ");
    const outcome = result?.reason ?? null;
    spectateModeRef.current = false;
    spectatePausedRef.current = false;
    setSpectateMode(false);
    setSpectatePaused(false);
    const r = loadPgnText(text, { side: 1, info: { white, black, outcome } });
    track("review_run", { source: "watch", ok: r.ok });
  };

  const finishRankBotGame = () => {
    if (difficultyRef.current.id !== "rank") return;
    if (unratedRef.current) { rankBotGameUidRef.current = null; rankBotTrackedRef.current = 0; return; }
    const games = rankBotGamesRef.current + 1;
    rankBotGamesRef.current = games;
    setRankBotGames(games);
    saveSetting("rankBotGames", games);
    rankBotGameUidRef.current = null;
    rankBotTrackedRef.current = 0;

    /* The rating follows what the bot has measured, a little each game.
       Results say little here, since he's built to win almost every game. */
    if (rankLevelRef.current != null) {
      const next = nextRankRating(rankBotEloRef.current, rankLevelRef.current);
      rankBotEloRef.current = next;
      setRankBotElo(next);
      saveSetting("rankBotElo", next);
    }

    const recent = [...rankBotRecentGameElosRef.current, rankBotEloRef.current];
    if (recent.length >= RANK_BOT_ASSESSMENT_EVERY) {
      const assessed = Math.round(recent.reduce((a, b) => a + b, 0) / recent.length);
      rankBotRecentGameElosRef.current = [];
      saveSetting("rankBotRecentGameElos", []);
      setRankBotAssessedElo(assessed);
      saveSetting("rankBotAssessedElo", assessed);
      /* The rating changed: stamp it, so the newer copy wins on other devices. */
      const at = Date.now();
      setRatingAt(at);
      saveSetting("ratingAt", at);
    } else {
      rankBotRecentGameElosRef.current = recent;
      saveSetting("rankBotRecentGameElos", recent);
    }

    syncRankBotToSupabase({ rankElo: rankBotEloRef.current, rankGames: games, displayName: displayNameRef.current });
  };

  /* An abandoned Rank Bot game (player hits New mid-game) still counts
     toward the assessment if enough real moves were tracked --
     otherwise players who rarely play to checkmate would never complete
     3 "games" and never see their Elo. Finished games reset the tracked
     counter inside finishRankBotGame, so this can't double-count. */
  const maybeCountAbandonedRankGame = () => {
    if (rankBotTrackedRef.current >= RANK_BOT_MIN_TRACKED_MOVES) finishRankBotGame();
    rankBotGameUidRef.current = null;
    rankBotTrackedRef.current = 0;
    clearUnrated();
  };

  const playMove = useCallback((m) => {
    if (moveListRef.current.length === 0) track("game_start", { bot: difficultyRef.current.id, side: "white" });
    const cap = isCaptureMove(m);
    const san = eng.sanOf(m);
    eng.make(m);
    try { cap ? audio.sfxCapture() : audio.sfxMove(); } catch { /* audio unavailable */ }
    setLastMove({ from: mFrom(m), to: mTo(m) });
    const newMoveList = [...moveListRef.current, san];
    moveListRef.current = newMoveList;
    setMoveList(newMoveList);
    setSelected(-1); setTargets([]); setHintMove(null);
    setEvalCp(eng.evalWhite());
    const over = checkGameOver();
    setResult(over);
    if (over) {
      setReviewIndex(eng.plyCount());
      trackGameEnd(over, newMoveList.length);
      const isRankBot = difficultyRef.current.id === "rank";
      saveGame({
        difficultyLabel: difficultyRef.current.label, playerColor: playerColorRef.current, moveList: newMoveList,
        result: over, finalEval: eng.evalWhite(), style: gameStyleRef.current.label, engineVersion: ENGINE_VERSION,
        gameUid: isRankBot ? rankBotGameUidRef.current : null, rankEloAtGame: isRankBot ? rankBotEloRef.current : null, fair: isRankBot && !unratedRef.current,
      });
      rememberGameRef.current(resultFor(over.winner, playerColorRef.current), newMoveList);
      finishRankBotGame();
    }
    rerender();
    if (!over) engineMoveRef.current(newMoveList);
  }, [eng, audio, checkGameOver, isCaptureMove]);

  /* Returns a status string ("moved"/"promo"/"selected"/"deselected"/
     "blocked") purely so drag handling (below) can tell, synchronously,
     whether a pointerdown just picked up a piece worth dragging --
     state updates here are otherwise identical to before this return
     value was added, so the existing onClick/onKeyDown callers that
     ignore it see no behavior change. */
  const onSquare = (i64) => {
    /* A live practice drill accepts moves exactly like analysis mode
       does, but only while parked at the drill's own position with no
       exploratory moves on top -- wander off with the stepper and the
       board goes read-only again until Resume. */
    const inPractice = !!practice && !practice.done && practice.feedback !== "correct"
      && reviewIndex === practice.queue[practice.idx] && analysisExtra.length === 0;
    if ((spectateMode && !(spectatePaused && analyzing)) || (mode === "replay" && !analyzing && !inPractice) || thinking || promo) return "blocked";
    /* A reviewed game is a record, not a live game. Without this, turning
       Analyze off (or any unfinished game) fell through to the live-play
       path below, so tapping a piece played a move and woke the bot up on
       a board the player was only reading. */
    if (pastedGame && !analyzing && !inPractice) return "blocked";
    const inQuiz = !!quizOpening;
    const inPuzzle = !!activePuzzle;
    if (inPuzzle && (puzzleSolved || solutionShown || whyPlayingRef.current)) return "blocked";
    /* A finished Rush's board is for looking at (or Analyze), not more moves. */
    if (inPuzzle && rushMode && rushResult && !missedAttempt && !analyzing) return "blocked";
    const legal = eng.legalMoves();
    const sq120 = M64TO120[i64];
    const sideToMove = (analyzing || inQuiz || inPractice) ? eng.getSide() : playerColor;
    if (!analyzing && !inQuiz && !inPractice && (result || eng.getSide() !== playerColor)) return "blocked";
    if (inQuiz && result) return "blocked";
    /* Tapping the selected piece again puts it down: its moves go away. */
    if (selected >= 0 && i64 === selected) { setSelected(-1); setTargets([]); return "deselected"; }
    if (selected >= 0) {
      const from120 = M64TO120[selected];
      const candidates = legal.filter(m => mFrom(m) === from120 && mTo(m) === sq120);
      if (candidates.length > 0) {
        if (candidates.length > 1) { setPromo({ from: from120, to: sq120, moves: candidates }); return "promo"; }
        inPuzzle ? puzzleMove(candidates[0]) : inQuiz ? quizMove(candidates[0]) : inPractice ? practiceMove(candidates[0]) : (analyzing ? analysisMove(candidates[0]) : playMove(candidates[0]));
        return "moved";
      }
    }
    const p = eng.pieceAt(i64);
    if (p !== EMPTY && p * sideToMove > 0) {
      setSelected(i64);
      setTargets(legal.filter(m => mFrom(m) === sq120).map(m => M120TO64[mTo(m)]));
      return "selected";
    } else { setSelected(-1); setTargets([]); return "deselected"; }
  };
  /* The memoized board below only rebuilds when position-relevant state
     changes, so its onClick/onKeyDown closures can't safely capture
     onSquare directly — it also reads thinking/promo/quizOpening/result/
     analyzing, none of which are in that memo's deps. Routing through a
     ref that's always reassigned to the latest onSquare keeps clicks
     correct without needing to rebuild all 64 cells whenever any of those
     change. */
  const onSquareRef = useRef(onSquare);
  onSquareRef.current = onSquare;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  /* Drag-to-move: a thin pointer-events layer on top of the existing
     click-to-select/click-to-move state machine above, so it can't
     regress puzzle/analysis/quiz/promo handling -- pointerdown reuses
     onSquare's own "select" step (via its new return value, so we know
     synchronously whether a draggable piece actually got picked up),
     and dropping calls onSquare again on the square underneath the
     pointer, exactly as a second click would. Pointer Events (not
     separate mouse/touch listeners) is what makes one implementation
     cover both mouse-drag and finger-drag. */
  const boardRef = useRef(null);
  const suppressSlideRef = useRef(false);
  const [dragFrom, setDragFrom] = useState(-1);
  const [dragOverSquare, setDragOverSquare] = useState(-1);
  const [dragPos, setDragPos] = useState(null);
  const [dragCellSize, setDragCellSize] = useState(48);

  const squareFromPoint = (clientX, clientY) => {
    const el = boardRef.current;
    if (!el) return -1;
    const rect = el.getBoundingClientRect();
    const relX = clientX - rect.left, relY = clientY - rect.top;
    if (relX < 0 || relY < 0 || relX >= rect.width || relY >= rect.height) return -1;
    const visCol = Math.min(7, Math.floor((relX / rect.width) * 8));
    const visRow = Math.min(7, Math.floor((relY / rect.height) * 8));
    const f = flipped ? 7 - visCol : visCol;
    const r = flipped ? visRow : 7 - visRow;
    return r * 8 + f;
  };

  /* A press already handles the square (select, put down, move), so the
     click the browser sends right after it must not handle it again: with
     "tap again to put it down", that second go undid the first and the
     moves flickered on and off. */
  const pressedSqRef = useRef({ sq: -1, at: 0 });
  const onSquareClick = (i64) => {
    const p = pressedSqRef.current;
    if (p.sq === i64 && performance.now() - p.at < 1000) { pressedSqRef.current = { sq: -1, at: 0 }; return; }
    onSquareRef.current(i64);
  };
  /* A press only selects. The piece is lifted (drag) once the finger
     actually moves, like Play with yourself: a plain tap never hides the
     piece or counts as dropping it back on its own square (which used to
     put it straight down again on real phones). */
  const pressRef = useRef(null); // { from, sx, sy, w, lifted }
  const onSquarePointerDown = (i64, e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pressedSqRef.current = { sq: i64, at: performance.now() };
    pressRef.current = null;
    /* Pressing the piece that's already picked up: it may be a drag, so
       only put it down if the finger lifts without moving (see up). */
    const again = selectedRef.current === i64;
    if (!again && onSquareRef.current(i64) !== "selected") return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    pressRef.current = { from: i64, sx: e.clientX, sy: e.clientY, w: e.currentTarget.getBoundingClientRect().width, lifted: false, again };
  };
  const onDragPointerMoveRef = useRef(null);
  onDragPointerMoveRef.current = (e) => {
    const pr = pressRef.current;
    if (!pr) return;
    if (!pr.lifted) {
      if (Math.hypot(e.clientX - pr.sx, e.clientY - pr.sy) < 6) return;
      pr.lifted = true;
      setDragCellSize(pr.w);
      setDragFrom(pr.from);
    }
    setDragPos({ x: e.clientX, y: e.clientY });
    setDragOverSquare(squareFromPoint(e.clientX, e.clientY));
  };
  const onDragPointerUpRef = useRef(null);
  onDragPointerUpRef.current = (e) => {
    const pr = pressRef.current;
    pressRef.current = null;
    if (pr && !pr.lifted && pr.again) { onSquareRef.current(pr.from); return; }
    if (!pr?.lifted) return;
    const dropSquare = squareFromPoint(e.clientX, e.clientY);
    setDragFrom(-1); setDragOverSquare(-1); setDragPos(null);
    /* Dropped back where it started: stays selected, moves still shown. */
    if (dropSquare >= 0 && dropSquare !== pr.from) {
      /* The hand already carried this piece there, so it shouldn't also
         slide across the board from where it started. */
      suppressSlideRef.current = onSquareRef.current(dropSquare) === "moved";
    }
  };
  const onDragPointerCancelRef = useRef(null);
  onDragPointerCancelRef.current = () => {
    pressRef.current = null;
    setDragFrom(-1); setDragOverSquare(-1); setDragPos(null);
  };

  /* Telemetry showed days of active play producing almost no rows in the
     games table -- sessions were real (rank_bot_moves proved it) but
     nearly every game got abandoned mid-way, and only finished games
     were saved. That's most of the dataset evaporating. Any real game
     with 8+ plies now gets saved with reason "Abandoned" ("*" is PGN's
     standard unfinished-game result) at every board-wiping entry point.
     Guards: only live Play-mode games (not puzzles/quiz/spectate/replay/
     pasted), not already over (game-end already saved it). Must run
     BEFORE maybeCountAbandonedRankGame wherever both fire -- that nulls
     rankBotGameUidRef, and this wants the uid so the game row stays
     linked to its rank_bot_moves. estimateRating excludes these rows
     (winner:null would otherwise count as a draw). */
  const maybeSaveAbandonedGame = () => {
    if (mode !== "play" || result || activePuzzle || quizOpening || spectateMode || pastedGame) return;
    if (moveListRef.current.length > 0) trackGameEnd({ reason: "Left" }, moveListRef.current.length);
    if (moveListRef.current.length < 8) return;
    rememberGameRef.current("left", moveListRef.current);
    const isRankBot = difficultyRef.current.id === "rank";
    saveGame({
      difficultyLabel: difficultyRef.current.label, playerColor: playerColorRef.current, moveList: moveListRef.current,
      result: { text: "*", reason: "Abandoned" }, finalEval: eng.evalWhite(), style: gameStyleRef.current.label,
      engineVersion: ENGINE_VERSION,
      gameUid: isRankBot ? rankBotGameUidRef.current : null, rankEloAtGame: isRankBot ? rankBotEloRef.current : null,
    });
  };
  /* Someone who played him before he kept a memory: their last saved game
     fills it in, once. */
  useEffect(() => {
    if (memoryRef.current || rankBotGamesRef.current < 1) return;
    fetchRecentGames(30).then(({ games = [] }) => {
      const row = games.find((g) => g.difficulty_label === "Rank Bot");
      const memory = row && !memoryRef.current ? memoryFromHistory(row, parsePgnMoves(row.pgn)) : null;
      if (memory) { memoryRef.current = memory; saveMemory(memory); }
    });
  }, []);
  const maybeSaveAbandonedGameRef = useRef(maybeSaveAbandonedGame);
  maybeSaveAbandonedGameRef.current = maybeSaveAbandonedGame;
  const maybeCountAbandonedRankGameRef = useRef(maybeCountAbandonedRankGame);
  maybeCountAbandonedRankGameRef.current = maybeCountAbandonedRankGame;
  /* Every board-wiping in-app action (New, switch difficulty, open a
     puzzle/quiz/spectate, paste a PGN) already runs both functions above --
     but closing the tab or reloading mid-game hits none of them, so that
     session's abandoned-game row and Rank Bot assessment checkpoint never
     land. Confirmed from Supabase: 7 tracked Rank Bot sessions had 8+
     dial-adjusted moves (well past RANK_BOT_MIN_TRACKED_MOVES) but no
     matching games row at all -- the live per-move dial nudges persisted
     fine (logRankBotMove fires synchronously during play), only the
     game-end bookkeeping was missing. pagehide catches mobile Safari's
     backgrounding/swipe-away (which never fires beforeunload); both are
     wired for desktop reload/close. Same best-effort, fire-and-forget
     convention as the rest of this file -- an unload mid-request can still
     drop the network call, but that's no worse than today's coverage.

     Verified live (both events dispatched manually against a real Rank
     Bot game): both pagehide AND beforeunload can fire for the same
     close in some browsers, which would otherwise save the same
     abandoned game twice. finalizedRef is a one-shot latch for that --
     reset on pageshow (not "on next game start") so a bfcache-restored
     tab that gets played further and closed again still finalizes that
     second session too. */
  const abandonFinalizedRef = useRef(false);
  useEffect(() => {
    const finalize = () => {
      /* A saved game isn't abandoned, the player can come back to it. */
      if (liveGameRef.current || abandonFinalizedRef.current) return;
      abandonFinalizedRef.current = true;
      maybeSaveAbandonedGameRef.current();
      maybeCountAbandonedRankGameRef.current();
    };
    const onShow = () => { abandonFinalizedRef.current = false; };
    /* A rated puzzle left open when the page goes away counts as a miss;
       a page only put aside (persisted) may come back, so it doesn't. */
    const forfeitOnExit = (e) => { if (!e.persisted) forfeitRankRef.current?.(); };
    window.addEventListener("pagehide", forfeitOnExit);
    window.addEventListener("pagehide", finalize);
    window.addEventListener("beforeunload", finalize);
    window.addEventListener("pageshow", onShow);
    return () => {
      window.removeEventListener("pagehide", finalize);
      window.removeEventListener("pagehide", forfeitOnExit);
      window.removeEventListener("pageshow", onShow);
      window.removeEventListener("beforeunload", finalize);
    };
  }, []);

  /* Keeps the game in progress on the device, so a refresh doesn't lose it. */
  const liveGameRef = useRef(false);
  useEffect(() => {
    if (mode === "replay") return;
    const live = mode === "play" && !result && !activePuzzle && !quizOpening && !spectateMode && !pastedGame && !rushMode && moveList.length > 0;
    liveGameRef.current = live;
    if (!live) { clearLiveGame(); return; }
    saveLiveGame({
      moves: moveList, color: playerColor, label: difficultyRef.current.label, style: gameStyle.label,
      uid: rankBotGameUidRef.current, tracked: rankBotTrackedRef.current, unrated: unratedRef.current, leads: leadsRef.current,
    });
  }, [unrated, mode, result, activePuzzle, quizOpening, spectateMode, pastedGame, rushMode, moveList, playerColor, difficultyIdx, gameStyle]);

  /* Once on load: if it was the bot's turn it needs to move, and a game left
     for too long to resume finally counts as abandoned. */
  const resumeHandledRef = useRef(false);
  useEffect(() => {
    if (resumeHandledRef.current) return;
    resumeHandledRef.current = true;
    const { expired } = initRef.current;
    if (resumed && eng.getSide() !== resumed.color) setTimeout(() => engineMoveRef.current(resumed.moves), 300);
    if (expired?.moves?.length >= 8) {
      saveGame({
        difficultyLabel: expired.label, playerColor: expired.color, moveList: expired.moves,
        result: { text: "*", reason: "Abandoned" }, finalEval: 0, style: expired.style, engineVersion: ENGINE_VERSION,
        gameUid: expired.uid ?? null, rankEloAtGame: null,
      });
      if (expired.label === "Rank Bot") {
        memoryRef.current = rememberable({ moves: expired.moves, color: expired.color, result: "left" }, memoryRef.current);
        saveMemory(memoryRef.current);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Tears down whichever non-"real game" activity currently owns the
     board or a stray modal (puzzle/rush, spectate, opening replay/quiz,
     Blind Chess, the Ranked/Openings pickers) -- called from every "go do
     something else" entry point (enterMode, the nav bar's Home button) so
     leaving one activity can never leak its controls, a running clock, or
     its board position into whatever's opened next (the reported bug: a
     puzzle's Retry/Next/Exit row and position surviving a trip through
     Home into Play vs Bot). Left untouched: a genuine in-progress Play vs
     Bot game -- same as today, navigating away from a real game and back
     just resumes it, since none of hadBoardActivity's checks fire for it. */
  leaveActivityRef.current = () => leaveActivity();
  const leaveActivity = () => {
    forfeitRankRef.current?.();
    if (puzzleTimeoutRef.current) { clearTimeout(puzzleTimeoutRef.current); puzzleTimeoutRef.current = null; }

    const hadBoardActivity = !!activePuzzle || spectateModeRef.current || mode === "replay" || pastedGame;
    if (pastedGame) gradeRunIdRef.current += 1;

    setActivePuzzle(null);
    setPuzzleBand(null);
    setPuzzleFeedback(null);
    setPuzzleSolved(false);
    setMissedAttempt(null);
    setRankMode(false);
    setRankDone(null);
    setMissMode(false);

    rushRunRef.current += 1;
    setRushRace(null);
    setRushLoading(false);
    setRushMode(false);
    setRushResult(null);
    setRushSummaryOpen(true);
    setRushMissedSolved([]);
    clearTimeout(puzzleTimeoutRef.current);

    spectateModeRef.current = false;
    spectatePausedRef.current = false;
    setSpectateMode(false);
    setSpectatePaused(false);

    setQuizOpening(null);
    setQuizFeedback(null);
    setActiveOpening(null);

    if (mode === "replay") {
      history.replaceState(history.state, "", window.location.pathname + window.location.search);
      setMode("play");
      setReplayPlaying(false);
    }

    if (hadBoardActivity) {
      eng.reset();
      moveListRef.current = [];
      setPlayerColor(1);
      setSelected(-1); setTargets([]); setLastMove(null); setHintMove(null);
      setMoveList([]); setInfo(null); setResult(null); setPromo(null); setEvalCp(0); setReviewIndex(null);
      setMoveGrades(null); setGradeDetail(null); setPractice(null); setGrading(false); setGradeProgress(0);
      setPastedGame(false);
      rerender();
    }
  };

  const newGame = (color) => {
    forfeitRankRef.current?.();
    /* A puzzle reply or Show solution step still waiting would land on the
       new board (leaving a puzzle by Back goes through here). */
    clearTimeout(puzzleTimeoutRef.current);
    gradeRunIdRef.current += 1;
    setThinking(false);
    setNewGameConfirm(false);
    maybeSaveAbandonedGame();
    maybeCountAbandonedRankGame();
    if (mode === "replay") {
      history.replaceState(history.state, "", window.location.pathname + window.location.search);
      setMode("play");
      setReplayPlaying(false);
    }
    eng.reset();
    moveListRef.current = [];
    setPlayerColor(color);
    setGameStyle(randomStyle());
    setActiveOpening(null);
    setQuizOpening(null);
    setQuizFeedback(null);
    setActivePuzzle(null);
    setPuzzleFeedback(null);
    setPuzzleSolved(false);
    setMissedAttempt(null);
    setSelected(-1); setTargets([]); setLastMove(null); setHintMove(null);
    setMoveList([]); setInfo(null); setResult(null); setPromo(null); setEvalCp(0); setReviewIndex(null);
    setMoveGrades(null); setGradeDetail(null); setPractice(null); setGrading(false); setGradeProgress(0);
    setPastedGame(false);
    rerender();
    if (color === -1) setTimeout(() => engineMoveRef.current([]), 60);
  };
  /* Quit: the game is left unfinished (saved as abandoned if it got going),
     the board is cleared, and the player is back at the Play menu with
     nothing to resume. */
  const quitGame = () => {
    setColorPick(false);
    newGame(1);
    setSiteView("playHub");
  };

  const startOpening = (opening) => {
    maybeSaveAbandonedGame();
    maybeCountAbandonedRankGame();
    setSiteView("play");
    setActiveOpening(opening);
    setPlayerColor(opening.for === "black" ? -1 : 1);
    setMode("replay");
    setReplayFull(opening.moves);
    setReplayIndex(0);
    setReplayPlaying(false);
  };

  const startQuiz = (opening) => {
    maybeSaveAbandonedGame();
    eng.reset();
    moveListRef.current = [];
    setQuizOpening(opening);
    setActiveOpening(null);
    setPlayerColor(opening.for === "black" ? -1 : 1);
    setMode("play");
    setSelected(-1); setTargets([]); setLastMove(null); setHintMove(null);
    setMoveList([]); setInfo(null); setResult(null); setPromo(null); setEvalCp(0); setReviewIndex(null);
    setQuizFeedback(null);
    rerender();
  };

  const quizMove = useCallback((m) => {
    const idx = moveListRef.current.length;
    const expectedSan = quizOpening.moves[idx];
    const attemptedSan = eng.sanOf(m);
    if (attemptedSan !== expectedSan) {
      setQuizFeedback("Not quite. Try again!");
      setSelected(-1); setTargets([]);
      setTimeout(() => setQuizFeedback(null), 1400);
      return;
    }
    const cap = isCaptureMove(m);
    eng.make(m);
    try { cap ? audio.sfxCapture() : audio.sfxMove(); } catch { /* audio unavailable */ }
    setLastMove({ from: mFrom(m), to: mTo(m) });
    const newMoveList = [...moveListRef.current, attemptedSan];
    moveListRef.current = newMoveList;
    setMoveList(newMoveList);
    setSelected(-1); setTargets([]);
    setEvalCp(eng.evalWhite());
    const over = checkGameOver();
    if (newMoveList.length === quizOpening.moves.length) {
      const forColor = quizOpening.for === "black" ? -1 : 1;
      setQuizOpening(null);
      setQuizFeedback(null);
      setQuizDoneToast(over ? null : "Opening complete! Now try to beat the bot from here.");
      if (over) { setResult(over); setReviewIndex(eng.plyCount()); }
      else if (eng.getSide() !== forColor) engineMoveRef.current(newMoveList);
      setTimeout(() => setQuizDoneToast(null), 3000);
    }
    rerender();
  }, [eng, audio, quizOpening, checkGameOver, isCaptureMove]);

  const startPuzzle = (puzzle) => {
    /* Every caller derives its argument from the puzzle pool, which is
       empty until the puzzles chunk finishes streaming in (and
       dailyPuzzle returns null for an empty pool). The UI gates on
       puzzlesReady, so this is belt-and-braces -- but without it a miss
       lands as a TypeError on .fen below rather than a no-op. */
    if (!puzzle) return;
    maybeSaveAbandonedGame();
    maybeCountAbandonedRankGame();
    clearTimeout(puzzleTimeoutRef.current);
    rushMissRef.current = false;
    rushPuzzleAtRef.current = Date.now();
    whyPlayingRef.current = false;
    setWrongTry(null);
    setWhyText(null);
    setHints(0);
    /* Puzzles from the larger pool (Puzzle Rush and Puzzle Rank) carry the opponent's move
       that set them up: it's shown as the last move, as on Chess.com. */
    let leadMove = null;
    if (puzzle.before && puzzle.lead) {
      const scratch = createEngine();
      try { scratch.loadFen(puzzle.before); const m = scratch.moveFromUci(puzzle.lead); if (m) leadMove = { from: mFrom(m), to: mTo(m) }; } catch { /* no lead shown */ }
    }
    eng.loadFen(puzzle.fen);
    moveListRef.current = [];
    setActivePuzzle(puzzle);
    setPuzzleSolved(false);
    setSolutionShown(false);
    setPuzzleFeedback(null);
    setActiveOpening(null);
    setQuizOpening(null);
    setPlayerColor(eng.getSide());
    setMode("play");
    setSelected(-1); setTargets([]); setLastMove(leadMove); setHintMove(null);
    setMoveList([]); setInfo(null); setResult(null); setPromo(null);
    setEvalCp(eng.evalWhite()); setReviewIndex(null);
    rerender();
  };

  /* Puzzle Rank: the next rated puzzle, a little harder with each solve in
     a row (utils/puzzleRank.js), from the large
     Lichess pool (fetched by rating, about 200 KB a file), or the bundled
     set if that can't be reached. */
  const startRankPuzzle = async () => {
    if (rankLoading) return;
    setRankLoading(true);
    /* A slow account check doesn't hold up the puzzle. */
    await Promise.race([syncRankNow(), new Promise((r) => setTimeout(r, 3000))]);
    const state = rankRef.current;
    let puzzle = null;
    try {
      const pool = await poolNear(rankAim(state), 250);
      if (pool.length) puzzle = expandPuzzle(pickRankPuzzle(pool, state));
    } catch { /* fall back below */ }
    if (!puzzle) puzzle = pickRankPuzzle(pz.PUZZLES, state);
    setRankLoading(false);
    if (!puzzle) return;
    if (rushMode) setRushMode(false);
    setPuzzleBand(null);
    setRankMode(true);
    setMissMode(false);
    setRankDone(null);
    setSiteView("play");
    startPuzzle(puzzle);
    rankStartRef.current = performance.now();
  };
  const finishRank = (solved) => {
    const seconds = (performance.now() - rankStartRef.current) / 1000;
    const r = applyRankResult(rankRef.current, activePuzzle, solved, seconds);
    if (!solved) addMiss(activePuzzle);
    rankRef.current = r.state;
    setRank(r.state);
    saveSetting(RANK_KEY, r.state);
    pushRank({ ...r.state, updatedAt: Date.now() });
    rankDoneRef.current = r;
    setRankDone(r);
    track("puzzle", { kind: "rank", solved, rating: activePuzzle.rating, seconds: r.seconds, delta: r.delta, rank: r.rating });
    return r;
  };
  /* Leaving a Puzzle Rank puzzle once it's on screen, before answering,
     counts as a miss (owner's call, 2026-12-15, as Chess.com does): Back,
     the back gesture, the header or bottom bar, a refresh or closing the
     tab. Otherwise a hard puzzle could be skipped for free. */
  const forfeitRankRef = useRef(null);
  forfeitRankRef.current = () => {
    if (rankModeRef.current && !rankDoneRef.current && activePuzzle) finishRank(false);
  };
  /* After a miss: the puzzle again, with its solution played out. */
  const showRankSolution = () => {
    const puzzle = activePuzzle;
    if (!puzzle) return;
    startPuzzle(puzzle);
    if (puzzle.training) puzzleFailTrackedRef.current = puzzle.id; // solving it now isn't a first try
    setSolutionShown(true);
    setPuzzleFeedback("Here's the solution");
    let i = 0;
    /* Each move stays long enough to read what he says about it. */
    const pause = () => (coached ? 1100 + 32 * moveText(puzzle, puzzle.moves.slice(0, i)).length : 750);
    const step = () => {
      const san = puzzle.moves[i];
      const m = san && eng.legalMoves().find((x) => eng.sanOf(x) === san);
      if (!m) { setPuzzleSolved(true); rerender(); return; }
      eng.make(m);
      try { audio.sfxMove(); } catch { /* audio unavailable */ }
      setLastMove({ from: mFrom(m), to: mTo(m) });
      moveListRef.current = [...moveListRef.current, san];
      setMoveList(moveListRef.current);
      i += 1;
      rerender();
      puzzleTimeoutRef.current = setTimeout(step, pause());
    };
    puzzleTimeoutRef.current = setTimeout(step, 600);
  };


  const exitPuzzle = () => newGame(1);

  /* Shows what's wrong with the last wrong move: Stockfish's answer in words,
     and played on the board for a moment before the position comes back. */
  const showWhy = async () => {
    const tried = wrongTry, puzzle = activePuzzle;
    if (!tried || whyText) return;
    setWhyText("loading");
    track("puzzle_why");
    const found = await whyWrong(tried.fen, tried.uci).catch(() => null);
    if (activePuzzleRef.current !== puzzle || wrongTryRef.current !== tried) return;
    setWhyText(found?.text || "Couldn't work that one out.");
    if (!found?.reply || eng.fen() !== tried.fen) return;
    const mine = eng.moveFromUci(tried.uci);
    if (!mine) return;
    const show = (m) => {
      eng.make(m);
      try { audio.sfxMove(); } catch { /* audio unavailable */ }
      setLastMove({ from: mFrom(m), to: mTo(m) });
      rerender();
    };
    clearTimeout(puzzleTimeoutRef.current);
    whyPlayingRef.current = true;
    setSelected(-1); setTargets([]);
    show(mine);
    puzzleTimeoutRef.current = setTimeout(() => {
      const reply = eng.moveFromUci(found.reply);
      if (reply) show(reply);
      puzzleTimeoutRef.current = setTimeout(() => {
        if (reply) eng.unmake();
        eng.unmake();
        whyPlayingRef.current = false;
        setLastMove(null);
        rerender();
      }, 1800);
    }, 600);
  };
  const wrongTryRef = useRef(null); wrongTryRef.current = wrongTry;
  /* In training he says so without being asked. */
  useEffect(() => { if (coached && wrongTry) showWhy(); }, [wrongTry]); // eslint-disable-line react-hooks/exhaustive-deps
  /* A position from their own game: what they played there and the right
     move, looked into while they think, for when it's over. */
  useEffect(() => {
    const { id, fen, training: own } = activePuzzle ?? {};
    if (!own?.played || ownMiss.id === id) return;
    const probe = createEngine();
    probe.loadFen(fen);
    const [mine, right] = [own.played, activePuzzle.moves[0]].map((san) => moveBySan(probe, san));
    if (mine && right) Promise.all([whyWrong(fen, uciOf(mine)), whyRight(fen, uciOf(right))]).then(([{ text }, better]) => setOwnMiss({ id, missed: text, better }), () => {});
  }, [activePuzzle]); // eslint-disable-line react-hooks/exhaustive-deps
  /* A hint in words, then the piece to move, then the solution. */
  const hintPuzzle = () => {
    if (whyPlayingRef.current) return;
    if (hints >= 2) { showRankSolution(); return; }
    const next = nextMoveOf(activePuzzle, moveListRef.current);
    if (!next) return;
    setWrongTry(null); setWhyText(null);
    setHints(hints + 1);
    if (hints) {
      setHintMove({ from: next.from, to: -1 });
      puzzleFailTrackedRef.current = activePuzzle.id; // shown the piece: not a first try
    }
  };
  /* Back to Your training, on Learn. */
  const openTraining = () => { exitPuzzle(); setTrainingStart(true); setSiteView("lessons"); };

  /* Practice your misses: the next one still waiting, after the one on the
     board. With none left it's back to Your training. */
  const practiceMisses = () => {
    const puzzle = nextMiss(loadMisses(), missMode ? activePuzzle?.id : null);
    if (!puzzle) { openTraining(); return; }
    if (!missMode) leaveActivity();
    setMissMode(true);
    startPuzzle(puzzle);
    setSiteView("play");
  };

  /* Today's training: the next puzzle still to solve, or back to its page.
     One left unsolved (its answer was shown) comes round again at the end. */
  const startTraining = async () => {
    let saved = ownReport();
    if (!saved || trainingLoading) return;
    let t = training?.day === utcDay() && training.key === saved.key ? training : null;
    if (!t) {
      setTrainingLoading(true);
      const from = siteViewRef.current;
      /* Today's may already be on the account, started on another device. */
      await Promise.race([progressSettled(), new Promise((r) => setTimeout(r, 3000))]);
      saved = ownReport() ?? saved;
      t = await todaysTraining(saved, utcDay(), rankRef.current).catch(() => null);
      setTrainingLoading(false);
      if (!t) return;
      setTraining(t);
      if (siteViewRef.current !== from) return;
    } else if (activePuzzle?.training && solutionShown) {
      t = afterPuzzle(t, activePuzzle.id, { solved: false });
      saveTraining(t);
      setTraining(t);
    }
    if (!t.queue.length) { openTraining(); return; }
    if (!activePuzzle?.training) leaveActivity();
    startPuzzle(t.queue[0]);
    setSiteView("play");
  };

  /* The first puzzle is fetched before the clock starts. */
  const startRush = async (seconds, race = null) => {
    if (rushLoading) return;
    const run = ++rushRunRef.current;
    const from = siteViewRef.current;
    const feed = createRushFeed(race);
    setRushLoading(true);
    const first = await feed.next(0).catch(() => null);
    if (run !== rushRunRef.current) return;
    setRushLoading(false);
    if (!first || siteViewRef.current !== from) return;
    rushFeedRef.current = feed;
    rushCountsRef.current = feed.known < 3;
    setRushRace(race);
    if (race) track("rush_race", { clock: seconds, theirs: race.solved });
    setSiteView("play");
    rushSolvedRef.current = 0;
    rushMistakesRef.current = 0;
    rushLogRef.current = [];
    setRushSolved(0);
    setRushMistakes(0);
    setRushLog([]);
    setRushMissedSolved([]);
    setRushResult(null);
    setRushSummaryOpen(true);
    setMissedAttempt(null);
    setMissMode(false);
    clearTimeout(puzzleTimeoutRef.current);
    rushFinishedRef.current = false;
    rushStartRef.current = Date.now();
    rushDeadlineRef.current = seconds == null ? 0 : rushStartRef.current + seconds * 1000;
    setRushDuration(seconds);
    setRushTimeLeft(seconds);
    setRushMode(true);
    startPuzzle(first);
  };

  /* The next one. If it has to be waited for (a slow connection), that time
     goes back on the clock. */
  const nextRushPuzzle = async () => {
    const run = rushRunRef.current, asked = Date.now();
    const puzzle = await rushFeedRef.current?.next(rushSolvedRef.current).catch(() => null);
    if (run !== rushRunRef.current || rushFinishedRef.current || !puzzle) return;
    const waited = Date.now() - asked;
    rushStartRef.current += waited;
    if (rushDeadlineRef.current) rushDeadlineRef.current += waited;
    startPuzzle(puzzle);
  };
  /* Notes how the puzzle on the board went, for the results and for tuning
     the climb from real runs. */
  const logRush = (ok) => {
    const seconds = Math.round((Date.now() - rushPuzzleAtRef.current) / 100) / 10;
    rushLogRef.current = [...rushLogRef.current, { puzzle: activePuzzle, ok, seconds, at: (Date.now() - rushStartRef.current) / 1000 }];
    setRushLog(rushLogRef.current);
    if (!ok) addMiss(activePuzzle);
    track("puzzle", { kind: "rush", solved: ok, rating: activePuzzle.rating, seconds, n: rushLogRef.current.length, clock: rushDuration });
  };

  const finishRush = (reason) => {
    if (rushFinishedRef.current) return;
    rushFinishedRef.current = true;
    if (!storedSession()) nudgeAccount(1500);
    /* A "next puzzle" or reply still waiting would otherwise load a new
       puzzle behind the results, replacing the final position. */
    clearTimeout(puzzleTimeoutRef.current);
    /* Best before this run, read from storage (always current, unlike
       state seen from inside puzzleMove), for "New best!". */
    const prevBest = (loadSetting("rushBestByDuration", {}) || {})[rushDuration == null ? "none" : String(rushDuration)] || 0;
    setRushResult({ reason, solved: rushSolvedRef.current, best: rushCountsRef.current ? Math.max(prevBest, rushSolvedRef.current) : prevBest, newBest: rushCountsRef.current && rushSolvedRef.current > prevBest,
      share: racePath({ log: rushLogRef.current, set: rushFeedRef.current.set, seconds: rushDuration, name: displayNameRef.current }) });
    setRushSummaryOpen(true);
    /* Snapshot so a later missed-puzzle attempt (which loads a different
       position onto this same shared engine) can be undone -- see
       exitMissedAttempt. */
    rushFinalRef.current = { puzzle: activePuzzleRef.current, moves: moveListRef.current };
    /* 0-solve runs (opened a duration once, bailed or timed out cold)
       aren't scores -- a third of logged runs were these, pure noise in
       the leaderboard data. No Timer runs are excluded outright: unlimited
       time makes "most solved" meaningless as a comparison, and
       duration_seconds is NOT NULL in the rush_scores table anyway. */
    /* displayNameRef, not the `displayName` state directly: finishRush is
       reached from puzzleMove, a useCallback that doesn't list
       displayName in its deps -- so a player who renames themselves
       mid-run would otherwise submit the name they had when that
       callback was last memoized. Same ref the Rank Bot sync already
       uses for the identical reason. */
    if (rushCountsRef.current && rushSolvedRef.current > 0 && rushDuration != null) submitRushScore({ duration: rushDuration, solved: rushSolvedRef.current, displayName: displayNameRef.current });
    /* Personal best per duration, shown on the heartbreak screen instead
       of the lifetime total. */
    const bestKey = rushDuration == null ? "none" : String(rushDuration);
    if (rushCountsRef.current) setRushBestMap(prev => {
      if (rushSolvedRef.current <= (prev[bestKey] || 0)) return prev;
      const next = { ...prev, [bestKey]: rushSolvedRef.current };
      saveSetting("rushBestByDuration", next);
      return next;
    });
    if (reason === "time") { try { audio.sfxTimeUp(); } catch { /* audio unavailable */ } }
  };

  const retryRush = () => startRush(rushDuration);

  /* Actually leaving Puzzle Rush (the "Puzzles" board-control button once
     a run has ended, or Escape/backdrop before a run's first result ever
     lands). Deliberately does NOT call exitPuzzle()/newGame(1) -- that
     would reset the board into a fresh Play vs Bot game, "portaling" the
     player out of Puzzles entirely right after a rush ends. Clearing the
     rush flags and sending them back to the Sweetheart puzzles page (not
     the board) lets them immediately pick Daily/Ranked/Rush again. */
  const exitRush = () => {
    leaveActivity();
    setSiteView("puzzlesHome");
  };
  /* End Rush mid-run: a run with solves ends like any other (result
     screen, personal best, leaderboard); an empty one just leaves. */
  const endRush = () => {
    if (rushSolvedRef.current > 0 && !rushResult) { clearTimeout(puzzleTimeoutRef.current); finishRush("ended"); }
    else exitRush();
  };

  /* Closing the heartbreak-screen Modal (X/backdrop/Escape) -- unlike
     exitRush above, this never touches rushMode/rushResult, so the final
     position stays on the board and the Results control can bring the
     summary back. */
  const hideRushSummary = () => setRushSummaryOpen(false);


  /* Attempts a puzzle missed during the last rush. Deliberately does NOT
     touch rushMode/rushResult (unlike a normal Daily/Ranked puzzle) -- the
     rush session stays alive in the background so Exit can drop straight
     back into the heartbreak screen with the other missed puzzles still
     there, rather than ending the session the way leaving a puzzle
     normally would. */
  const reviewMissedPuzzle = (puzzle) => {
    setMissedAttempt(puzzle);
    setRushSummaryOpen(false);
    startPuzzle(puzzle);
  };

  /* Exit from a missed-puzzle attempt -- restores the board to the actual
     position the rush ended on (startPuzzle above overwrote it with the
     missed puzzle) and reopens the heartbreak screen. */
  const exitMissedAttempt = () => {
    setMissedAttempt(null);
    /* The run's last puzzle first: its moves start from its own position,
       not from a new game's (replaying them there showed a full board). */
    const { puzzle, moves } = rushFinalRef.current;
    startPuzzle(puzzle);
    const { applied } = replayIntoEngine(eng, moves);
    moveListRef.current = moves;
    setMoveList(moves);
    if (applied.length) {
      const last = applied[applied.length - 1];
      setLastMove({ from: mFrom(last), to: mTo(last) });
    }
    setEvalCp(eng.evalWhite());
    setPosVersion(v => v + 1);
    setRushSummaryOpen(true);
    rerender();
  };
  exitMissedAttemptRef.current = exitMissedAttempt;

  /* Confetti + fanfare every 50 lifetime rush solves. Driven off the
     lifetime counter itself (not the per-run solved count) via a
     prev-value ref, so it fires exactly once per crossing regardless of
     how state batching groups the surrounding updates. */
  useEffect(() => {
    if (rushLifetime > rushLifetimePrevRef.current && rushLifetime % 50 === 0) {
      setRushMilestone(m => m + 1);
      try { audio.sfxWin(); } catch { /* audio unavailable */ }
    }
    rushLifetimePrevRef.current = rushLifetime;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rushLifetime]);

  /* Escape closes whichever modal is open, mirroring each one's own
     backdrop-click behavior (e.g. Piece Designs -> back to Settings). */
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== "Escape") return;
      if (pieceDesignsOpen) { setPieceDesignsOpen(false); setSettingsOpen(true); }
      else if (boardColorsOpen) { setBoardColorsOpen(false); setSettingsOpen(true); }
      else if (settingsOpen) closeSettings();
      else if (nameEditOpen) setNameEditOpen(false);
      else if (shareLinkFallback) setShareLinkFallback(null);
      else if (newGameConfirm) setNewGameConfirm(false);
      else if (rushMode && rushResult && rushSummaryOpen) hideRushSummary();
      else if (musicOpen) closeMusic();
      /* A pawn dragged to the last row by mistake: put it back. */
      else if (promo) { setPromo(null); setSelected(-1); setTargets([]); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pieceDesignsOpen, boardColorsOpen, settingsOpen, nameEditOpen, shareLinkFallback, newGameConfirm, rushMode, rushResult, rushSummaryOpen, musicOpen, promo]);

  /* Modal accessibility, applied generically rather than per-modal: this
     app has ~15 separate .promoOv/.promoBox blocks (one per open-state
     boolean) rather than one shared <Modal> component, so wiring a ref
     through each individually would be a lot of repetitive plumbing for
     the same fix. Querying the live DOM instead means every current AND
     future modal gets this for free with no per-modal changes needed.

     Two concerns, handled separately since they have different triggers:
     - Tab-trap: a keydown listener attached once, querying whichever
       .promoBox is actually mounted at press-time -- always current, no
       stale closures.
     - Scroll-lock + initial-focus + focus-restore: these must fire only
       on the OPEN/CLOSE transition, not every render, or a modal
       containing a text input would steal focus back to itself on every
       keystroke (each keystroke re-renders App). modalOpenRef tracks
       "was a modal open as of the last time this ran" so the effect body
       runs every render (cheap: one querySelector) but only acts when
       that boolean actually flips. */
  const modalOpenRef = useRef(false);
  const modalPrevFocusRef = useRef(null);
  const FOCUSABLE_SEL = 'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== "Tab") return;
      const box = document.querySelector(".promoOv .promoBox");
      if (!box) return;
      const focusables = box.querySelectorAll(FOCUSABLE_SEL);
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (!box.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  useEffect(() => {
    const box = document.querySelector(".promoOv .promoBox");
    if (box) {
      /* role/aria-modal/aria-label set programmatically here rather than
         in each of the ~15 individual modal blocks -- same generic
         approach as the trap/lock above. aria-label reuses whatever
         heading text the modal already renders (.boxHead, or the plain
         "Your Name" style header some modals use) so no modal needs an
         id wired up for aria-labelledby. */
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-modal", "true");
      const heading = box.querySelector(".boxHead, h1, h2, h3");
      if (heading) box.setAttribute("aria-label", heading.textContent.trim());
    }
    /* Where keyboard focus goes back to when a popup closes: what had it
       when the popup opened. A popup opened from the header menu was opened
       by a menu item that disappears with the menu, so the menu's own button
       stands in for it. */
    const menuButton = () => document.querySelector('[aria-haspopup="menu"]');
    if (box && !modalOpenRef.current) {
      modalOpenRef.current = true;
      const had = document.activeElement;
      modalPrevFocusRef.current = !had || had === document.body || had.closest?.('[role="menu"]') ? menuButton() : had;
      document.body.style.overflow = "hidden";
      /* A frame later, so a closing menu can't take focus back out. */
      requestAnimationFrame(() => { if (!box.contains(document.activeElement)) box.querySelector(FOCUSABLE_SEL)?.focus(); });
    } else if (!box && modalOpenRef.current) {
      modalOpenRef.current = false;
      document.body.style.overflow = "";
      const back = modalPrevFocusRef.current;
      (back?.isConnected ? back : menuButton() ?? document.getElementById("content"))?.focus?.();
      modalPrevFocusRef.current = null;
    }
  });

  /* Puzzle Rush countdown -- ticks once a second while a rush is live and
     hasn't already ended from 3 mistakes, pausing entirely once rushResult
     is set so a mistake-triggered end and a time-triggered end can't race.
     leaveActivity() clears rushMode on every real "navigate away" path
     (nav bar Home, enterMode, exitRush, ...), which already stops this --
     the siteView check is a second line of defense so a future navigation
     path that forgets to call it can't leave the clock (and eventually
     finishRush, with its leaderboard submit) running against a board the
     player isn't even looking at. */
  useEffect(() => {
    if (!rushMode || rushResult || rushDuration == null || siteView !== "play") return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((rushDeadlineRef.current - Date.now()) / 1000));
      setRushTimeLeft(left);
      if (left <= 0) finishRush("time");
    };
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rushMode, rushResult, rushDuration, siteView]);

  const puzzleMove = useCallback((m) => {
    /* With Analyze on, a finished Rush's board and a missed puzzle being
       looked at are for exploring: a move there is not another try (it
       used to add mistakes, solves and new puzzles after the run). */
    if (analyzing && ((rushMode && rushFinishedRef.current) || missedAttemptRef.current)) { analysisMove(m); return; }
    if (rushMode && rushMissRef.current) { setSelected(-1); setTargets([]); return; }
    const verdict = judgePuzzleMove(eng, activePuzzle, moveListRef.current, m);
    const attemptedSan = verdict.san;
    if (!verdict.ok) {
      try { audio.sfxWrong(); } catch { /* audio unavailable */ }
      setSelected(-1); setTargets([]);
      if (!rushMode || missedAttemptRef.current) { setWrongTry({ fen: eng.fen(), uci: uciOf(m) }); setWhyText(null); }
      /* Puzzle Rank: one rated try. The first wrong move ends it. */
      if (rankModeRef.current && !rankDoneRef.current) {
        const r = finishRank(false);
        setPuzzleFeedback(`Missed · ${r.delta >= 0 ? "+" : "−"}${Math.abs(r.delta)}`);
        rerender();
        return;
      }
      /* Practising a missed puzzle isn't the run: no mistake counted, no
         new Rush puzzle, just try again. */
      if (rushMode && !missedAttemptRef.current) {
        rushMissRef.current = true;
        rushMistakesRef.current += 1;
        setRushMistakes(rushMistakesRef.current);
        logRush(false);
        if (rushMistakesRef.current >= 3) {
          setPuzzleFeedback("Wrong: that's 3 misses!");
          finishRush("mistakes");
        } else {
          setPuzzleFeedback("Not quite. Next puzzle!");
          puzzleTimeoutRef.current = setTimeout(() => nextRushPuzzle(), RUSH_MISS_MS);
        }
        return;
      }
      /* Counted once per puzzle (its first wrong move), and not while
         practising a missed Rush puzzle: every retry used to count as
         another failure, so ranked looked solved 1 time in 5. */
      if (!rushMode && !rankModeRef.current && puzzleFailTrackedRef.current !== activePuzzle.id) {
        puzzleFailTrackedRef.current = activePuzzle.id;
        track("puzzle", { kind: activePuzzle.training ? "training" : missModeRef.current ? "misses" : puzzleBand ? "ranked" : "daily", solved: false, rating: activePuzzle.rating });
      }
      setPuzzleFeedback("Not quite. Try again!");
      setTimeout(() => setPuzzleFeedback(null), 1400);
      return;
    }
    const cap = isCaptureMove(m);
    eng.make(m);
    try { cap ? audio.sfxCapture() : audio.sfxMove(); } catch { /* audio unavailable */ }
    setLastMove({ from: mFrom(m), to: mTo(m) });
    const newMoveList = [...moveListRef.current, attemptedSan];
    moveListRef.current = newMoveList;
    setMoveList(newMoveList);
    setSelected(-1); setTargets([]);
    setEvalCp(eng.evalWhite());
    setPuzzleFeedback(null);
    setWrongTry(null); setWhyText(null);
    setHints(0); setHintMove(null);

    if (verdict.solved) {
      clearMiss(activePuzzle.id);
      /* firstTry: solved with no wrong move (a ranked or daily puzzle solved
         after a miss was already counted as failed once). */
      if (rankModeRef.current) {
        if (!rankDoneRef.current) finishRank(true);
      } else if (rushMode) {
        if (!missedAttemptRef.current) logRush(true);
      } else track("puzzle", { kind: activePuzzle.training ? "training" : missModeRef.current ? "misses" : puzzleBand ? "ranked" : "daily", solved: true, firstTry: puzzleFailTrackedRef.current !== activePuzzle.id, rating: activePuzzle.rating });
      setPuzzleSolved(true);
      if (!rushMode && !storedSession()) nudgeAccount();
      try { audio.sfxCapture(); } catch { /* audio unavailable */ }
      const daily = homeDaily ?? dailyPuzzle(pz.PUZZLES);
      if (daily && activePuzzle.id === daily.id) {
        countDailyDone();
      }
      if (activePuzzle.training && training) {
        const next = afterPuzzle(training, activePuzzle.id, { solved: true, firstTry: puzzleFailTrackedRef.current !== activePuzzle.id });
        saveTraining(next);
        setTraining(next);
        if (!next.queue.length) track("training_done");
      }
      /* A missed puzzle practised from the results: tick it off and go
         back to the results after a moment. */
      if (missedAttemptRef.current) {
        const id = missedAttemptRef.current.id;
        setRushMissedSolved((ids) => (ids.includes(id) ? ids : [...ids, id]));
        puzzleTimeoutRef.current = setTimeout(() => exitMissedAttemptRef.current(), 900);
        rerender();
        return;
      }
      if (rushMode) {
        rushSolvedRef.current += 1;
        setRushSolved(rushSolvedRef.current);
        setRushLifetime(n => {
          const next = n + 1;
          saveSetting("rushLifetimeSolved", next);
          return next;
        });
        puzzleTimeoutRef.current = setTimeout(() => nextRushPuzzle(), RUSH_NEXT_MS);
      }
      rerender();
      return;
    }
    const replySan = verdict.reply;
    puzzleTimeoutRef.current = setTimeout(() => {
      const legal = eng.legalMoves();
      const replyMove = legal.find(mv => eng.sanOf(mv) === replySan);
      if (replyMove) {
        const replyCap = isCaptureMove(replyMove);
        eng.make(replyMove);
        try { replyCap ? audio.sfxCapture() : audio.sfxMove(); } catch { /* audio unavailable */ }
        setLastMove({ from: mFrom(replyMove), to: mTo(replyMove) });
        const afterReply = [...moveListRef.current, replySan];
        moveListRef.current = afterReply;
        setMoveList(afterReply);
        rerender();
      }
    }, rushMode ? RUSH_REPLY_MS : REPLY_MS);
    rerender();
    /* finishRush and nextRushPuzzle read refs, so a stale copy behaves the same. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eng, audio, activePuzzle, rushMode, pz, dailyStreak, isCaptureMove, homeDaily, analyzing, analysisMove, training]);

  const undo = () => {
    if (mode === "replay" || pastedGame || thinking || result || eng.plyCount() === 0) return;
    makeUnrated();
    gradeRunIdRef.current += 1;
    setGrading(false);
    let n;
    if (quizOpening) n = 1; // quiz: the player supplies every ply, so always step back exactly one
    else if (eng.getSide() === playerColor && eng.plyCount() >= 2) n = 2; else n = 1;
    /* A full player+bot pair going back past the opening stops counting
       toward the game's tracked moves. */
    if (n === 2 && difficultyRef.current.id === "rank" && moveListRef.current.length - n >= RANK_BOT_OPENING_PLIES) {
      rankBotTrackedRef.current = Math.max(0, rankBotTrackedRef.current - 1);
    }
    for (let i = 0; i < n; i++) eng.unmake();
    const newMoveList = moveListRef.current.slice(0, moveListRef.current.length - n);
    moveListRef.current = newMoveList;
    setMoveList(newMoveList);
    setSelected(-1); setTargets([]); setLastMove(null); setResult(null); setPromo(null); setHintMove(null); setReviewIndex(null); setQuizFeedback(null);
    setEvalCp(eng.evalWhite());
    rerender();
    if (!quizOpening && eng.getSide() !== playerColor) setTimeout(() => engineMoveRef.current(newMoveList), 60);
  };

  const onHint = () => {
    if (mode === "replay" || thinking || hinting || result || promo || eng.getSide() !== playerColor) return;
    makeUnrated();
    if (botTalks) sayLine("hint", moveListRef.current.length);
    setHinting(true);
    /* Remember which position the hint was asked about. Every path that
       changes the board (a move, undo, New, loading a puzzle or a
       pasted PGN, leaving an activity) reassigns moveListRef.current to
       a brand-new array, so an identity check is enough to tell that
       this answer is now stale.
       Without it the search had no cancellation at all and its arrow
       landed on whatever was on the board when it returned -- confirmed
       by playing 1.d4 d5 2.Bf4 Bf5, pressing Best Move and immediately
       starting a New Game: three seconds later b1-c3 lit up on the
       fresh board, advice for a game that no longer existed. Same
       stale-result guard gradeMoves and the Rank Bot probe already
       have; this was the one search path missing one. */
    const askedAt = moveListRef.current;
    runSearch(moveList, 800, 0, { personality: BALANCED, useBook: true }).then((res) => {
      setHinting(false); // always clear, even when discarding the result
      if (moveListRef.current !== askedAt) return;
      if (res && res.move) setHintMove({ from: mFrom(res.move), to: mTo(res.move) });
    });
  };

  const onDifficultyChange = (idx) => {
    /* difficultyRef still points at the outgoing tier here (it's
       reassigned on render), so an in-progress Rank Bot game being
       switched away from can still be counted. */
    if (difficultyRef.current.id === "rank" && DIFFICULTIES[idx].id !== "rank") maybeCountAbandonedRankGame();
    setDifficultyIdx(idx);
    saveSetting("difficultyIdx", idx);
  };

  const choosePieceSet = (id) => { setPieceSetId(id); saveSetting("pieceSet", id); };
  const chooseBoardColor = (id) => { setBoardColorId(id); saveSetting("boardColor", id); };
  const toggleEvalBar = () => { setHideEvalBar(v => { saveSetting("evalBarOn", v); return !v; }); };
  /* Settings: the a-h and 1-8 labels on the board, and how moves slide. */
  const [showCoords, setShowCoords] = useState(() => loadSetting("boardCoords", true) !== false);
  const toggleCoords = () => setShowCoords((v) => { saveSetting("boardCoords", !v); return !v; });
  const [pieceSpeed, setPieceSpeed] = useState(() => (PIECE_SPEEDS[loadSetting("pieceSpeed", "normal")] != null ? loadSetting("pieceSpeed", "normal") : "normal"));
  const choosePieceSpeed = (id) => { setPieceSpeed(id); saveSetting("pieceSpeed", id); };
  const pieceSpeedRef = useRef(pieceSpeed);
  pieceSpeedRef.current = pieceSpeed;

  const onCopyPgn = async () => {
    const pgn = buildPgn(moveList, result ? result.text : "*");
    try {
      await navigator.clipboard.writeText(pgn);
      setPgnToast("PGN copied!");
    } catch {
      window.prompt("Copy PGN:", pgn);
    }
    setTimeout(() => setPgnToast(null), 2000);
  };

  /* Loads a pasted PGN straight into review mode (reusing the exact same
     step-through/Analyze/Grade Moves machinery as a just-finished game,
     via the pastedGame flag folded into reviewing's own definition)
     rather than building a separate viewer for it. */
  /* Parses, validates and loads a PGN into review mode, for both pasted and
     saved games. Returns { ok: false, error } when nothing could be loaded,
     or { ok: true, note } where note is a warning worth showing the player.
     `side` is which colour sits at the bottom. A Chess.com export says who
     exported it; anything else starts from White and can be flipped.
     `saved` is a review kept on the account: it brings its grades with it. */
  const loadPgnText = (text, { side = null, info = null, extra = null, saved = null } = {}) => {
    const problem = describePasteProblem(text);
    if (problem) return { ok: false, error: problem };
    const tokens = parsePgnMoves(text);
    if (!tokens.length) return { ok: false, error: "Couldn't find any moves in that text." };
    const tempEng = createEngine();
    const { applied, sans } = replayForeignPgn(tempEng, tokens);
    if (!applied.length) return { ok: false, error: "That doesn't look like a chess game. Check that you copied the game's PGN text." };
    gradeRunIdRef.current += 1;
    maybeSaveAbandonedGame();
    maybeCountAbandonedRankGame();
    eng.reset();
    replayIntoEngine(eng, sans);
    moveListRef.current = sans;
    setMoveList(sans);
    setThinking(false);
    const headers = parsePgnHeaders(text);
    /* Kept apart from playerColor, which the flip button changes. */
    const you = side ?? exporterSide(headers);
    setPlayerColor(you ?? 1);
    const elo = { white: Number(headers.WhiteElo) || null, black: Number(headers.BlackElo) || null };
    setReviewInfo({ ...(info || reviewInfoFromHeaders(headers)), you, elo, ...extra });
    setActiveOpening(null); setQuizOpening(null); setActivePuzzle(null); setRankMode(false); setRankDone(null); setMissMode(false);
    setSpectateMode(false); spectateModeRef.current = false;
    setSelected(-1); setTargets([]); setPromo(null); setHintMove(null); setInfo(null);
    setAnalysisExtra([]); setBestArrow(null);
    const last = applied[applied.length - 1];
    setLastMove({ from: mFrom(last), to: mTo(last) });
    setEvalCp(eng.evalWhite());
    const kept = saved && restoreGrades(saved, sans);
    setMoveGrades(kept ? kept.grades : null); setGradeDetail(kept ? kept.detail : null); setPractice(null); setPracticeRun(null); setGrading(false); setRechecking(false); setGradeProgress(0);
    setResult(checkGameOver());
    setPastedGame(true);
    setMode("play");
    setReviewIndex(sans.length);
    setAnalyzing(true);
    if (!kept) gradeMoves(elo);
    rerender();
    const games = countPgnGames(text);
    const note = applied.length < tokens.length
      ? `Loaded ${applied.length} of ${tokens.length} moves. The rest didn't match a legal game.`
      : games > 1 ? `That file has ${games} games. Reviewing the first one.` : null;
    return { ok: true, note };
  };

  const finishReviewLoad = (r) => {
    if (!r.ok) return r;
    setSiteView("play");
    if (r.note) {
      setPgnToast(r.note);
      setTimeout(() => setPgnToast(null), 7000);
    }
    return r;
  };
  /* A winning game from the Wall of Fame, from its first move and the
     winner's side. */
  const watchWallGame = ({ display_name, color, moves }) => {
    const names = color === 1 ? [display_name || "Anonymous", "Zlegend2700"] : ["Zlegend2700", display_name || "Anonymous"];
    const r = finishReviewLoad(loadPgnText(buildPgn(moves, color === 1 ? "1-0" : "0-1"), { side: color, info: { white: names[0], black: names[1], outcome: "Checkmate" } }));
    if (r.ok) setReviewIndex(0);
    track("wall_watch", { ok: r.ok });
  };
  const reviewPastedGame = (text) => {
    /* Only a game that says which side exported it can be called theirs. */
    const r = finishReviewLoad(loadPgnText(text, { extra: { keep: { site: "pasted", pgn: text } } }));
    track("review_run", { source: "pasted", ok: r.ok });
    return r;
  };
  /* A game picked from a Chess.com or Lichess player's list (or fetched from
     a link): it opens from that player's side, and keeps the site's own
     accuracy, when it has one, to show beside ours. `name` is whose list it
     came from: their own reviews save by themselves once they're logged in,
     and nobody is asked to save a game they were just looking at. */
  const reviewImportedGame = (game, name = null, at = null) => {
    const theirs = game.site === "chesscom" && !!name && (link ? !isSameName(link.username, name) : isNotMe(name));
    const keep = theirs ? null : {
      site: game.site, pgn: game.pgn, opponent: game.opponent, outcome: game.outcome, playedAt: game.endedAt,
      auto: game.site === "zlegend" || game.site === "chesscom" && !!name && isSameName(link?.username, name),
    };
    const r = finishReviewLoad(loadPgnText(game.pgn, {
      side: game.color ?? null,
      extra: { keep, siteAccuracy: game.siteAccuracy ? { ...game.siteAccuracy, site: game.site === "chesscom" ? "Chess.com" : "Lichess" } : null },
    }));
    /* From the chess report: open on the move it's about. */
    if (r.ok && at != null) setReviewIndex(at);
    track("review_run", { source: at == null ? game.site : "report", ok: r.ok });
    return r;
  };
  /* A shared review link (/g/<code>?a=87-72) opens as that review, graded
     here again (same engine settings, so the same numbers), instead of a
     plain replay. Once, on arrival. */
  useEffect(() => {
    if (!initialShared || !readAccuracyParam(new URLSearchParams(window.location.search).get("a"))) return;
    const text = initialShared.moveList.map((san, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${san}` : san)).join(" ");
    const r = loadPgnText(text, { side: initialShared.playerColor });
    track("review_run", { source: "shared", ok: r.ok });
    /* Read once: don't carry ?a= on to the next page. */
    history.replaceState(history.state, "", window.location.pathname + window.location.hash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* Saved games know which side the player was on, so they open from that
     side, the way Chess.com keeps you at the bottom by default. */
  const reviewSavedGame = (game) => {
    const you = playerNameRef.current || "You";
    track("review_run", { source: "saved", ok: true });
    return finishReviewLoad(loadPgnText(game.pgn, {
      side: game.playerColor,
      info: {
        white: game.playerColor === 1 ? you : game.opponent,
        black: game.playerColor === 1 ? game.opponent : you,
        outcome: game.reason,
      },
      extra: { keep: { site: "zlegend", pgn: game.pgn, opponent: game.opponent, outcome: game.outcome, playedAt: game.endedAt, auto: true } },
    }));
  };
  /* A review from the profile: opens with the grades it was saved with. */
  const openSavedReview = async (id) => {
    const row = await fetchSavedReview(id);
    if (!row) return { ok: false };
    const you = playerNameRef.current || "You";
    const headers = parsePgnHeaders(row.pgn);
    const named = headers.White && headers.Black && row.site !== "zlegend";
    track("review_run", { source: "profile", ok: true });
    return finishReviewLoad(loadPgnText(row.pgn, {
      side: row.side, saved: row,
      info: named ? null : { white: row.side === 1 ? you : row.opponent, black: row.side === 1 ? row.opponent : you, outcome: null },
      extra: { keep: { site: row.site, pgn: row.pgn, savedId: row.id } },
    }));
  };
  const reviewReturnRef = useRef("home");
  /* Where the profile's Back goes: the page it was opened from. */
  const profileReturnRef = useRef("home");
  const openProfile = () => {
    if (!["profile", "avatar"].includes(siteView)) profileReturnRef.current = ["play", "history"].includes(siteView) ? "home" : siteView;
    setSiteView("profile");
  };
  /* Where Game History's Back goes: the page it was opened from. */
  const historyReturnRef = useRef("home");
  const openReviewPage = () => {
    /* The log-in hint comes on the way out of a graded review, not over it. */
    if (pastedGame && gradeDetail && !storedSession()) nudgeAccount();
    reviewReturnRef.current = siteView === "review" ? reviewReturnRef.current : siteView;
    setSiteView("review");
  };


  /* Three-tier fallback, in order of "works well on the phone this is
     most likely being tapped from":
     1. navigator.share -- the native share sheet. Only real option that
        works reliably from an installed home-screen PWA on iOS; also
        just the better UX on any mobile browser.
     2. Clipboard write -- fine on desktop, but mobile Safari can throw
        "Document is not focused" here depending on what triggered the
        tap, and it silently fails in some in-app browsers (Instagram/
        TikTok webviews) that don't grant clipboard permissions at all.
     3. A real modal showing the link as selectable text. NOT
        window.prompt() -- that's a no-op in iOS standalone/home-screen
        PWA mode (this app is installable), so on exactly the devices
        most likely to reach this fallback, prompt() would show nothing
        and the player would think Share was just broken. */
  const onShare = async () => {
    const hash = encodeGame(playerColor, moveList);
    /* A graded review shares its accuracy too (?a=87-72): the preview card
       shows it, and the link opens the review, graded again on arrival. */
    const acc = reviewing && gradeDetail && !grading ? accuracyParam(gameAccuracies(gradeDetail.plyScores)) : null;
    /* /g/<code>: the server gives link previews a picture of the game. */
    const url = `${window.location.origin}/g/${hash}${acc ? `?a=${acc}` : ""}`;
    track("share", { review: !!acc });
    if (navigator.share) {
      try {
        await navigator.share({ title: "Zlegend2700", text: acc ? "My game review" : "Check out this game!", url });
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return; // player closed the native share sheet
        // any other failure (unsupported target, permission, etc.) -- fall through
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setShareToast("Link copied. Send it to a viewer!");
      setTimeout(() => setShareToast(null), 2500);
    } catch {
      setShareLinkFallback(url);
    }
  };

  const exitReplay = () => newGame(1);
  const replayStep = (delta) => setReplayIndex(i => Math.max(0, Math.min(replayFull.length, i + delta)));
  const toggleReplayPlay = () => setReplayPlaying(p => !p);

  /* eval bar */
  const evalPawns = evalCp / 100;
  const whiteShare = Math.max(4, Math.min(96, 50 + (Math.atan(evalPawns / 3) / (Math.PI / 2)) * 46));
  const evalLabel = Math.abs(evalCp) >= MATE - 300
    ? "M" + Math.ceil((MATE - Math.abs(evalCp)) / 2)
    : (evalPawns > 0 ? "+" : "") + evalPawns.toFixed(1);
  const playerShare = playerColor === 1 ? whiteShare : 100 - whiteShare;

  /* captures */
  const mat = materialState(eng);
  const botColor = -playerColor;
  const botAdvantage = (botColor === 1 ? evalCp : -evalCp) / 100;
  const botMood = botAdvantage < -1 ? "angry" : botAdvantage >= 1 ? "happy" : "neutral";
  const botTaken = botColor === 1 ? mat.capturedBlack : mat.capturedWhite;
  const youTaken = playerColor === 1 ? mat.capturedBlack : mat.capturedWhite;
  const youDiff = playerColor === 1 ? mat.diff : -mat.diff;
  /* A loss to Rank Bot from a winning position gets a replay to share. */
  const heartbreak = useMemo(() => (mode === "play" && result && !pastedGame && !activePuzzle && !spectateMode ? heartbreakFor(moveList, result.winner) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [result]);
  useEffect(() => {
    if (!result || spectateMode || activePuzzle || rushMode || pastedGame) { setBotLine(null); return; }
    if (!session?.user?.id) nudgeAccount(1200);
    setBotLine(pickPostGameLine({
      result,
      playerWon: result.winner === playerColor,
      isDraw: !result.winner,
      youDiff,
      styleLabel: gameStyle.label,
      lostLeadMove: heartbreak?.moveNumber ?? null,
      ...(difficultyRef.current.id === "rank" ? { memory: memoryRef.current, before: memoryBeforeRef.current } : null),
      onWall: difficultyRef.current.id === "rank" && !unrated,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);
  /* He opens every new game with a line, then talks as it goes: about what
     was just taken, a check, a castle, or nothing in particular. */
  const botTalks = mode === "play" && !result && !spectateMode && !activePuzzle && !rushMode && !quizOpening && !pastedGame && !analyzing;
  useEffect(() => {
    if (pastedGame) { setBotLine(null); return; } // a reviewed game isn't against him
    if (!botTalks) return;
    const talk = talkRef.current;
    const ply = moveList.length;
    const wentBack = ply < talk.seen;
    const before = { taken: talk.taken ?? botTaken, lost: talk.lost ?? youTaken };
    talk.seen = ply;
    if (ply === 0) {
      Object.assign(talk, { ply: 0, said: new Set(), flashed: new Set(), taken: [], lost: [], endgame: false });
      setBotLine(pickOpeningLine({ botId: difficultyRef.current.id, games: rankBotGames, memory: memoryRef.current }, talk.said));
      return;
    }
    if (eng.getSide() !== playerColor) return; // he speaks once he's moved
    Object.assign(talk, { taken: botTaken, lost: youTaken });
    if (wentBack) { sayLine("undo", ply); return; }
    if (talk.ply === ply && ply > 1) return; // already spoke on this move
    const bank = gameLineBank({
      botId: difficultyRef.current.id, playerSan: moveList[ply - 2], botSan: moveList[ply - 1], ply, gap: ply - talk.ply,
      edge: botAdvantage, taken: botTaken, takenBefore: before.taken, lost: youTaken, lostBefore: before.lost,
      pieces: 30 - botTaken.length - youTaken.length, endgameSaid: talk.endgame,
    });
    const flash = difficultyRef.current.id === "rank" && bank !== "tookQueen" && bank !== "lostQueen"
      ? flashback(memoryRef.current, { moves: moveList, color: playerColor }, talk.flashed) : null;
    if (flash) { setBotLine(flash); talk.ply = ply; return; }
    if (bank === "endgame") talk.endgame = true;
    if (bank) sayLine(bank, ply);
    else if (ply - talk.ply >= LINE_PLIES) setBotLine(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moveList.length, botTalks, pastedGame, difficultyIdx]);
  /* A long think gets one nudge, not a stream of them. */
  useEffect(() => {
    if (!botTalks || thinking || moveList.length < 2 || siteView !== "play") return undefined;
    const t = setTimeout(() => { if (!document.hidden) sayLineRef.current("slow", moveListRef.current.length); }, SLOW_MS);
    return () => clearTimeout(t);
  }, [botTalks, thinking, moveList.length, siteView]);
  const liveOpening = (mode === "play" && !activePuzzle && !quizOpening)
    ? (ecoData ? detectEcoOpening(moveList, ecoData) : detectOpening(moveList))
    : null;

  const lastMoverColor = lastMove ? Math.sign(eng.pieceAt(M120TO64[lastMove.to])) : 0;
  const isBotLastMove = !analyzing && lastMove && lastMoverColor === botColor;
  const isPlayerLastMove = !analyzing && lastMove && lastMoverColor === playerColor;

  const flipped = playerColor === -1;
  /* The 64-cell board is the most expensive thing this component renders,
     and eng is a mutable object (its reference never changes even when the
     position does) — so this list must cover everything that actually
     drives eng's position or the cells' own display, or a move could apply
     without the board visually updating. Rebuilding it only when one of
     these actually changes means unrelated state (volume, toasts, track
     name, quiz feedback text, ...) no longer forces React to re-diff all
     64 squares on every render. */
  /* Stepping back through the moves puts the king back. */
  /* Watch Bots never sets reviewIndex (null = looking at the live position). */
  const showMateFx = !!mateFx && (reviewIndex == null || reviewIndex === moveList.length);
  const rows = useMemo(() => {
    const gradeHere = (reviewing && moveGrades && reviewIndex >= 1) ? moveGrades[reviewIndex - 1] : null;
    const built = [];
    for (let vr = 0; vr < 8; vr++) {
      const r = flipped ? vr : 7 - vr;
      const cells = [];
      for (let vf = 0; vf < 8; vf++) {
        const f = flipped ? 7 - vf : vf;
        const i64 = r * 8 + f;
        const sq120 = M64TO120[i64];
        const p = eng.pieceAt(i64);
        const light = (r + f) % 2 === 1;
        const isSel = selected === i64;
        const isTarget = targets.includes(i64);
        const isLast = lastMove && (lastMove.from === sq120 || lastMove.to === sq120);
        const isBotLast = isBotLastMove && isLast;
        const isPlayerLast = isPlayerLastMove && isLast;
        const isHintFrom = hintMove && hintMove.from === sq120;
        const isHintTo = hintMove && hintMove.to === sq120;
        const kingInCheck = p * eng.getSide() === WK && eng.inCheckNow();
        const isDragFrom = dragFrom === i64;
        const isDragOver = dragFrom >= 0 && dragOverSquare === i64 && dragOverSquare !== dragFrom;
        const squareName = FILES[f] + (r + 1);
        const pieceLabel = p !== EMPTY ? `${p > 0 ? "White" : "Black"} ${PIECE_NAME[Math.abs(p)]}` : "empty";
        const stateBits = [isSel && "selected", isTarget && "legal move", kingInCheck && "in check"].filter(Boolean);
        const ariaLabel = `${squareName}, ${pieceLabel}` + (stateBits.length ? `, ${stateBits.join(", ")}` : "");
        cells.push(
          <div key={i64} role="gridcell" tabIndex={0} aria-label={ariaLabel}
            onClick={() => onSquareClick(i64)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSquareRef.current(i64); } }}
            onPointerDown={(e) => onSquarePointerDown(i64, e)}
            onPointerMove={(e) => onDragPointerMoveRef.current(e)}
            onPointerUp={(e) => onDragPointerUpRef.current(e)}
            onPointerCancel={(e) => onDragPointerCancelRef.current(e)}
            className={"sq " + (light ? "light" : "dark") + (isSel ? " sel" : "") + (isLast ? " last" : "") +
              (isBotLast ? " botLast" : "") + (isPlayerLast ? " playerLast" : "") +
              (kingInCheck ? " chk" : "") + (isHintFrom ? " hintFrom" : "") + (isHintTo ? " hintTo" : "") +
              (isDragOver ? " dragOver" : "")}>
            {p !== EMPTY && !isDragFrom && !(showMateFx && mateFx.sq === i64) && <img className={"pc " + (p > 0 ? "w" : "b") + (pieceSetId === "sweetheart" && Math.abs(p) === 6 ? " kingBoost" : "") + (pieceSetId === "sweetheart" && p === -2 ? " knightBoost" : "")} src={pieceImgSrc(Math.abs(p), p > 0)} alt="" draggable="false" />}
            {gradeHere && lastMove && lastMove.to === sq120 && <span className={"boardGrade " + gradeHere + (vf === 7 ? " edgeR" : "") + (vr === 0 ? " edgeT" : "")} role="img" aria-label={`Graded: ${gradeHere}`} title={gradeHere}><GradeMark grade={gradeHere} size={13} /></span>}
            {isTarget && <span className={"dot" + (p !== EMPTY ? " ring" : "")} />}
            {showCoords && vf === 0 && <span className="coord rk">{r + 1}</span>}
            {showCoords && vr === 7 && <span className="coord fl">{FILES[f]}</span>}
          </div>
        );
      }
      built.push(<div key={vr} role="row" className="brow">{cells}</div>);
    }
    return built;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eng, flipped, selected, targets, lastMove, hintMove, isBotLastMove, isPlayerLastMove,
      moveList, reviewIndex, replayIndex, replayFull, analysisExtra, mode, pieceSetId, dragFrom, dragOverSquare,
      reviewing, moveGrades, showCoords]);

  const pairs = [];
  for (let i = 0; i < moveList.length; i += 2) pairs.push([moveList[i], moveList[i + 1]]);
  const shownPly = reviewing ? reviewIndex : moveList.length;
  const curMoveIdx = shownPly - 1;

  /* GamePanel's Analysis tab content -- unchanged logic from before the
     Scoresheet/Bot Analysis boxes merged into one tabbed card, just
     computed here instead of inline JSX so it can be handed to GamePanel
     as a prop. Still five mutually-exclusive real states (puzzle/rush,
     quiz, opening replay, normal bot analysis), nothing stubbed. */
  const analysisLabel = activePuzzle ? (rushMode ? "Rush" : "Puzzle") : quizOpening ? "Quiz" : activeOpening ? "Opening" : "Analysis";
  /* Shared by ExploreDock and BottomNav so the currently-open tool
     highlights consistently on both. Only tracks tools the nav can
     actually open now (Home/Login/Music/Settings) -- Openings/Puzzles/
     Spectate/Blind Chess still have their own open state elsewhere for
     the home-page mode grid, they just don't light up this nav. Home
     itself is never "active" here since clicking it navigates away from
     this screen (ExploreDock/BottomNav only render in the play view). */
  const playerAdvantageCp = playerColor === 1 ? evalCp : -evalCp;
  const analysisContent = (
    <AnalysisPanel hideLine={difficultyRef.current.id === "rank" && mode === "play" && !result && !pastedGame && !spectateMode && !unrated} siteAccuracy={pastedGame ? reviewInfo?.siteAccuracy : null} activePuzzle={activePuzzle} missedAttempt={missedAttempt} puzzleSolved={puzzleSolved} puzzleFeedback={puzzleFeedback} eng={eng} rushMode={rushMode} rushResult={rushResult} toggleAnalyze={toggleAnalyze} analyzing={analyzing} analysisBusy={analysisBusy} quizOpening={quizOpening} moveList={moveList} quizFeedback={quizFeedback} activeOpening={activeOpening} replayIndex={replayIndex} grading={grading} gradeProgress={gradeProgress} reviewing={reviewing} moveGrades={moveGrades} mode={mode} pastedGame={pastedGame} playerColor={playerColor} gradeDetail={gradeDetail} reviewIndex={reviewIndex} setReviewIndex={setReviewIndex} practiceQueue={practiceQueue} practice={practice} startPractice={startPractice} info={info} evalLabel={evalLabel} sweetheart={sweetheart} uiT={uiT} playerAdvantageCp={playerAdvantageCp} onShareReview={onShare} saving={saving} me={{ profile: profile ?? guest, avatar }} onOpenProfile={openProfile} />
  );

  const inChk = eng.inCheckNow() && !result;
  /* Only the Stockfish tiers (and Rank Bot, which runs on Stockfish) wait
     on the WASM boot. Engine uses the homemade worker, which has
     no such delay, so they shouldn't be told the engine is warming up. */
  const usesStockfish = !!(difficultyRef.current.stockfishElo || difficultyRef.current.adaptive);
  const replayLabel = activeOpening ? activeOpening.name : "Shared game";
  const status = spectateMode
    ? (result ? `${result.reason} · ${result.text}`
        : spectatePaused ? `Paused: ${DIFFICULTIES[spectateWhiteIdx].label} vs ${DIFFICULTIES[spectateBlackIdx].label}`
        : `${DIFFICULTIES[spectateWhiteIdx].label} vs ${DIFFICULTIES[spectateBlackIdx].label}, ${eng.getSide() === 1 ? "White" : "Black"} to move`)
    : mode === "replay"
    ? (replayIndex === 0 ? `${replayLabel}: starting position` : replayIndex === replayFull.length ? `${replayLabel}: final position` : `${replayLabel}, move ${fullMoves(replayIndex)}`)
    : quizOpening
    ? `Quiz: ${quizOpening.name}, move ${fullMoves(Math.min(moveList.length + 1, quizOpening.moves.length))} of ${fullMoves(quizOpening.moves.length)}`
    /* Puzzles have no bot: say what the puzzle needs, and that it is done. */
    : activePuzzle
    ? (puzzleSolved ? (eng.inCheckNow() && eng.legalMoves().length === 0 ? "Checkmate. Puzzle done" : "Puzzle done") : eng.getSide() === playerColor ? "Your move" : "Their move")
    : reviewing && gradeStopped && !moveGrades
    ? "The engine stopped. Tap Analyze"
    : pastedGame && reviewInfo?.outcome
    ? reviewInfo.outcome
    : result
    ? `${result.reason} · ${result.text}`
    : pastedGame
    ? "Reviewing this game"
    : thinking ? (!engineWarm && usesStockfish ? "Warming up the engine… first move only" : "Zlegend2700 is calculating…")
    : eng.getSide() === playerColor ? `Your move, ${playerName || "challenger"}` : "Bot to move";

  const arrowPoint = (sq120) => arrowPointAt(sq120, flipped);

  /* Slides the piece that just moved instead of letting it teleport. The
     board has already re-rendered by the time this runs, so the piece is
     started back on its old square and animated home. Only for a single
     step forward: stepping backward or jumping through a review would
     otherwise replay a move that isn't the one that just changed the board.
     A drag skips it too, since the hand already moved the piece there. */
  const slidePlyRef = useRef(eng.plyCount());
  useLayoutEffect(() => {
    const ply = eng.plyCount();
    const steppedForward = ply === slidePlyRef.current + 1;
    const dragged = suppressSlideRef.current;
    slidePlyRef.current = ply;
    suppressSlideRef.current = false;
    const board = boardRef.current;
    if (!lastMove || !steppedForward || dragged || !board) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const slideMs = PIECE_SPEEDS[pieceSpeedRef.current] ?? PIECE_SLIDE_MS;
    if (!slideMs) return;
    const squareSize = board.clientWidth / 8;
    const slide = (a, b) => {
      const cell = board.children[Math.floor(b.y)]?.children[Math.floor(b.x)];
      const piece = cell?.querySelector("img.pc");
      if (!piece) return;
      /* Keep any resting transform (the Sweetheart king and knight are
         scaled) so the piece doesn't change size mid-slide. */
      const resting = getComputedStyle(piece).transform;
      const rest = resting === "none" ? "" : resting;
      const dx = (a.x - b.x) * squareSize, dy = (a.y - b.y) * squareSize;
      cell.style.zIndex = 4; // ride above the squares it crosses
      const anim = piece.animate(
        [{ transform: `translate(${dx}px, ${dy}px) ${rest}` }, { transform: rest || "none" }],
        { duration: slideMs, easing: "ease-out" },
      );
      const done = () => { cell.style.zIndex = ""; };
      anim.onfinish = done;
      anim.oncancel = done;
    };
    const from = arrowPoint(lastMove.from), to = arrowPoint(lastMove.to);
    slide(from, to);
    /* Castling moves two pieces, and lastMove only names the king. */
    if (Math.abs(to.x - from.x) === 2 && Math.abs(eng.pieceAt(M120TO64[lastMove.to])) === WK) {
      const dir = Math.sign(to.x - from.x);
      slide({ x: dir > 0 ? 7.5 : 0.5, y: to.y }, { x: from.x + dir, y: to.y });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastMove]);
  /* Shared with the lesson boards; see utils/arrowGeometry.js. */
  const arrowGeometry = (arrow) => arrowGeometryFor(arrow, flipped);
  /* Drawn only while analysis is on, and only on the position it was
     worked out for: every arrow carries its position, so a stale one can
     never sit on the pieces after the board changes. */
  const arrowLine = canAnalyze && analyzing && bestArrow && bestArrow.at === posKey(eng) ? arrowGeometry(bestArrow) : null;
  /* Reviewing a slip, the move that should have been played, drawn on the
     position it was played in. */
  const mateFxProps = showMateFx ? {
    ...arrowPoint(M64TO120[mateFx.sq]),
    src: pieceImgSrc(6, mateFx.loser === 1),
    colorClass: mateFx.loser === 1 ? "w" : "b",
    title: "Checkmate",
    subtitle: spectateMode ? `${mateFx.winner === 1 ? "White" : "Black"} wins` : mateFx.winner === playerColor ? "You win!" : "Zlegend2700 wins",
    done: mateFx.done,
  } : null;
  const betterMoveLine = (() => {
    const played = reviewIndex - 1;
    const grade = moveGrades?.[played];
    const best = gradeDetail?.bestSans?.[played];
    if (!reviewing || practice || analysisExtra.length || !["inaccuracy", "mistake", "blunder", "miss"].includes(grade)) return null;
    if (!best || best === moveList[played] || !gradeDetail.fens) return null;
    const probe = createEngine();
    probe.loadFen(gradeDetail.fens[played]);
    const move = probe.legalMoves().find((m) => probe.sanOf(m) === best);
    return move === undefined ? null : arrowGeometry({ from: mFrom(move), to: mTo(move) });
  })();

  /* Home page mode cards drop straight into the matching part of the
     Play screen rather than making the player navigate there themselves
     -- each of these already exists as its own control elsewhere in the
     app (the Puzzles/Openings/Spectate/Blind Chess icon-row buttons, the
     Rush row inside the Puzzles modal, the Rank Bot difficulty option),
     this just triggers the same state changes those already do. */
  const enterMode = (modeId) => {
    /* Leaderboard is the one exception -- reachable mid-rush from the
       heartbreak screen's own trophy button, and leaderboardReturnRef
       relies on rushMode/rushResult still being set so Back can drop the
       player straight back into their results. Every other destination
       here is a real "I'm done with whatever I was doing" move. */
    if (modeId === "leaderboard") { leaderboardReturnRef.current = "home"; setSiteView("leaderboard"); return; }
    recordLiveRush();
    leaveActivity();
    if (modeId === "lessons") { setSiteView("lessons"); return; }
    if (modeId === "review") { openReviewPage(); return; }
    if (modeId === "history") { historyReturnRef.current = siteView === "history" ? historyReturnRef.current : siteView; setSiteView("history"); return; }
    if (modeId === "puzzles") { setSiteView("puzzlesHome"); ensurePuzzlesLoaded(); return; }
    if (modeId === "openings" || modeId === "rush") { setSiteView(modeId); return; }
    if (modeId === "spectate") { setSiteView("watch"); return; }
    if (modeId === "blind") { setBlindStart("game"); setSiteView("blind"); return; }
    setSiteView("play");
    if (modeId === "rank") {
      const idx = DIFFICULTIES.findIndex(d => d.id === "rank");
      if (idx >= 0) onDifficultyChange(idx);
    }
  };

  /* A game to come back to is one the player has moved in. As Black the bot
     moves first by itself, and that alone isn't a game worth resuming. */
  /* "Get the app", once: after a phone player finishes their second game
     (someone who came back for another likes the site), a few seconds on
     so the end of the game shows first. Never if it's already installed,
     or the browser can't do it. */
  useEffect(() => {
    if (!result || mode !== "play" || pastedGame || spectateMode || activePuzzle) return undefined;
    const finished = loadSetting("gamesFinished", 0) + 1;
    saveSetting("gamesFinished", finished);
    if (finished < 2 || loadSetting("installNudged", false) || !installOffered() || window.innerWidth >= 768) return undefined;
    const t = setTimeout(() => { saveSetting("installNudged", true); openInstall("after_game"); }, 4000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);
  const hasLiveGame = mode === "play" && !result && !pastedGame && !activePuzzle && !quizOpening && !spectateMode && moveList.length > (playerColor === 1 ? 0 : 1);
  /* What Learn shows of the training. `finding` is what it works on: null
     without a report, or when there's nothing in it to train. */
  const trainingInfo = () => {
    const report = ownReport();
    const today = training?.day === utcDay() && training.key === report?.key ? training : null;
    return {
      games: report?.report.games ?? 0, finding: trainable(report)[0] ?? null,
      solved: today?.done.length ?? 0, of: today ? today.done.length + today.queue.length : 0, done: trainingDone(today, utcDay()),
      loading: trainingLoading, onStart: startTraining, misses: loadMisses().length, onMisses: practiceMisses, onReport: openReviewPage,
    };
  };
  const openDaily = () => {
    const daily = homeDaily ?? dailyPuzzle(pz.PUZZLES);
    if (!daily) return;
    leaveActivity();
    ensurePuzzlesLoaded(); // for "next puzzle" afterwards
    dailyOnBoardRef.current = daily.id;
    startPuzzle(daily);
    setSiteView("play");
  };
  /* The board's address says what's on it, so a refresh lands on that
     mode instead of a bot game (only bot games are saved to resume):
     today's puzzle /daily, Puzzle Rank /ranked, a Rush /rush, training
     /lessons, Watch Bots
     /watch, a reviewed game /review, an opening /openings, a shared game
     its own /g/ link, and a game against the bot /game. */
  const dailyOnBoardRef = useRef(null);
  useEffect(() => {
    if (siteView !== "play") return;
    const daily = !!activePuzzle && activePuzzle.id === dailyOnBoardRef.current;
    if (!daily) dailyOnBoardRef.current = null;
    const shared = mode === "replay" && !activeOpening && sharedPathRef.current;
    const want = daily ? "/daily" : rushMode ? "/rush" : coached ? "/lessons" : rankMode && activePuzzle ? "/ranked" : spectateMode ? "/watch"
      : pastedGame ? "/review" : activeOpening || quizOpening ? "/openings" : shared || "/game";
    boardPathRef.current = want;
    setPageTitle(titleFor(want === "/game" || want.startsWith("/g/") ? "play" : viewForPath(want)), want);
    const here = window.location.pathname;
    if (here !== want && (BOARD_PATHS.includes(here) || here.startsWith("/g/"))) history.replaceState(history.state, "", want + window.location.search);
  }, [siteView, activePuzzle, rushMode, rankMode, coached, spectateMode, pastedGame, activeOpening, quizOpening, mode]);
  /* /daily is today's puzzle at its own address (shareable, and a page
     search can find): arriving there opens it on the board at once. */
  useEffect(() => {
    if (siteView !== "daily") return;
    let live = true;
    loadDailyPuzzle().then((p) => {
      if (!live) return;
      if (!p) { setSiteView("puzzlesHome"); return; }
      leaveActivity();
      ensurePuzzlesLoaded();
      dailyOnBoardRef.current = p.id;
      startPuzzle(p);
      setSiteView("play");
    }, () => { if (live) setSiteView("puzzlesHome"); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteView]);
  /* A finished game may still be on the board, so Play starts a fresh one
     instead of reopening it. */
  /* A newcomer's one tap to a game (Home's "New here?" card, the welcome
     sheet): straight onto the board against Rank Bot, the bot that finds
     their level, instead of the Play menu. A game already going resumes. */
  /* Resume, for pages that would end the game in progress (LiveGameNote). */
  const resumeGame = hasLiveGame ? () => setSiteView("play") : null;
  const quickPlay = () => (hasLiveGame ? setSiteView("play") : startFromHub(DIFFICULTIES.findIndex((d) => d.id === "rank")));
  /* A new game from Home or the Play page: White or Black at random (the
     New button's picker has Random too, beside White and Black). */
  const startFromHub = (idx) => {
    leaveActivity();
    onDifficultyChange(idx);
    newGame(Math.random() < 0.5 ? 1 : -1);
    setSiteView("play");
  };

  /* Settings and Juice Box open from the header on any page, so they live
     up here beside it instead of inside the Play screen. Everything else
     stays with Play: the Rush results popup, for one, has to stay put while
     the player steps over to the Leaderboard and back. */
  const boardVars = { "--boardLight": getBoardColor(boardColorId).light, "--boardDark": getBoardColor(boardColorId).dark };
  const appOverlays = (
    <div className="appOverlays" style={boardVars}>
      {(musicOpen || settingsOpen || pieceDesignsOpen || boardColorsOpen) && (
        <Suspense fallback={null}>
          <AppPopups allSkins={session?.user?.app_metadata?.role === "creator"} sweetheart={sweetheart} chooseTheme={chooseTheme} sfxOn={sfxOn} toggleSfx={toggleSfx} boardColorId={boardColorId} boardColorsOpen={boardColorsOpen} chooseBoardColor={chooseBoardColor} choosePieceSet={choosePieceSet} closeMusic={closeMusic} closeSettings={closeSettings} fmtTime={fmtTime} hideEvalBar={hideEvalBar} isMp3Source={isMp3Source} jbDisabled={jbDisabled} jbPlaying={jbPlaying} jbTrackLabel={jbTrackLabel} mp3Buffering={mp3Buffering} mp3CurrentTime={mp3CurrentTime} mp3Duration={mp3Duration} mp3Idx={mp3Idx} mp3Shuffle={mp3Shuffle} mp3Tracks={mp3Tracks} musicOpen={musicOpen} musicSource={musicSource} nextTrack={nextTrack} onVolume={onVolume} pickMp3Track={pickMp3Track} pieceDesignsOpen={pieceDesignsOpen} pieceImgSrc={pieceImgSrc} pieceSetId={pieceSetId} prevTrack={prevTrack} seekMp3={seekMp3} setBoardColorsOpen={setBoardColorsOpen} setMusicSource={setMusicSource} setPieceDesignsOpen={setPieceDesignsOpen} setSettingsOpen={setSettingsOpen} settingsOpen={settingsOpen} toggleEvalBar={toggleEvalBar} showCoords={showCoords} toggleCoords={toggleCoords} pieceSpeed={pieceSpeed} choosePieceSpeed={choosePieceSpeed} toggleMusic={toggleMusic} toggleShuffle={toggleShuffle} trackName={trackName} volume={volume} />
        </Suspense>
      )}
    </div>
  );

  const renderPage = () => {
  if (siteView === "home") {
    return (
      <HomePage
        onGetApp={() => openInstall("home")}
        onNavigate={(path) => { leaveActivity(); setSiteView(viewForPath(path)); }}
        onEnter={enterMode}
        onPlay={() => onSection("play")}
        onQuickPlay={quickPlay}
        onTactica={() => { leaveActivity(); setTacticaStart(null); setSiteView("tactica"); }}
        hasLiveGame={hasLiveGame}
        firstVisit={isFirstVisitRef.current}
        rankElo={playerRating}
        rankGames={rankBotGames}
        sweetheart={sweetheart}
        boardColors={getBoardColor(boardColorId)}
        pieceImgSrc={pieceImgSrc}
      />
    );
  }

  if (siteView === "playHub") {
    return (
      <PlayPage
        levels={PLAY_LEVELS}
        hasLiveGame={hasLiveGame}
        onPick={startFromHub}
        onResume={() => setSiteView("play")}
        onQuit={quitGame}
        onMode={enterMode}
        onLobby={() => setSiteView("lobby")}
        onTactica={() => { setTacticaStart(null); setSiteView("tactica"); }}
        onSelf={() => setSiteView("practice")}
        sweetheart={sweetheart}
      />
    );
  }

  if (siteView === "practice") {
    return (
      <Suspense fallback={null}>
        <SelfPlayPage
          pieceSetId={pieceSetId}
          boardVars={boardVars}
          sweetheart={sweetheart}
          onBack={() => setSiteView("playHub")}
          onTactica={() => { setTacticaStart("self"); setSiteView("tactica"); }}
        />
      </Suspense>
    );
  }

  if (siteView === "lobby") {
    return (
      <Suspense fallback={null}>
        <LobbyPage
          session={session}
          profile={baseProfile}
          displayName={displayName}
          avatar={avatar}
          pieceSetId={pieceSetId}
          rating={playerRating}
          onRated={onRated}
          onBack={() => setSiteView("playHub")}
          onSignIn={openSignIn}
          sweetheart={sweetheart}
          onMatchLive={setPvpLive}
        />
      </Suspense>
    );
  }

  if (["openings", "watch", "ranked", "rush"].includes(siteView)) {
    return (
      <Suspense fallback={null}>
        <ModePages rushRace={rushRace} leaveRace={() => { setRushRace(null); history.replaceState(history.state, "", pathForView("rush") + withoutRace(window.location.search)); }} rushLoading={rushLoading} rank={rank} rankLoading={rankLoading} startRankPuzzle={startRankPuzzle} siteView={siteView} openLeaderboard={openLeaderboard} rushDuration={rushDuration} rushBestMap={rushBestMap} setSiteView={setSiteView} setSpectateBlackIdx={setSpectateBlackIdx} setSpectateOpeningId={setSpectateOpeningId} spectateFen={spectateFen} setSpectateFen={setSpectateFen} spectateSpeed={spectateSpeed} setSpectateSpeed={setSpectateSpeed} setSpectateWhiteIdx={setSpectateWhiteIdx} spectateBlackIdx={spectateBlackIdx} spectateOpeningId={spectateOpeningId} spectateWhiteIdx={spectateWhiteIdx} startOpening={startOpening} startRush={startRush} startSpectate={startSpectate} onCourses={() => { setTrainerStart(true); setSiteView("lessons"); }} sweetheart={sweetheart} onResumeGame={resumeGame} />
      </Suspense>
    );
  }

  if (siteView === "tactica") {
    tacticaOpens = tacticaStart;
    return (
      <Suspense fallback={<div style={{ position: "relative", height: "calc(100dvh - var(--headerH))" }}><TacticaLoading /></div>}>
        <TacticaPage
          pieceImgSrc={pieceImgSrc} sweetheart={sweetheart}
          start={tacticaStart} onExit={() => (tacticaStart === "self" ? setSiteView("practice") : onSection(tacticaStart ? "puzzles" : "play"))}
          onLeaderboard={(board) => openLeaderboard(180, board)}
          onRegisterBack={(fn) => { backInterceptRef.current = fn; innerViewRef.current = "tactica"; }}
          player={{ session, profile: baseProfile, displayName, avatar, onSignIn: openSignIn, rating: playerRating, onRated }}
        />
      </Suspense>
    );
  }

  if (siteView === "guides") {
    return (
      <Suspense fallback={null}>
        <GuidesPage onBack={() => setSiteView("lessons")} sweetheart={sweetheart} />
      </Suspense>
    );
  }

  if (siteView === "privacy" || siteView === "terms" || siteView === "accessibility") {
    return (
      <Suspense fallback={null}>
        <LegalPage doc={siteView} onBack={() => setSiteView("home")} sweetheart={sweetheart} />
      </Suspense>
    );
  }

  if (siteView === "profile") {
    return (
      <Suspense fallback={null}>
        <ProfilePage
          key={session?.user?.id ?? "guest"}
          userId={session?.user?.id ?? null}
          puzzleRank={rank}
          onPuzzleRank={() => setSiteView("ranked")}
          profile={profile ?? guest}
          account={account}
          link={link}
          onLink={linkPlayer}
          rating={playerRating}
          streak={currentStreak(dailyStreak, utcDay())}
          displayName={displayName}
          playerName={playerName}
          onOpenReview={openSavedReview}
          onPractice={practiceSaved}
          onReview={openReviewPage}
          onAllSaved={() => { saveSetting("reviewSource", "saved"); openReviewPage(); }}
          unsaved={!!unsavedReview}
          onRetrySave={() => keepHeldReview(unsavedReview, session.user.id)}
          onSaveName={saveProfileName}
          onBack={() => setSiteView(profileReturnRef.current)}
          onSignIn={openSignIn}
          onSignOut={signOut}
          onYourGames={() => enterMode("history")}
          avatar={avatar}
          onSaveAvatar={savePicture}
          onEditAvatar={() => setSiteView("avatar")}
          sweetheart={sweetheart}
        />
      </Suspense>
    );
  }

  if (siteView === "avatar") {
    return (
      <Suspense fallback={null}>
        <AvatarBuilderPage
          avatar={avatar}
          signedIn={!!session?.user?.id}
          onSave={savePicture}
          onBack={() => setSiteView("profile")}
          sweetheart={sweetheart}
        />
      </Suspense>
    );
  }

  if (siteView === "daily") {
    return (
      <div className="root">
        <p role="status" className="m-0 mt-10 text-sm" style={{ color: "var(--liliac)" }}>Loading today&apos;s puzzle…</p>
      </div>
    );
  }

  if (siteView === "puzzlesHome") {
    return (
      <PuzzlesHomePage
        onResumeGame={resumeGame}
        onBack={() => setSiteView("home")}
        onDaily={openDaily}
        onLeaderboard={() => openLeaderboard(leaderboardDuration)}
        onRanked={() => { leaveActivity(); startRankPuzzle(); }}
        rankRating={rank.played ? rank.rating : null}
        rankLoading={rankLoading}
        dailyStreak={dailyStreak}
        onRush={() => { leaveActivity(); setSiteView("rush"); }}
        onTactica={() => { leaveActivity(); setTacticaStart("blitz"); setSiteView("tactica"); }}
        sweetheart={sweetheart}
        puzzlesReady={!!puzzlesData}
        dailySolved={dailySolvedDate === todayKey()}
      />
    );
  }

  if (siteView === "leaderboard") {
    return (
      <LeaderboardPage
        initialDuration={leaderboardDuration}
        initialBoard={leaderboardBoard}
        onBack={() => setSiteView(leaderboardReturnRef.current)}
        onWatch={watchWallGame}
        sweetheart={sweetheart}
      />
    );
  }

  if (siteView === "review") {
    return (
      <GameReviewPage
        onBack={() => setSiteView(reviewReturnRef.current === "play" && !hasLiveGame ? "home" : reviewReturnRef.current)}
        onReview={reviewPastedGame}
        onImport={reviewImportedGame}
        onOpenSaved={reviewSavedGame}
        onHistory={() => enterMode("history")}
        hasLiveGame={hasLiveGame}
        rating={playerRating}
        link={link}
        onLink={linkPlayer}
        userId={session?.user?.id ?? null}
        onOpenKept={openSavedReview}
        onTrain={startTraining}
        trainingLoading={trainingLoading}
        onSignIn={openSignIn}
        sweetheart={sweetheart}
      />
    );
  }

  if (siteView === "history") {
    return (
      <Suspense fallback={null}>
        <GameHistoryPage
          onResumeGame={resumeGame}
          onBack={() => setSiteView(historyReturnRef.current === "play" ? "home" : historyReturnRef.current)}
          onOpenSaved={reviewSavedGame}
          profile={profile}
          onSignIn={openSignIn}
          sweetheart={sweetheart}
        />
      </Suspense>
    );
  }

  if (siteView === "blind") {
    return (
      <Suspense fallback={null}>
        <BlindTrainerPage key={blindStart} startScreen={blindStart} onBack={() => setSiteView(blindStart === "game" ? "playHub" : "lessons")} onRegisterBack={(fn) => { backInterceptRef.current = fn; innerViewRef.current = "blind"; }} sweetheart={sweetheart} pieceSetId={pieceSetId} session={session} />
      </Suspense>
    );
  }

  if (siteView === "lessons") {
    return (
      <LessonsPage
        onRegisterBack={(fn) => { backInterceptRef.current = fn; innerViewRef.current = "lessons"; }}
        onBlind={() => { setBlindStart("home"); setSiteView("blind"); }}
        onOpenings={() => enterMode("openings")}
        startTrainer={trainerStart}
        startTraining={trainingStart}
        onStarted={() => { setTrainerStart(false); setTrainingStart(false); }}
        training={trainingInfo()}
        sweetheart={sweetheart}
      />
    );
  }

  return (
    <Suspense fallback={null}>
      <PlayView training={activePuzzle?.training ? training : null} startTraining={startTraining} openTraining={openTraining} hints={hints} hintPuzzle={hintPuzzle} coachLine={coached ? coachText({ puzzle: activePuzzle, moves: moveList, solved: puzzleSolved, solutionShown, why: whyText, hints, own: ownMiss.id === activePuzzle.id ? ownMiss : {} }) : null} missMode={missMode} missesLeft={missMode ? loadMisses().length : 0} practiceMisses={practiceMisses} canExplain={!!wrongTry} whyText={whyText} showWhy={showWhy} practiceMore={practiceRun?.left.length ? () => practiceSaved(practiceRun.left) : null} dailyStreak={dailyStreak} rankMode={rankMode} rank={rank} rankDone={rankDone} rankLoading={rankLoading} rankStartRef={rankStartRef} startRankPuzzle={startRankPuzzle} showRankSolution={showRankSolution} mateFxProps={mateFxProps} rechecking={rechecking} betterMoveLine={betterMoveLine} rankTestNote={rankBotTest && difficultyRef.current.id === "rank" ? (rankTestNote || {}) : null} activeOpening={activeOpening} activePuzzle={activePuzzle} analysisBusy={analysisBusy} analysisContent={analysisContent} analysisLabel={analysisLabel} analysisMove={analysisMove} analyzing={analyzing} arrowLine={arrowLine} bestArrow={bestArrow} boardColorId={boardColorId} boardRef={boardRef} boardVars={boardVars} botColor={botColor} botLine={botLine} heartbreak={heartbreak} boardColors={getBoardColor(boardColorId)} audioContext={audio.context} sfxOn={sfxOn} botMood={botMood} botTaken={botTaken} colorPick={colorPick} curMoveIdx={curMoveIdx} difficultyIdx={difficultyIdx} difficultyRef={difficultyRef} displayName={displayName} playerName={playerName} dragCellSize={dragCellSize} dragFrom={dragFrom} dragPos={dragPos} eng={eng} evalLabel={evalLabel} evalPawns={evalPawns} exitMissedAttempt={exitMissedAttempt} exitPractice={exitPractice} exitPuzzle={exitPuzzle} exitReplay={exitReplay} exitRush={exitRush} endRush={endRush} formatClock={formatClock} gameStyle={gameStyle} gradeDetail={gradeDetail} gradeProgress={gradeProgress} grading={grading} hideEvalBar={hideEvalBar} hideRushSummary={hideRushSummary} hinting={hinting} inChk={inChk} liveOpening={liveOpening} missedAttempt={missedAttempt} mode={mode} moveGrades={moveGrades} moveList={moveList} nameDraft={nameDraft} nameEditOpen={nameEditOpen} newGame={newGame} newGameConfirm={newGameConfirm} onCopyPgn={onCopyPgn} onDifficultyChange={onDifficultyChange} onHint={onHint} openLeaderboard={openLeaderboard} openReviewPage={openReviewPage} pairs={pairs} pastedGame={pastedGame} pauseSpectate={pauseSpectate} pgnToast={pgnToast} pieceImgSrc={pieceImgSrc} pieceSetId={pieceSetId} playMove={playMove} playerAdvantageCp={playerAdvantageCp} playerColor={playerColor} playerShare={playerShare} practice={practice} practiceMove={practiceMove} practiceNext={practiceNext} practiceReveal={practiceReveal} promo={promo} puzzleBand={puzzleBand} puzzleFeedback={puzzleFeedback} puzzleMove={puzzleMove} puzzleSolved={puzzleSolved} solutionShown={solutionShown} unrated={unrated} quizDoneToast={quizDoneToast} quizMove={quizMove} quizOpening={quizOpening} rankBotAssessedElo={rankBotAssessedElo} rankBotGames={rankBotGames} playerRating={playerRating} replayFull={replayFull} replayIndex={replayIndex} replayPlaying={replayPlaying} replayStep={replayStep} result={result} resumeSpectate={resumeSpectate} reviewSpectateGame={reviewSpectateGame} spectateFromFen={!!spectateStartFenRef.current} spectateFen={spectateFen} reviewIndex={reviewIndex} reviewInfo={reviewInfo} reviewMissedPuzzle={reviewMissedPuzzle} reviewing={reviewing} rows={rows} rushDuration={rushDuration} rushMilestone={rushMilestone} rushLog={rushLog} rushRace={rushRace} rushStartRef={rushStartRef} rushLoading={rushLoading} rushMissedSolved={rushMissedSolved} playAgain={retryRush} rushMistakes={rushMistakes} rushMode={rushMode} rushResult={rushResult} rushSolved={rushSolved} rushSummaryOpen={rushSummaryOpen} rushTimeLeft={rushTimeLeft} saveDisplayName={saveDisplayName} setColorPick={setColorPick} setNameDraft={setNameDraft} setNameEditOpen={setNameEditOpen} setNewGameConfirm={setNewGameConfirm} setPlayerColor={setPlayerColor} setPromo={setPromo} setReplayIndex={setReplayIndex} setReviewIndex={setReviewIndex} setRushSummaryOpen={setRushSummaryOpen} setShareLinkFallback={setShareLinkFallback} setShareToast={setShareToast} setSiteView={setSiteView} shareLinkFallback={shareLinkFallback} shareToast={shareToast} spectateBlackIdx={spectateBlackIdx} spectateMode={spectateMode} spectateOpeningId={spectateOpeningId} spectatePaused={spectatePaused} spectateWhiteIdx={spectateWhiteIdx} startPuzzle={startPuzzle} startQuiz={startQuiz} startSpectate={startSpectate} status={status} stopSpectate={stopSpectate} sweetheart={sweetheart} thinking={thinking} toggleAnalyze={toggleAnalyze} toggleReplayPlay={toggleReplayPlay} uiT={uiT} undo={undo} youDiff={youDiff} youTaken={youTaken} onQuit={quitGame} profile={profile ?? (guestHasPicture ? guest : null)} accountAvatar={avatar} signedIn={!!session?.user?.id} onSignIn={saving.state ? null : openSignIn} />
    </Suspense>
  );
  };

  /* Leaving a Rush that has solves, by the header or bottom bar, still
     records it (score, personal best, leaderboard) like End Rush. It used
     to vanish unrecorded. */
  const recordLiveRush = () => {
    if (rushMode && !rushFinishedRef.current && rushSolvedRef.current > 0) finishRush("ended");
  };
  const onSection = (id) => {
    recordLiveRush();
    if (id === "home") { leaveActivity(); setSiteView("home"); }
    else if (id === "play" && hasLiveGame) setSiteView("play");
    else if (id === "play") { leaveActivity(); setSiteView("playHub"); }
    else enterMode(id === "learn" ? "lessons" : id);
  };
  /* Hidden during an activity so the board gets the screen. The header's
     logo is still there as the way out. */
  const focused = siteView === "tactica" || (siteView === "lobby" && pvpLive) || siteView === "play" && (rushMode || !!activePuzzle || spectateMode
    || (mode === "play" && moveList.length > 0 && !result && !pastedGame));
  holdBackRef.current = focused && siteView !== "tactica" && !(activePuzzle && !rushMode) && !(rushMode && rushResult) && !(spectateMode && result);
  puzzleBackRef.current = siteView === "play" && activePuzzle && !rushMode && !missedAttempt ? (coached ? "lessons" : "puzzlesHome") : null;
  openingBackRef.current = siteView === "play" && (!!activeOpening || !!quizOpening);
  /* The bottom bar is off for the whole of a game or puzzle, from before the
     first move, so the board and its controls fit a phone without scrolling.
     It comes back for a finished game and for a reviewed one. Unlike
     `focused`, this doesn't block the back gesture. */
  const barHidden = focused || (siteView === "play" && !result && !pastedGame);
  const section = sectionForView({ siteView, rushMode, activePuzzle, pastedGame, training: coached });
  /* Chess Tactica is a game of its own: no site header at all (its menu has
     an Exit back to Play). */
  const immersive = siteView === "tactica";

  return (
    <div className={"appShell" + (barHidden ? "" : " hasBottomBar") + (immersive ? " noHeader" : "")}>
      {/* For keyboard users: the first Tab stop, shown only when focused,
          jumps past the header to the page. (A click handler, not a #hash,
          so it never touches the address.) */}
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:rounded-lg focus:bg-[var(--yellow)] focus:px-4 focus:py-3 focus:font-bold focus:text-[var(--void)] focus:no-underline"
        onClick={(e) => { e.preventDefault(); document.getElementById("content")?.focus(); }}
      >Skip to content</a>
      {!immersive && <AppHeader
        section={section}
        onSection={onSection}
        profile={profile}
        avatar={avatar}
        guest={guestHasPicture ? guest : null}
        email={account?.email}
        sweetheart={sweetheart}
        onSignIn={openSignIn}
        onSignOut={signOut}
        onProfile={openProfile}
        onShare={onShare}
        hasMoves={moveList.length > 0 && !activePuzzle && !spectateStartFenRef.current}
        onYourGames={() => enterMode("history")}
        onSettings={openSettings}
        onMusic={() => setMusicOpen(true)}
        onFeedback={() => setFeedbackOpen(true)}
        onGetApp={() => openInstall("menu")}
      />}
      <PickNameSheet open={askName} onSkip={doneAskingName} onSave={(name) => { saveProfileName(name); doneAskingName(); }} />
      <InstallSheet open={installOpen} onClose={() => setInstallOpen(false)} />
      {feedbackOpen && (
        <Suspense fallback={null}><FeedbackModal open onClose={() => setFeedbackOpen(false)} /></Suspense>
      )}
      {/* The page itself: the "main" landmark screen readers jump to. */}
      <main id="content" key={siteView} className="pageIn" tabIndex={-1} style={{ outline: "none" }}>
        {hiddenHeadingFor(siteView) && <h1 className="sr-only">{hiddenHeadingFor(siteView)}</h1>}
        <Suspense fallback={null}>{renderPage()}</Suspense>
      </main>
      {!barHidden && <BottomBar section={section} onSection={onSection} sweetheart={sweetheart} />}
      {appOverlays}
    </div>
  );
}
