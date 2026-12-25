/* ================================================================
   The rules and connection of a 1v1 game, without its screen, so the
   flat 1v1 board and Chess Tactica's 3D board play the same game.

   The two browsers talk directly over a Supabase Realtime channel for
   the match: each move goes out as { ply, san, clocks } and the other
   side replays it on its own engine, so an illegal or out-of-order move
   is simply ignored (and a resync asked for). Nothing the other side sends
   is taken on trust: a move must be theirs to play, a resync may only add
   their moves, and a result that says I lost must be one my own board and
   clock agree with (see `believable`). Each side runs the clocks
   from the times sent with every move. A refresh rejoins: the game is
   kept on this device (under `storeKey`), and the opponent sends the
   moves to catch up.

   The result is the database's to give (referee.js): it keeps the moves
   and clocks too, so a player who dropped out finds the same result as the
   one who stayed, even if nobody is left at the board to tell them. Until
   both players have joined there, the two browsers agree on it themselves.
   ================================================================ */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createEngine } from "../engine/chessEngine";
import { replayIntoEngine } from "../utils/share";
import { loadSetting, saveSetting } from "../utils/storage";
import { gameResult } from "../utils/gameResult";
import { moveBySan } from "../utils/chessMoves";
import { timeControl, eloChange, rematchOf, ratedRematchOf } from "../utils/lobby";
import { track } from "../utils/track";
import { saveGame } from "../utils/gameHistory";
import { openChannel } from "./channel";
import { askReferee, nextStep, readAnswer, turnBegan } from "./referee";

const TICK_MS = 200;
/* The opponent's clock has to pass zero by this much before you can claim
   the win, to allow for the delay in their moves reaching you. */
const FLAG_GRACE_MS = 2000;
const LEFT_CLAIM_MS = 60_000;
/* After reconnecting, how long to hear what happened before claiming
   anything against the other player. */
const CATCH_UP_MS = 4000;
const SEEN_EVERY_MS = 5000;
/* How often to check in with the database: while the game waits on its
   answer, after it couldn't be reached, and otherwise (which also tells it
   I'm still here). */
const ASK_SOON_MS = 1000, ASK_AGAIN_MS = 3000, ASK_IDLE_MS = 10_000;

/** Whether a result sent by the other player can be true (see the top). */
export function believableResult(res, { moves, myColor, offer = null, myTimeLeft = null, awayMs = 0, lostOnTime = false }) {
  if (!res || typeof res !== "object" || ![1, -1, 0, undefined, null].includes(res.winner)) return false;
  if (res.winner === myColor) return true;
  /* They claimed the win because I'd gone: true if this device really was
     away that long (the app in the background). It used to be refused, so
     both players played on and could both end up "winning". */
  if (res.reason === "Opponent left") return res.winner === -myColor && moves.length >= 2 && awayMs >= LEFT_CLAIM_MS - 5000;
  if (res.reason === "Aborted") return !res.winner && moves.length < 2;
  if (res.reason === "Agreement") return !res.winner && offer === "sent";
  if (res.reason === "Timeout") return res.winner === -myColor && (lostOnTime || (myTimeLeft != null && myTimeLeft <= 1500));
  const probe = createEngine();
  replayIntoEngine(probe, moves);
  const real = gameResult(probe);
  return !!real && real.reason === res.reason && (real.winner ?? 0) === (res.winner ?? 0);
}

/** Whether the other side's list is mine without my last move: it was lost
 *  on the way (my connection dropped as I played it). */
export const missedMyMove = (mine, theirs, myColor) => Array.isArray(theirs) && theirs.length === mine.length - 1
  && theirs.every((m, i) => m === mine[i]) && (theirs.length % 2 === 0 ? 1 : -1) === myColor;

/** Whether my clock really ran out on the other board while I was offline:
 *  I played a move as my connection dropped, so they never saw it and my
 *  clock kept running there. `lastMove` is { turnFrom, at, left }: when that
 *  turn began, when I moved, and my clock before it. `drops` are the times
 *  this device was offline, [{ from, to }]. A player who stayed online can't
 *  be told this. (A phone can take a while to notice a dead connection.) */
const NOTICE_MS = 60_000;
export function flaggedWhileOffline(lastMove, drops) {
  if (!lastMove || lastMove.left == null) return false;
  const ranOutAt = lastMove.turnFrom + lastMove.left;
  return drops.some((d) => d.from <= lastMove.at + NOTICE_MS && d.to >= lastMove.at && d.to >= ranOutAt - 1500);
}

export const resultFor = (winner, reason) => ({ text: winner === 1 ? "1–0" : winner === -1 ? "0–1" : "½–½", reason, winner });

/** Whether a finished game counts for nothing: called off at the start, or
 *  voided because the two boards didn't agree. */
export const calledOff = (res) => res?.reason === "Aborted" || res?.reason === "No result";

/** `label`: how the game is named in the history ("1v1", "Tactica 1v1").
 *  `clockFromShown`: my clock only starts once the screen says the
 *  opponent's move has been shown (call `shown()`), for a board that plays
 *  moves out as scenes; `flagGraceMs` then has to cover that time too. */
/*  `onRated(change)`: a ranked game ended, with this player's rating change.
 *  `onRematch(next)`: both players asked for another game. */
export function usePvpMatch({ supabase, me, match, signedIn, storeKey = "pvpMatch", label = "1v1", clockFromShown = false, flagGraceMs = FLAG_GRACE_MS, onRated, onRematch }) {
  const myColor = match.white.id === me.id ? 1 : -1;
  const opponent = myColor === 1 ? match.black : match.white;
  const tc = timeControl(match.tc);
  const [resume] = useState(() => { const s = loadSetting(storeKey, null); return s?.id === match.id ? s : null; });

  const engRef = useRef(null);
  if (!engRef.current) { engRef.current = createEngine(); replayIntoEngine(engRef.current, resume?.moves ?? []); }
  const eng = engRef.current;

  const [moves, setMoves] = useState(resume?.moves ?? []);
  const [clocks, setClocks] = useState(resume?.clocks ?? { w: tc.baseMs, b: tc.baseMs });
  /* Saved too, so a refresh can't reset the clock of the side to move.
     Null while my clock waits for the opponent's move to be shown. */
  const [turnStart, setTurnStart] = useState(() => resume?.turnStart ?? null);
  const [result, setResult] = useState(resume?.result ?? null);
  const [drawOffer, setDrawOffer] = useState(null); // "sent" | "received" | "declined"
  /* Who has asked for a rematch since the game ended. */
  const [rematch, setRematch] = useState({ mine: false, theirs: false });
  /* This player's rating change from this game, once it's known. */
  const [ratingChange, setRatingChange] = useState(resume?.ratingChange ?? null);
  const callbacks = useRef({});
  callbacks.current = { onRated, onRematch };
  const [oppOnline, setOppOnline] = useState(false);
  const [oppGoneSince, setOppGoneSince] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const channelRef = useRef(null);
  const live = useRef({});
  /* The move I last sent again after it was lost, so it restarts the other
     side's clock only once. */
  const resentRef = useRef(null);
  live.current = { moves, clocks, result };
  /* The database's side of the game (referee.js). `on`: both players have
     joined it, so it alone ends the game. `intent`: what I pressed that it
     hasn't answered yet. `due`: when to check in next. */
  const refRef = useRef({ on: !!resume?.refereed, off: !signedIn || typeof supabase?.rpc !== "function", state: null, spent: {}, intent: null, due: 0, busy: false, again: false, disputed: false });
  const [asking, setAsking] = useState(null);
  const settleRef = useRef(() => {});
  /* How long this device has been away (app in the background), the
     longest stretch, so a fair "you left" claim against me is accepted. */
  const awayRef = useRef({ since: null, longest: 0 });
  useEffect(() => {
    const onVis = () => {
      const a = awayRef.current;
      if (document.hidden) a.since = Date.now();
      else if (a.since != null) { a.longest = Math.max(a.longest, Date.now() - a.since); a.back = { since: a.since, at: Date.now() }; a.since = null; }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  /* My own connection: since when it's been up or down, and every time it
     was down. A page that was closed counts as down since it was last seen. */
  const [online, setOnline] = useState(null); // null until the first connection
  const lineRef = useRef({ upAt: null, downSince: resume?.seenAt ?? null, drops: resume?.drops ?? [] });
  const lastMoveRef = useRef(resume?.lastMove ?? null);
  const lineDown = useCallback(() => {
    const line = lineRef.current, away = awayRef.current;
    line.upAt = null;
    /* A phone only learns that its connection died once it's awake again:
       it has been down since the app left the screen. */
    if (line.downSince == null) line.downSince = away.since ?? (away.back && Date.now() - away.back.at < 10_000 ? away.back.since : Date.now());
    setOnline((was) => (was == null ? null : false));
  }, []);
  const lineUp = useCallback(() => {
    const line = lineRef.current;
    if (line.downSince != null) line.drops = [...line.drops, { from: line.downSince, to: Date.now() }].slice(-20);
    line.downSince = null;
    line.upAt = Date.now();
    setOnline(true);
  }, []);
  const dropsNow = () => { const { drops, downSince } = lineRef.current; return downSince == null ? drops : [...drops, { from: downSince, to: Date.now() }]; };
  /* Only the sender's own clock is taken from their message, and it can't
     gain more than the increment per move of theirs; mine is kept from this
     device (a tampered message could set my clock to zero). */
  const theirClocks = useCallback((incoming, theirMoves = 1) => {
    const prev = live.current.clocks;
    if (tc.baseMs == null || !incoming) return null;
    const k = myColor === 1 ? "b" : "w";
    const t = Number(incoming[k]);
    return { ...prev, [k]: Number.isFinite(t) ? Math.min(t, prev[k] + tc.incMs * theirMoves) : prev[k] };
  }, [tc.baseMs, tc.incMs, myColor]);

  const send = useCallback((event, payload = {}) => {
    channelRef.current?.send({ type: "broadcast", event, payload });
  }, []);

  /* Keep the game on this device, so a refresh can rejoin it. */
  useEffect(() => {
    const save = () => saveSetting(storeKey, {
      id: match.id, moves, clocks, result, turnStart, ratingChange,
      seenAt: lineRef.current.downSince ?? Date.now(), drops: lineRef.current.drops, lastMove: lastMoveRef.current, refereed: refRef.current.on,
    });
    save();
    if (result) return undefined;
    const t = setInterval(save, SEEN_EVERY_MS);
    return () => clearInterval(t);
  }, [storeKey, match.id, moves, clocks, result, turnStart, ratingChange]);

  const finish = useCallback((res, { announce = true } = {}) => {
    if (live.current.result) return;
    live.current.result = res;
    setResult(res);
    if (announce) send("result", res);
    /* A ranked game moves the rating, once, when it ends. */
    if (match.ranked && !calledOff(res)) {
      const mine = myColor === 1 ? match.white : match.black;
      const change = eloChange(mine.elo, opponent.elo, res.winner === myColor ? 1 : res.winner ? 0 : 0.5);
      setRatingChange(change);
      callbacks.current.onRated?.(change);
    }
    track("pvp_end", { label, ranked: !!match.ranked, reason: res.reason, plies: live.current.moves.length });
    if (signedIn && !calledOff(res)) {
      saveGame({
        difficultyLabel: `${label} vs ${opponent.name}`, playerColor: myColor, moveList: live.current.moves,
        result: res, finalEval: null, gameUid: `${match.id}-${me.id.slice(0, 8)}`,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [send, signedIn, label, opponent.name, myColor, match.id, me.id]);

  /* Plays a move given in SAN onto the engine and the move list. */
  const apply = useCallback((san, newClocks, mine = false) => {
    const mv = moveBySan(eng, san);
    if (mv === undefined) return false;
    eng.make(mv);
    const list = [...live.current.moves, san];
    live.current.moves = list;
    setMoves(list);
    if (newClocks) setClocks(newClocks);
    setTurnStart(clockFromShown && !mine ? null : Date.now());
    const over = gameResult(eng);
    if (over && refRef.current.on) settleRef.current();
    else if (over) finish(over, { announce: false });
    return true;
  }, [eng, finish, clockFromShown]);

  const adopt = useCallback((list, newClocks, res) => {
    eng.reset();
    replayIntoEngine(eng, list);
    live.current.moves = list;
    setMoves(list);
    if (newClocks) setClocks(newClocks);
    setTurnStart(clockFromShown && (list.length % 2 === 0 ? 1 : -1) === myColor ? null : Date.now());
    if (res) finish(res, { announce: false });
  }, [eng, clockFromShown, myColor, finish]);

  /* The match channel: moves, resync, results and draw offers, plus
     presence to notice the opponent leaving. */
  useEffect(() => {
    const table = openChannel(supabase, `match-${match.id}`, { broadcast: { self: false }, presence: { key: me.id } }, {
      signedIn,
      onStatus: (status, channel) => {
        if (status !== "SUBSCRIBED") { lineDown(); return; }
        lineUp();
        channel.track({ id: me.id });
        send("sync-request");
        settleRef.current();
      },
      build: (channel) => {
    channelRef.current = channel;
    channel
      .on("broadcast", { event: "move" }, ({ payload }) => {
        const { moves: list } = live.current;
        /* Only a move for their own side: never one of mine. */
        const theirTurn = (list.length % 2 === 0 ? 1 : -1) !== myColor;
        /* The game is over here: say so again instead of playing on. */
        if (live.current.result) { send("result", live.current.result); return; }
        if (payload.ply === list.length && theirTurn && typeof payload.san === "string") {
          /* They played on instead of answering my draw offer. */
          if (offerRef.current === "sent") setDrawOffer("declined");
          apply(payload.san, theirClocks(payload.clocks));
        } else if (payload.ply > list.length) send("sync-request");
      })
      .on("broadcast", { event: "sync-request" }, () => {
        const { moves: list, clocks: c, result: r } = live.current;
        send("sync", { moves: list, clocks: c, result: r });
      })
      .on("broadcast", { event: "sync" }, ({ payload }) => {
        const mine = live.current.moves;
        const theirs = payload.moves ?? [];
        /* A resync may only add their moves: my own are kept on this device,
           so a list with a new move of mine in it was made up. */
        const extends_ = Array.isArray(theirs) && theirs.length > mine.length && mine.every((m, i) => theirs[i] === m)
          && theirs.slice(mine.length).every((_, k) => ((mine.length + k) % 2 === 0 ? 1 : -1) !== myColor);
        const refereed = refRef.current.on;
        if (refereed) settleRef.current();
        if (extends_) adopt(theirs, theirClocks(payload.clocks, Math.ceil((theirs.length - mine.length) / 2)), !refereed && believableRef.current(payload.result, theirs) ? payload.result : null);
        else if (!refereed && payload.result && believableRef.current(payload.result)) finish(payload.result, { announce: false });
        else if (missedMyMove(mine, theirs, myColor)) {
          /* My last move never reached them: send it again. Without this both
             sides waited for each other until both won on time. Their clock
             only starts now that they can see the move. */
          if (!refereed && !live.current.result && resentRef.current !== mine.length) { resentRef.current = mine.length; setTurnStart(Date.now()); }
          send("sync", { moves: mine, clocks: live.current.clocks, result: live.current.result });
        } else if (live.current.result && !payload.result) send("result", live.current.result);
      })
      .on("broadcast", { event: "result" }, ({ payload }) => {
        if (refRef.current.on) settleRef.current();
        else if (believableRef.current(payload)) finish(payload, { announce: false });
      })
      .on("broadcast", { event: "draw-offer" }, () => setDrawOffer("received"))
      .on("broadcast", { event: "draw-decline" }, () => setDrawOffer("declined"))
      /* A draw they accept only counts if I offered one. */
      .on("broadcast", { event: "draw-accept" }, () => {
        const r = refRef.current;
        if (r.on) { if (offerRef.current === "sent" && !r.intent) r.intent = "draw"; settleRef.current(); }
        else if (offerRef.current === "sent") finish(resultFor(0, "Agreement"), { announce: false });
      })
      .on("broadcast", { event: "rematch" }, () => setRematch((r) => ({ ...r, theirs: true })))
      .on("presence", { event: "sync" }, () => {
        const here = Object.keys(channel.presenceState()).includes(opponent.id);
        setOppOnline(here);
        if (here && !refRef.current.on) settleRef.current();
        setOppGoneSince((since) => (here ? null : since ?? Date.now()));
      });
      },
    });
    /* The browser says at once when the network goes; the connection itself
       can take longer to notice, or survive a short gap. */
    const back = () => { if (channelRef.current?.state === "joined") { lineUp(); send("sync-request"); } settleRef.current(); };
    window.addEventListener("offline", lineDown);
    window.addEventListener("online", back);
    return () => {
      window.removeEventListener("offline", lineDown);
      window.removeEventListener("online", back);
      table.close();
      channelRef.current = null;
    };
  }, [supabase, match.id, me.id, opponent.id, apply, adopt, finish, send, signedIn, myColor, theirClocks, lineDown, lineUp]);

  /* Goes over the game with the database: joins it, records my moves, sends
     what I pressed, and takes its answer (moves I missed, the clocks, the
     result). One call at a time; asked again meanwhile, it goes round once
     more. */
  const settle = async () => {
    const r = refRef.current;
    if (r.off || r.closed || live.current.result) return;
    if (r.busy) { r.again = true; return; }
    r.busy = true;
    let wait = ASK_IDLE_MS;
    do {
      r.again = false;
      const { moves: list } = live.current;
      const step = !r.state
        ? { fn: "pvp_join", args: { white_id: match.white.id, black_id: match.black.id, clock: tc.id, is_ranked: !!match.ranked } }
        : r.dispute ? { fn: "pvp_act", args: { act: "dispute" } }
        : nextStep({ state: r.state, moves: list, myColor, over: gameResult(eng), intent: r.intent, spent: r.spent });
      const answer = await askReferee(supabase, step.fn, { match: match.id, ...step.args });
      if (r.closed || live.current.result) break;
      if (answer.down) { wait = ASK_AGAIN_MS; r.again = false; break; }
      /* No such game there: the two browsers settle this one. */
      if (!answer.state) { r.off = true; r.on = false; r.intent = null; setAsking(null); break; }
      const { state } = answer;
      const before = r.state;
      r.state = state;
      r.on = r.on || state.both;
      if (r.dispute) { r.dispute = false; r.disputed = true; }
      if (step.intent && step.intent === r.intent) {
        r.intent = null;
        setAsking(null);
        /* They've been heard from after all. */
        if (step.intent === "left" && !state.reason) setOppGoneSince(Date.now());
        if (step.intent === "draw" && !state.reason) setDrawOffer("sent");
      }
      /* They haven't joined there yet: look again shortly. */
      if (!r.on && !state.reason) { wait = ASK_AGAIN_MS; r.again = false; break; }
      const told = readAnswer(state, { moves: live.current.moves, myColor });
      if (told.dispute && !r.disputed) { r.dispute = true; r.again = true; continue; }
      if (told.adopt) adopt(told.adopt, null, null);
      if (told.result) { finish(resultFor(told.result.winner, told.result.reason)); break; }
      if (state.moves.length === live.current.moves.length) {
        if (tc.baseMs != null) setClocks((c) => (c.w === state.w && c.b === state.b ? c : { w: state.w, b: state.b }));
        setTurnStart((t) => turnBegan(t, state.age, flagGraceMs));
        if (state.offer === -myColor && !r.intent) setDrawOffer("received");
      }
      /* Straight on while each call gets somewhere; if it's their move
         that's missing there, they'll be sending it. */
      const next = nextStep({ state, moves: live.current.moves, myColor, over: gameResult(eng), intent: r.intent, spent: r.spent });
      const stuck = next.fn === "pvp_move" && before?.moves.length === state.moves.length && step.fn === "pvp_move";
      if (next.args.act !== "look" && !stuck) r.again = true;
      else if (stuck || state.moves.length !== live.current.moves.length || gameResult(eng)) wait = ASK_SOON_MS;
    } while (r.again);
    r.due = Date.now() + wait;
    r.busy = false;
  };
  settleRef.current = settle;
  useEffect(() => {
    const r = refRef.current;
    r.closed = false;
    settleRef.current();
    const t = setInterval(() => { if (Date.now() >= r.due) settleRef.current(); }, 250);
    const onVis = () => { if (!document.hidden) settleRef.current(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { r.closed = true; clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, []);

  /* Ends the game the way I asked: the database's answer when it's keeping
     this one, otherwise `res` here and now (and the database is told, for
     an opponent who only gets there later). */
  const end = (act, res) => {
    const r = refRef.current;
    if (r.on) { r.intent = act; setAsking(act); settle(); return; }
    finish(res, { announce: act !== "draw" });
    if (!r.off && act !== "draw") askReferee(supabase, "pvp_act", { match: match.id, act, ply: live.current.moves.length });
  };

  /* The clocks run from the first move, like any chess clock: White's
     starts once both players are at the board (so nobody loses time waiting
     for the other to arrive), and each move starts the other side's. */
  useEffect(() => {
    if (oppOnline && moves.length === 0) setTurnStart((t) => t ?? Date.now());
  }, [oppOnline, moves.length]);

  /* Clocks tick on screen, and run out. */
  useEffect(() => {
    if (result) return;
    const t = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(t);
  }, [result]);

  const sideToMove = moves.length % 2 === 0 ? 1 : -1;
  /* The game has ended on the board, but the result isn't in yet. */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const boardOver = useMemo(() => !!gameResult(eng), [eng, moves]);
  const keyOf = (color) => (color === 1 ? "w" : "b");
  const timeLeft = (color) => {
    if (tc.baseMs == null) return null;
    const base = clocks[keyOf(color)];
    return color === sideToMove && !result && !boardOver && turnStart != null ? base - (now - turnStart) : base;
  };
  const caughtUp = () => lineRef.current.upAt != null && Date.now() - lineRef.current.upAt >= CATCH_UP_MS;
  useEffect(() => {
    if (result || tc.baseMs == null) return;
    const left = timeLeft(sideToMove);
    const r = refRef.current;
    if (r.on) {
      /* The database has the last word on time: say that mine is out, and
         ask about theirs. */
      if (boardOver || left > (sideToMove === myColor ? 0 : -flagGraceMs) || Date.now() < (r.flagAt ?? 0)) return;
      r.flagAt = Date.now() + ASK_SOON_MS;
      if (sideToMove === myColor && !r.intent) r.intent = "flag";
      settle();
      return;
    }
    if (sideToMove === myColor && left <= 0) finish(resultFor(-myColor, "Timeout"));
    /* Not while I'm the one who's offline: they may have moved, or won. */
    else if (sideToMove !== myColor && left <= -flagGraceMs && caughtUp()) finish(resultFor(myColor, "Timeout"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);

  /* Both asked: on to the next game. */
  useEffect(() => {
    if (!(rematch.mine && rematch.theirs && result)) return;
    /* The next game is rated from where this one left them, not from the
       ratings before it. */
    callbacks.current.onRematch?.(match.ranked && ratingChange != null ? ratedRematchOf(match, me.id, ratingChange) : rematchOf(match));
  }, [rematch, result, match, ratingChange, me.id]);

  const myTurn = sideToMove === myColor && !result && !boardOver;

  /* Whether a result the other side sent can be true. One that's good for
     me (they resigned, flagged, or left) is always fine; a draw or a loss
     for me must match my own board (checkmate, stalemate and the draw
     rules), my own clock (a timeout), or the game's start (an abort). */
  const offerRef = useRef(drawOffer);
  offerRef.current = drawOffer;
  const believableRef = useRef(null);
  believableRef.current = (res, list = live.current.moves) =>
    believableResult(res, { moves: list, myColor, offer: offerRef.current, myTimeLeft: timeLeft(myColor), lostOnTime: sideToMove !== myColor && flaggedWhileOffline(lastMoveRef.current, dropsNow()),
      awayMs: Math.max(awayRef.current.longest, ...dropsNow().map((d) => d.to - d.from)) });

  /** Plays my move (in SAN) and sends it. False if it isn't legal now. */
  const submit = (san) => {
    if (!myTurn) return false;
    const ply = moves.length;
    const k = keyOf(myColor);
    const spent = turnStart != null ? Date.now() - turnStart : 0;
    const newClocks = tc.baseMs == null ? clocks : { ...clocks, [k]: clocks[k] - spent + tc.incMs };
    const played = { turnFrom: turnStart ?? Date.now(), at: Date.now(), left: tc.baseMs == null ? null : clocks[k] };
    refRef.current.spent[ply] = spent;
    if (!apply(san, newClocks, true)) return false;
    lastMoveRef.current = played;
    send("move", { ply, san, clocks: newClocks });
    settle();
    /* Playing a move answers their draw offer: no. They were left waiting. */
    if (drawOffer === "received") send("draw-decline");
    if (drawOffer === "received" || drawOffer === "declined") setDrawOffer(null);
    return true;
  };

  const canAbort = moves.length < 2;
  const oppGoneLong = online !== false && !oppOnline && !!oppGoneSince && now - oppGoneSince > LEFT_CLAIM_MS;

  let status;
  if (result) {
    const won = result.winner === myColor, lost = result.winner === -myColor;
    const verdict = result.reason === "Aborted" ? "Game aborted." : result.reason === "No result" ? "No result: the two boards didn't agree." : won ? "You win!" : lost ? `${opponent.name} wins.` : "Draw.";
    status = `${verdict} ${calledOff(result) ? "" : `(${result.reason.toLowerCase()})`}`.trim();
  } else if (online === false) {
    status = "Your connection dropped. Reconnecting…";
  } else if (boardOver || (asking && asking !== "draw" && asking !== "decline")) {
    status = "Getting the result…";
  } else if (!oppOnline) {
    status = !oppGoneLong ? `Waiting for ${opponent.name} to connect…`
      : moves.length >= 2 ? `${opponent.name} has been gone a while. You can claim the win.`
      : `${opponent.name} hasn't shown up. You can abort the game.`;
  } else if (drawOffer === "received") {
    status = `${opponent.name} offers a draw.`;
  } else if (drawOffer === "sent") {
    status = "Draw offered. Waiting for an answer.";
  } else if (drawOffer === "declined") {
    status = "Draw declined. Play on.";
  } else {
    status = myTurn ? "Your move." : `${opponent.name} is thinking…`;
  }

  return {
    eng, moves, result, tc, myColor, opponent, sideToMove, myTurn, timeLeft,
    oppOnline, oppGoneLong, drawOffer, canAbort, status, ratingChange,
    /** "none" | "sent" | "received": who has asked for another game. */
    rematch: rematch.mine ? "sent" : rematch.theirs ? "received" : "none",
    offerRematch: () => { send("rematch"); setRematch((r) => ({ ...r, mine: true })); },
    submit,
    /** The opponent's last move is on screen: my clock starts now. */
    shown: () => { if (live.current.moves.length) setTurnStart((t) => t ?? Date.now()); },
    abort: () => end("abort", resultFor(0, "Aborted")),
    resign: () => end("resign", resultFor(-myColor, "Resignation")),
    claimWin: () => end("left", resultFor(myColor, "Opponent left")),
    offerDraw: () => { send("draw-offer"); setDrawOffer("sent"); if (refRef.current.on) end("draw"); },
    acceptDraw: () => { send("draw-accept"); end("draw", resultFor(0, "Agreement")); },
    declineDraw: () => { send("draw-decline"); setDrawOffer(null); if (refRef.current.on) end("decline"); },
    /** Forgets the finished game on this device. */
    forget: () => saveSetting(storeKey, null),
  };
}
