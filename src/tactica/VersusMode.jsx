import { useEffect, useMemo, useRef, useState } from "react";
import { createEngine, mFlags, mFrom, mPromo, mTo, M120TO64, EMPTY } from "../engine/chessEngine";
import { replayIntoEngine } from "../utils/share";
import { moveBySan } from "../utils/chessMoves";
import { clockText, UNRATED_ELO } from "../utils/lobby";
import PlayerSprite from "../components/PlayerSprite";
import { useLobby, useLobbyMe } from "../pvp/useLobby";
import { usePvpMatch } from "../pvp/usePvpMatch";
import { TacticaScene, SET_BOARD } from "./scene";
import { dressTrashBin } from "./sets/trashBin";
import { BrassButton, MapButton, MenuButton, PromotionPicker, useViewSource, LearnHints, useLostRebuild, useBackLayer, useHeldTap, SettingsPlank, InGameSettings } from "./ui";
import { track } from "../utils/track";
import { play as playSound, sting } from "./sound";
import { applyStory } from "./bonds";
import { friendlySquares } from "./BotMode";
import GameReview from "./GameReview";
import DuelLobby from "./DuelLobby";
import Faceoff from "./Faceoff";
import { cburnettPieceSvgUrl } from "../utils/cburnettPieceSvg";
import "./duel.css";

/* global __TEST_LINK__ */
/* 1v1 in the bin: a game against another person on the 3D board.

   Tactica has its own lobby room (DuelLobby.jsx), so Tactica players only
   meet each other. Faceoff.jsx announces each game.
   The game itself (moves over Realtime, clocks, draws, results, rejoining
   after a refresh) is the same as the site's 1v1 (usePvpMatch). The board
   on screen plays every move out as the usual attack scenes, yours and
   theirs, one after another, so it can lag the game a moment while a
   scene finishes; you can move again once it has caught up. A game is
   casual or ranked (whoever asks for it chooses); a pawn reaching the last
   rank asks which piece it becomes. Your clock starts only once their
   move has played out on your board. */
const KNIGHT = 2, QUEEN = 5;
const sqOf = (sq120) => M120TO64[sq120];
/** The square of the king of the side to move (0-63), or null. */
const kingSquare = (e) => { const k = 6 * e.getSide(); for (let sq = 0; sq < 64; sq++) if (e.pieceAt(sq) === k) return sq; return null; };

/* Your clock starts once their move has played out on your board, so the
   other side waits this long past zero before it can claim a win on time. */
const FLAG_GRACE_MS = 10_000;
const LOBBY = { room: "tactica-lobby-v1", activeKey: "tacticaPvpActive", tcKey: "tacticaPvpTc", matchPrefix: "tc-", gameKey: "tacticaPvpMatch" };

/* On a test link, or in local development without a log-in, the room is a
   made-up one, so the 1v1 can be tried alone. Fixed to false on the live
   site, where the room's code isn't even included. */
const practiceRoomOn = import.meta.env.DEV || (typeof __TEST_LINK__ === "boolean" && __TEST_LINK__);

export default function VersusMode(props) {
  const practising = practiceRoomOn && !props.session?.user?.id;
  const [practice, setPractice] = useState(null);
  useEffect(() => {
    if (practiceRoomOn && practising) import("./practiceRoom").then((m) => setPractice({ me: m.PRACTICE_ME, client: m.practiceRoom() }));
  }, [practising]);
  if (practising && !practice) return null;
  return <Versus {...props} practice={practising ? practice : null} />;
}

function Versus({ session, profile, displayName, avatar, onSignIn, rating = null, onRated, sweetheart, pieceImgSrc, onExit, practice }) {
  const account = useLobbyMe({ session, profile, displayName, avatar });
  const me = practice?.me ?? account.me;
  const elo = practice ? 1000 : rating;
  const lobby = useLobby({ me, rating: elo, client: practice?.client ?? null, ...LOBBY });
  const { match } = lobby;
  /* The game on screen. A new one (or a rematch) is announced first, and the
     board is built behind the announcement; one picked up after a refresh
     goes straight to the board. */
  const [playing, setPlaying] = useState(match);
  const [intro, setIntro] = useState(null);
  useEffect(() => {
    if (!match) { setPlaying(null); setIntro(null); }
    else if (match.id !== playing?.id) setIntro(match);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match]);
  if (practice && match) practice.client.match = match;

  return (
    <div className="tc-duel-root">
      {match && playing && lobby.supabase ? (
        <VersusGame
          key={playing.id}
          supabase={lobby.supabase} me={me} match={playing} signedIn={account.signedIn}
          sweetheart={sweetheart} pieceImgSrc={pieceImgSrc} onLeave={lobby.leaveMatch}
          onRated={practice ? undefined : onRated} onRematch={lobby.rematch} onBlock={lobby.block}
        />
      ) : (
        <DuelLobby me={me} elo={elo} lobby={lobby} found={match} sweetheart={sweetheart} onSignIn={onSignIn} onExit={onExit} />
      )}
      {intro && <Faceoff key={`faceoff-${intro.id}`} match={intro} meId={me.id} onCovered={() => setPlaying(intro)} onDone={() => setIntro(null)} />}
    </div>
  );
}

/* ---------------- The game ---------------- */

const WORTH = [0, 1, 3, 3, 5, 9, 0];
/** What each side has taken (piece types, biggest first) and how far White is
 *  ahead in pawns' worth, after `moves`. */
function takenIn(moves) {
  const eng = createEngine(), taken = { 1: [], [-1]: [] };
  for (const san of moves) {
    const m = moveBySan(eng, san);
    if (m === undefined) break;
    const what = mFlags(m) & 1 ? 1 : Math.abs(eng.pieceAt(sqOf(mTo(m))));
    if (what) taken[eng.getSide()].push(what);
    eng.make(m);
  }
  let lead = 0;
  for (let sq = 0; sq < 64; sq++) { const p = eng.pieceAt(sq); lead += Math.sign(p) * WORTH[Math.abs(p)]; }
  for (const side of [1, -1]) taken[side].sort((a, b) => b - a);
  return { taken, lead };
}

/** One player: who they are, what they've taken, and their clock. Lit while
 *  it's their move. */
function Duelist({ player, name, color, turn, taken, lead, time, place }) {
  const low = time != null && time < 20_000;
  return (
    <div className="tc-duelist" data-side={color === 1 ? "white" : "black"} data-place={place} data-turn={turn || undefined}>
      <span className="tc-duelist-face"><PlayerSprite avatar={player.avatar} discordUrl={player.discordUrl} size={36} /></span>
      <span className="tc-duelist-who">
        <span className="tc-duelist-name"><b>{name}</b>{player.elo ?? UNRATED_ELO}</span>
        <span className="tc-duelist-taken">
          {taken.map((type, i) => <img key={i} src={cburnettPieceSvgUrl(type, color === -1)} alt="" data-new={i > 0 && taken[i - 1] !== type ? "" : undefined} />)}
          {lead > 0 && <i>+{lead}</i>}
        </span>
      </span>
      {time != null && <span className="tc-duelist-clock" data-low={low || undefined}>{clockText(time)}</span>}
    </div>
  );
}

const DockIcon = ({ d }) => <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** The rating running from what it was to what it is. */
function RatingRoll({ from, change }) {
  const [now, setNow] = useState(from);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setNow(from + change); return undefined; }
    const start = performance.now() + 500;
    let raf = 0;
    const step = (t) => {
      const k = Math.min(1, Math.max(0, (t - start) / 900));
      setNow(Math.round(from + change * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [from, change]);
  return (
    <p className="tc-verdict-rating" aria-label={`Rating ${from + change}, ${change >= 0 ? "up" : "down"} ${Math.abs(change)}`}>
      <b>{now}</b><span data-down={change < 0 || undefined}>{change >= 0 ? "+" : "−"}{Math.abs(change)}</span>
    </p>
  );
}

function VersusGame({ supabase, me, match, signedIn, sweetheart, pieceImgSrc, onLeave, onRated, onRematch, onBlock }) {
  const game = usePvpMatch({ supabase, me, match, signedIn, storeKey: "tacticaPvpMatch", label: "Tactica 1v1", clockFromShown: true, flagGraceMs: FLAG_GRACE_MS, onRated, onRematch });
  /* The square a pawn is promoting on, while the player picks the piece. */
  const [promoting, setPromoting] = useState(null);
  /* Block or report: closed, its choices open, or done. Either way the two
     never get matched again on this device; a report also tells us why. */
  const [flag, setFlag] = useState("closed");
  const blockThem = (reason) => {
    onBlock(opponent.id);
    track(reason ? "player_report" : "player_block", { player: opponent.id, reason: reason ?? null, match: match.id });
    setFlag("done");
  };
  const { moves, result, myColor, opponent, timeLeft, sideToMove, drawOffer, oppGoneLong, canAbort } = game;
  const self = myColor === 1 ? match.white : match.black;

  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  /* If the phone drops the 3D, rebuild on a fresh canvas (useLostRebuild). */
  const { epoch, onLost } = useLostRebuild(sceneRef);
  /* The board as shown: it plays the game's moves out one at a time, so it
     can be a move or two behind the game while a scene finishes. */
  const shownRef = useRef(null);
  if (!shownRef.current) { shownRef.current = createEngine(); replayIntoEngine(shownRef.current, moves); }
  const shown = shownRef.current;
  const [shownPly, setShownPly] = useState(moves.length);
  const animatingRef = useRef(false);
  const aliveRef = useRef(true);

  const [dragging, setDragging] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [chosen, setChosen] = useState(null);
  const [view, setView] = useState("board");
  const [menuOpen, setMenuOpen] = useState(false);
  /* The game menu's own Settings view (sound, volume, music, vibration). */
  const [menuSettings, setMenuSettings] = useState(false);
  useEffect(() => { if (!menuOpen) setMenuSettings(false); }, [menuOpen]);
  const viewSource = useViewSource();
  /* Analyse the game, once it's over. */
  const [reviewing, setReviewing] = useState(false);

  const caughtUp = shownPly === moves.length;
  const busy = !caughtUp;
  const myTurn = game.myTurn && caughtUp;
  const friends = friendlySquares(shown, myColor);
  const selected = friends[Math.min(selectedIdx, friends.length - 1)];
  const legal = myTurn ? shown.legalMoves() : [];
  const movesFrom = legal.filter((m) => sqOf(mFrom(m)) === selected);
  const targets = [...new Set(movesFrom.map((m) => sqOf(mTo(m))))];
  const captures = targets.filter((sq) => shown.pieceAt(sq) !== EMPTY);
  const canMove = myTurn && view === "close" && !busy;

  const piecesNow = () => {
    const list = [];
    for (let sq = 0; sq < 64; sq++) {
      const p = shown.pieceAt(sq);
      if (p !== EMPTY) list.push({ sq, type: Math.abs(p), white: p > 0 });
    }
    return list;
  };

  /* ---- The scene ---- */
  useEffect(() => {
    aliveRef.current = true;
    const scene = new TacticaScene(canvasRef.current, {
      onLost,
      flipped: myColor === -1,
      colors: {
        light: SET_BOARD.light, dark: SET_BOARD.dark, background: sweetheart ? "#FFF2F6" : "#060507",
        highlight: "#3EE7F5", target: "#F5D93E", attack: "#F05348", select: "#3EE7F5",
      },
      onTap: (sq) => tapRef.current(sq),
      onDoubleTap: (sq) => doubleTapRef.current(sq),
      onPinch: (way, nearest) => pinchRef.current(way, nearest),
      onSwipe: (dir) => cycleRef.current(dir),
      onDragStart: (sq) => dragStartRef.current(sq),
      onDrop: (sq) => dropRef.current(sq),
      onView: (v) => viewSource.set(v),
    });
    sceneRef.current = scene;
    applyStory(scene);
    const bin = dressTrashBin(scene);
    scene.everyFrame.push((dt) => bin.update(dt));
    scene.setFlipped(myColor === -1);
    scene.setPieces(piecesNow());
    scene.showBoard();
    return () => { aliveRef.current = false; scene.dispose(); sceneRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sweetheart, epoch]);

  /* ---- Playing the game's moves out on the board ---- */
  useEffect(() => {
    if (animatingRef.current) return;
    const list = moves;
    /* A resync that rewrote the game (it shouldn't, but never trust the
       network): put the board straight to it. */
    const ok = shownPly <= list.length && (() => {
      const probe = createEngine();
      replayIntoEngine(probe, list.slice(0, shownPly));
      return probe.fen() === shown.fen();
    })();
    if (!ok) {
      shown.reset();
      replayIntoEngine(shown, list);
      sceneRef.current?.setPieces(piecesNow());
      setShownPly(list.length);
      return;
    }
    if (shownPly >= list.length) return;
    const move = moveBySan(shown, list[shownPly]);
    if (move === undefined) { shown.reset(); replayIntoEngine(shown, list); sceneRef.current?.setPieces(piecesNow()); setShownPly(list.length); return; }
    const theirs = Math.sign(shown.pieceAt(sqOf(mFrom(move)))) !== myColor;
    animatingRef.current = true;
    sceneRef.current?.setMarks({});
    /* The character you were on, or the one you move: the view stays with it
       (they are counted across the board, so losing another one moved it to
       a stranger). If it is taken, the whole board is shown. */
    const mine = theirs ? selected : sqOf(mTo(move));
    (async () => {
      const from = sqOf(mFrom(move)), to = sqOf(mTo(move));
      const captured = shown.pieceAt(to) !== EMPTY ? to : null;
      const knight = Math.abs(shown.pieceAt(from)) === KNIGHT;
      try {
        /* Their moves fly the camera along; yours stay where you are. */
        await sceneRef.current?.animateMove(from, to, { knight, captured, follow: theirs, pace: "full" });
      } finally {
        animatingRef.current = false;
      }
      if (!aliveRef.current) return;
      shown.make(move);
      sceneRef.current?.syncPieces(piecesNow());
      if (shown.inCheckNow()) {
        playSound("metal", { volume: 0.7, delay: 0.1 });
        /* The checked king's moment of fear (the board is still catching up). */
        animatingRef.current = true;
        try { await sceneRef.current?.kingScare(kingSquare(shown), to, { quick: captured != null }); } finally { animatingRef.current = false; }
        if (!aliveRef.current) return;
      }
      const still = friendlySquares(shown, myColor).indexOf(mine);
      setSelectedIdx(Math.max(0, still));
      if (still < 0) setView("board");
      setShownPly((n) => n + 1);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves, shownPly]);

  /* My clock starts once their move is on the board. */
  useEffect(() => { if (caughtUp) game.shown(); });

  /* The end of the game, once the board has caught up with it. */
  const over = !!result && caughtUp;
  /* A rematch starting (or anything that reopens the game) ends the review. */
  useEffect(() => { if (!over) setReviewing(false); }, [over]);
  const endReview = () => {
    setReviewing(false);
    sceneRef.current?.setPieces(piecesNow());
    sceneRef.current?.showBoard();
  };
  /* After a checkmate the beaten king falls first, then the verdict. */
  const [verdict, setVerdict] = useState(false);
  const overSound = useRef(false);
  useEffect(() => {
    if (!over) { setVerdict(false); return; }
    if (overSound.current) { setVerdict(true); return; }
    overSound.current = true;
    const scene = sceneRef.current;
    scene?.setMarks({});
    (async () => {
      if (result.reason === "Checkmate") await scene?.topple(kingSquare(shown));
      if (!aliveRef.current) return;
      setVerdict(true);
      sceneRef.current?.showBoard();
      if (result.reason !== "Aborted") sting(result.winner === myColor ? "win" : result.winner ? "lose" : "draw");
      if (result.winner === myColor) sceneRef.current?.celebrate(friendlySquares(shown, myColor));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over, result, myColor]);
  /* The last ten seconds of my clock tick. */
  const mineLeft = !result && sideToMove === myColor ? timeLeft(myColor) : null;
  const lastSeconds = mineLeft != null && mineLeft > 0 && mineLeft <= 10_000 ? Math.ceil(mineLeft / 1000) : null;
  useEffect(() => { if (lastSeconds != null) playSound("tick", { volume: 0.7 }); }, [lastSeconds]);

  /* ---- Camera and highlights ---- */
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || dragging || busy) return;
    if (over) return; // the ending moves the camera itself
    if (view === "board") scene.showBoard();
    else scene.showReach(selected, targets);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, selected, shownPly, busy, dragging, over]);
  useEffect(() => {
    const show = myTurn && view === "close" && !busy && !over;
    sceneRef.current?.setMarks(show ? { selected, held: true, ghost: dragging, targets, chosen, captures, confirm: true } : {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, selected, chosen, shownPly, myTurn, busy, dragging, over]);

  /* Back (the phone's, or Escape) opens the game menu, and closes it if open:
     a stray swipe never leaves a live game. Once the game is over it leaves,
     back to the lobby (it used to open a menu with nothing to leave by). */
  useBackLayer(!reviewing || menuOpen, () => { if (result && !menuOpen) leave(); else setMenuOpen((o) => !o); });

  /* ---- Input ---- */
  const play = (target, piece = null) => {
    if (!canMove) return;
    const found = movesFrom.filter((m) => sqOf(mTo(m)) === target);
    /* Several moves to one square is a promotion: ask which piece first. */
    if (found.length > 1 && piece == null) { setPromoting(target); return; }
    const move = found.find((m) => !mPromo(m) || mPromo(m) === (piece ?? QUEEN));
    if (!move) return;
    setPromoting(null);
    setChosen(null);
    game.submit(shown.sanOf(move));
  };
  const cycle = (dir) => {
    if (busy || over || !friends.length) return;
    setChosen(null);
    setSelectedIdx((i) => (i + dir + friends.length) % friends.length);
    setView("close");
  };
  const cycleRef = useRef(null);
  cycleRef.current = cycle;
  const tapRef = useRef(null);
  const holdTap = useHeldTap(busy, over, (sq) => { if (friends.includes(sq)) tapRef.current(sq); });
  tapRef.current = (sq) => {
    if (over) return;
    if (busy) { holdTap(sq); return; }
    if (canMove && targets.includes(sq)) {
      if (sq === chosen) play(sq);
      else setChosen(sq);
      return;
    }
    const idx = friends.indexOf(sq);
    if (idx >= 0) { setSelectedIdx(idx); setChosen(null); setView("close"); return; }
    setChosen(null);
  };
  const doubleTapRef = useRef(null);
  doubleTapRef.current = (sq) => {
    if (canMove && targets.includes(sq)) play(sq);
    else tapRef.current(sq);
  };
  const dragStartRef = useRef(null);
  dragStartRef.current = (sq) => {
    const idx = friends.indexOf(sq);
    if (!canMove || idx < 0) return false;
    setDragging(true);
    setSelectedIdx(idx);
    setChosen(null);
    return true;
  };
  const dropRef = useRef(null);
  dropRef.current = (sq) => {
    setDragging(false);
    if (sq != null && targets.includes(sq)) { play(sq); return true; }
    return false;
  };
  /* A pinch (or the mouse wheel): out to the whole board, in to the character
     nearest the fingers. During a move it waits for the move, like the map. */
  const pinchRef = useRef(null);
  pinchRef.current = (way, nearest) => {
    if (over) return;
    if (way === "out") { if (view !== "board") { setChosen(null); setView("board"); } return; }
    const idx = view === "board" ? friends.indexOf(nearest(friends)) : -1;
    if (idx < 0) return;
    setChosen(null);
    setSelectedIdx(idx);
    setView("close");
  };
  const toggleView = () => { setView((v) => (v === "board" ? "close" : "board")); };

  const squareName = (sq) => `${"abcdefgh"[sq % 8]}${((sq / 8) | 0) + 1}`;
  const pieceName = (sq) => ["", "Pawn", "Knight", "Bishop", "Rook", "Queen", "King"][Math.abs(shown.pieceAt(sq))] + ` on ${squareName(sq)}`;
  const isAttack = chosen != null && captures.includes(chosen);
  const inCheck = caughtUp && !result && shown.inCheckNow();
  const shownMoves = moves.slice(0, shownPly);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { taken, lead } = useMemo(() => takenIn(shownMoves), [moves, shownPly]);
  const lastMove = shownMoves.length ? `${Math.ceil(shownMoves.length / 2)}${shownMoves.length % 2 ? "." : "…"} ${shownMoves[shownMoves.length - 1]}` : null;
  const hint = busy ? ""
    : !myTurn ? game.status
    : inCheck ? "Check! Save your king"
    : view === "board" ? "Your move"
    : !targets.length ? "This one can't move"
    : chosen != null ? (isAttack ? `Tap ${squareName(chosen)} again to strike` : `Tap ${squareName(chosen)} again to move`)
    : pieceName(selected);
  const won = result?.winner === myColor, lost = result && result.winner === -myColor;

  const wide = window.innerWidth >= 700 && window.innerHeight > 520;
  const leave = () => { game.forget(); onLeave(); };

  return (
    <div className="tc-duel" data-over={over || undefined}>
      <div key={"canvas" + epoch} ref={canvasRef} className="absolute inset-0 block size-full touch-none" />
      <LearnHints close={!over && myTurn && view === "close"} />

      {!reviewing && !over && (
        <div className="tc-duel-top">
          <MenuButton open={menuOpen} onClick={() => setMenuOpen((o) => !o)} />
          <Duelist player={opponent} name={opponent.name} color={-myColor} place="far" turn={!result && sideToMove !== myColor} taken={taken[-myColor]} lead={-myColor * lead} time={timeLeft(-myColor)} />
          <div className="tc-duel-map">
            <MapButton
              fen={shown.fen()}
              pieceImgSrc={pieceImgSrc}
              size={wide ? 132 : 92}
              flipped={myColor === -1}
              view={view}
              selected={selected}
              viewSource={viewSource}
              onToggle={toggleView}
              onSpin={(a) => sceneRef.current?.spinBy(a)}
            />
            {lastMove && <span>{lastMove}</span>}
          </div>
        </div>
      )}

      {menuOpen && (
        <>
          <button type="button" aria-label="Close the menu" className="absolute inset-0 cursor-default border-0 bg-transparent" onClick={() => setMenuOpen(false)} />
          <div className="tc-panel tc-duel-menu">
            {menuSettings ? <InGameSettings compact onBack={() => setMenuSettings(false)} /> : <>
            <button type="button" className="tc-plank tc-center tc-small" onClick={() => setMenuOpen(false)}>Resume</button>
                <SettingsPlank onClick={() => setMenuSettings(true)} />
            {!result && (canAbort
              ? <button type="button" className="tc-plank tc-center tc-small" onClick={() => { setMenuOpen(false); game.abort(); }}>Abort</button>
              : <button type="button" className="tc-plank tc-center tc-small" onClick={() => { setMenuOpen(false); game.resign(); }}>Resign</button>)}
            {!result && !canAbort && !drawOffer && (
              <button type="button" className="tc-plank tc-center tc-small" onClick={() => { setMenuOpen(false); game.offerDraw(); }}>Offer a draw</button>
            )}
          </>}
          </div>
        </>
      )}

      {/* Their draw offer, or a chance to claim the win if they left. */}
      {!result && (drawOffer === "received" || oppGoneLong) && (
        <div className="tc-panel tc-duel-offer">
          <p className="m-0 text-base text-[var(--tc-cream)]" role="status">{game.status}</p>
          {drawOffer === "received" ? (
            <div className="flex gap-2.5">
              <button type="button" className="tc-plank tc-center tc-small flex-1" onClick={game.acceptDraw}>Accept draw</button>
              <button type="button" className="tc-plank tc-center tc-small flex-1" onClick={game.declineDraw}>Play on</button>
            </div>
          ) : canAbort ? (
            /* Before the game is under way, a missing opponent means an abort, not a win. */
            <button type="button" className="tc-plank tc-center tc-small" onClick={game.abort}>Abort the game</button>
          ) : (
            <button type="button" className="tc-plank tc-center tc-small" onClick={game.claimWin}>Claim the win</button>
          )}
        </div>
      )}

      {promoting != null && !over && (
        <PromotionPicker onPick={(piece) => play(promoting, piece)} onCancel={() => setPromoting(null)} />
      )}

      {!over && (
        <div className="tc-duel-bottom">
          <div className="tc-duel-hint">
            <button type="button" className="tc-round tc-cycle" onClick={() => cycle(-1)} disabled={busy} aria-label="Previous character">‹</button>
            <span data-strike={isAttack || inCheck || undefined} aria-live="polite">{hint}</span>
            <button type="button" className="tc-round tc-cycle" onClick={() => cycle(1)} disabled={busy} aria-label="Next character">›</button>
          </div>
          <Duelist player={self} name="You" color={myColor} place="near" turn={!result && sideToMove === myColor} taken={taken[myColor]} lead={myColor * lead} time={timeLeft(myColor)} />
        </div>
      )}

      {reviewing && over && (
        <GameReview sceneRef={sceneRef} moves={moves} ending={`${result.reason}. ${result.text}`} onDone={endReview} onQuit={leave} quitLabel="Back to the lobby" />
      )}

      {over && verdict && !reviewing && (
        <div className="tc-verdict" data-result={won ? "won" : lost ? "lost" : "even"}>
          <h2>{result.reason === "Aborted" ? "Aborted" : won ? "Victory" : lost ? "Defeat" : "Draw"}</h2>
          {result.reason !== "Aborted" && (
            <p className="tc-verdict-how">
              {won ? `You beat ${opponent.name}` : lost ? `${opponent.name} won` : `You and ${opponent.name}`} · {result.reason} · {Math.ceil(moves.length / 2)} moves
            </p>
          )}
          {game.ratingChange != null && <RatingRoll from={self.elo ?? UNRATED_ELO} change={game.ratingChange} />}
          {flag === "open" ? (
            <div className="tc-panel flex w-full flex-col gap-2 p-3" role="group" aria-label={`Block or report ${opponent.name}`}>
              <p className="m-0 text-sm text-[var(--tc-cream-dim)]">You won&apos;t be matched with {opponent.name} again.</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className="tc-plank tc-small tc-center" onClick={() => blockThem(null)}>Just block</button>
                <button type="button" className="tc-plank tc-small tc-center" onClick={() => blockThem("cheating")}>Cheating</button>
                <button type="button" className="tc-plank tc-small tc-center" onClick={() => blockThem("name")}>Offensive name</button>
                <button type="button" className="tc-plank tc-small tc-center" onClick={() => blockThem("stalling")}>Stalling or leaving</button>
              </div>
              <button type="button" className="tc-link self-center" onClick={() => setFlag("closed")}>Cancel</button>
            </div>
          ) : result.reason === "Aborted" ? (
            <BrassButton className="tc-duel-play" onClick={leave}>New opponent</BrassButton>
          ) : (
            <>
              {game.rematch === "received" && <p className="tc-verdict-how" role="status">{opponent.name} wants a rematch</p>}
              <BrassButton className="tc-duel-play" onClick={game.offerRematch} disabled={game.rematch === "sent" || flag === "done"}>
                {game.rematch === "sent" ? "Waiting for them…" : game.rematch === "received" ? "Accept rematch" : "Rematch"}
              </BrassButton>
            </>
          )}
          <div className="tc-dock">
            {result.reason !== "Aborted" && <button type="button" onClick={leave}><DockIcon d="M4 12h15M13 6l6 6-6 6" />New opponent</button>}
            {result.reason !== "Aborted" && moves.length > 0 && <button type="button" onClick={() => { setMenuOpen(false); setReviewing(true); }}><DockIcon d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20" />Review</button>}
            <button type="button" disabled={flag === "done"} aria-expanded={flag === "open"} onClick={() => setFlag(flag === "open" ? "closed" : "open")}><DockIcon d="M6 21V4M6 5h11l-2.5 4L17 13H6" />{flag === "done" ? "Blocked" : "Report"}</button>
          </div>
        </div>
      )}
    </div>
  );
}
