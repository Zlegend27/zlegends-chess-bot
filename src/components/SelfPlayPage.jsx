import { useEffect, useRef, useState } from "react";
import StarField from "./StarField";
import SubPage from "./SubPage";
import LessonBoard from "./LessonBoard";
import PixelAvatar, { TPAL, TPIX } from "./PixelAvatar";
import { createEngine, mFrom, mTo, mPromo, M64TO120, M120TO64 } from "../engine/chessEngine";
import { gameResult } from "../utils/gameResult";
import { getUiTheme } from "../utils/uiTheme";
import { getPieceSet } from "../utils/pieceSets";
import { useBestMove, scoreLabel } from "../utils/useBestMove";
import { loadSetting, saveSetting } from "../utils/storage";
import { useBoardSketch } from "../hooks/useBoardSketch";

/* Play with yourself: one person moves both sides, to try out their own
   ideas. First a choice of board (the normal one here, or Chess Tactica's
   3D one), then the board: undo, flip, start over, and Analysis, which
   draws Stockfish's best move for whoever is to move. Set up puts any
   position on the board (place or remove pieces, clear it, paste a FEN)
   and play goes on from there. The position and moves are kept on the
   device, so an idea survives leaving the page. */
const SAVE = "selfPlayMoves";
const QUEEN = 5, KING = 6;
const STANDARD = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const LETTERS = ".pnbrqk";

/** The 64 squares (0 = a1) of a FEN as the engine's piece numbers, and its side to move. */
function boardOf(fen) {
  const e = createEngine();
  e.loadFen(fen);
  return { board: Array.from({ length: 64 }, (_, i) => e.pieceAt(i)), side: e.getSide() };
}
/** A FEN for a set-up board. Castling is allowed where king and rook are
 *  still on their starting squares; there's no en passant. */
function fenOf(board, side) {
  const rows = [];
  for (let r = 7; r >= 0; r--) {
    let row = "", empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = board[r * 8 + f];
      if (!p) { empty++; continue; }
      if (empty) { row += empty; empty = 0; }
      const ch = LETTERS[Math.abs(p)];
      row += p > 0 ? ch.toUpperCase() : ch;
    }
    rows.push(row + (empty || ""));
  }
  const at = (i, p) => board[i] === p;
  const castle = (at(4, KING) && at(7, 4) ? "K" : "") + (at(4, KING) && at(0, 4) ? "Q" : "")
    + (at(60, -KING) && at(63, -4) ? "k" : "") + (at(60, -KING) && at(56, -4) ? "q" : "");
  return `${rows.join("/")} ${side === 1 ? "w" : "b"} ${castle || "-"} - 0 1`;
}
/** A FEN with the other side to move (and no en passant, which belonged to
 *  the side that would have moved). */
const otherSide = (fen) => { const p = fen.split(" "); p[1] = p[1] === "w" ? "b" : "w"; p[3] = "-"; return p.join(" "); };

/** A pasted position, read as leniently as the board allows: any pieces in
 *  any number, since set-ups can be anything. Only the board part has to be
 *  well formed. Returns { fen } or { error }. */
function readPasted(text) {
  const raw = String(text || "").trim().replace(/\s+/g, " ");
  if (!raw) return { error: "Paste a position first." };
  const [placement, side = "w"] = raw.split(" ");
  const rows = placement.split("/");
  if (rows.length !== 8 || rows.some((r) => !/^[pnbrqkPNBRQK1-8]+$/.test(r) || [...r].reduce((n, c) => n + (/\d/.test(c) ? Number(c) : 1), 0) !== 8)) {
    return { error: "That doesn't look like a FEN position. It should start like rnbqkbnr/pppppppp/8/…" };
  }
  try {
    const { board, side: s } = boardOf(`${placement} ${side === "b" ? "b" : "w"} - - 0 1`);
    return { board, side: s };
  } catch { return { error: "That position couldn't be read." }; }
}

/** The saved game: where it started (null = the normal start) and the moves. */
function loadSaved() {
  const saved = loadSetting(SAVE, []);
  if (Array.isArray(saved)) return { start: null, moves: saved };
  return { start: typeof saved?.start === "string" ? saved.start : null, moves: Array.isArray(saved?.moves) ? saved.moves : [] };
}

export default function SelfPlayPage({ pieceSetId, boardVars, sweetheart, onBack, onTactica }) {
  const [board, setBoard] = useState(false);
  const T = getUiTheme(sweetheart);
  const card = `rounded-2xl border ${T.cardBorder} ${T.panelBg} backdrop-blur-sm`;
  const focus = `focus-visible:outline-none focus-visible:ring-2 ${T.ring}`;

  if (board) return <SelfBoard pieceSetId={pieceSetId} boardVars={boardVars} sweetheart={sweetheart} onBack={() => setBoard(false)} />;

  return (
    <SubPage onBack={onBack} sweetheart={sweetheart}>
      <div className="flex flex-col gap-3">
        <h1 className={"m-0 text-xl font-bold " + T.ink}>Play with yourself</h1>
        <p className={"m-0 text-sm leading-relaxed " + T.dimText}>Move both sides and try out your own ideas. Turn on Analysis any time to see the engine&apos;s best move.</p>
        <button type="button" onClick={() => setBoard(true)} className={`${card} flex w-full cursor-pointer items-center gap-3 p-4 text-left transition hover:-translate-y-0.5 ${focus}`}>
          <img src={getPieceSet(pieceSetId).svgUrl(2, true)} alt="" width="40" height="40" />
          <span className={"flex-1 text-base font-bold " + T.ink}>Normal board</span>
        </button>
        <button type="button" onClick={onTactica} className={`${card} flex w-full cursor-pointer items-center gap-3 p-4 text-left transition hover:-translate-y-0.5 ${focus}`}>
          <PixelAvatar rows={TPIX} pal={TPAL} size={40} />
          <span className={"flex-1 text-base font-bold " + T.ink}>Chess Tactica board</span>
        </button>
      </div>
    </SubPage>
  );
}

function SelfBoard({ pieceSetId, boardVars, sweetheart, onBack }) {
  const T = getUiTheme(sweetheart);
  const engRef = useRef(null);
  /* Where the game started: null for the normal start, or a set-up FEN. */
  const [start, setStart] = useState(() => loadSaved().start);
  /* The saved game, replayed into a fresh engine. */
  const replay = (saved) => {
    const e = createEngine();
    try { if (saved.start) e.loadFen(saved.start); else e.reset(); } catch { e.reset(); }
    const played = [];
    for (const san of saved.moves) {
      const m = e.legalMoves().find((x) => e.sanOf(x) === san);
      if (m === undefined) break;
      e.make(m);
      played.push(san);
    }
    return { e, played };
  };
  const [moves, setMoves] = useState(() => {
    const { e, played } = replay(loadSaved());
    engRef.current = e;
    return played;
  });
  /* The engine lives in a ref; if it's ever empty while the game state
     survives (a hot reload while developing), rebuild it from that state. */
  if (!engRef.current) engRef.current = replay({ start, moves }).e;
  const eng = engRef.current;
  const [selected, setSelected] = useState(-1);
  const [targets, setTargets] = useState([]);
  const [lastMove, setLastMove] = useState(null);
  const [flipped, setFlipped] = useState(false);
  const [analysing, setAnalysing] = useState(false);
  /* A pawn waiting on its last rank: { from, to } 120-squares. */
  const [promo, setPromo] = useState(null);
  /* A piece being dragged: { from (0-63), x, y, moved }. A press that never
     moves is left to the tap handling. */
  const [drag, setDrag] = useState(null);
  const boardRef = useRef(null);
  /* Set up: { board (64 piece numbers), side, tool (a piece, or 0 to remove), error, paste (text or null) }. */
  const [setup, setSetup] = useState(null);

  const fen = eng.fen();
  const result = gameResult(eng);
  const best = useBestMove(fen, analysing && !result);
  /* Your own arrows and circles: right-click on a computer, the pen on a phone. */
  const sketch = useBoardSketch({ boardRef, flipped, resetKey: fen });
  const sketched = sketch.arrows.length > 0 || sketch.marks.length > 0;
  const arrows = [
    ...(analysing && best && !best.none ? [{ from: best.from, to: best.to, color: "#3FAE5A" }] : []),
    ...sketch.arrows.map((a) => ({ ...a, color: "#F0902A" })),
  ];

  const keep = (list, from = start) => { setMoves(list); saveSetting(SAVE, { start: from, moves: list }); };
  const clearPick = () => { setSelected(-1); setTargets([]); };

  const make = (move) => {
    const san = eng.sanOf(move);
    eng.make(move);
    setLastMove({ from: mFrom(move), to: mTo(move) });
    setPromo(null);
    clearPick();
    keep([...moves, san]);
  };

  /* Escape cancels the promotion picker, like tapping beside it. */
  useEffect(() => {
    if (!promo) return undefined;
    const onKey = (e) => { if (e.key === "Escape") { setPromo(null); clearPick(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [promo]);
  /* In a set-up position nobody has moved yet, so either side may start:
     touching the other side's piece first makes it their turn. */
  const takeFirstMove = (piece) => {
    if (!start || moves.length || !piece || Math.sign(piece) === eng.getSide()) return;
    const turned = otherSide(start);
    eng.loadFen(turned);
    setStart(turned);
    keep([], turned);
  };
  const onSquare = (i64) => {
    if (setup) { placeOn(i64); return; }
    if (selected < 0) takeFirstMove(eng.pieceAt(i64));
    if (promo || gameResult(eng)) return;
    const legal = eng.legalMoves();
    const sq120 = M64TO120[i64];
    if (selected >= 0) {
      const from120 = M64TO120[selected];
      const found = legal.filter((m) => mFrom(m) === from120 && mTo(m) === sq120);
      if (found.length > 1) { setPromo({ from: from120, to: sq120 }); return; }
      if (found.length === 1) { make(found[0]); return; }
    }
    const p = eng.pieceAt(i64);
    if (p !== 0 && Math.sign(p) === eng.getSide() && i64 !== selected) {
      setSelected(i64);
      setTargets(legal.filter((m) => mFrom(m) === sq120).map((m) => M120TO64[mTo(m)]));
    } else clearPick();
  };

  /** The 0-63 square under a screen point, or -1 off the board. */
  const squareAt = (x, y) => {
    const r = boardRef.current?.getBoundingClientRect();
    if (!r) return -1;
    const col = Math.floor(((x - r.left) / r.width) * 8), row = Math.floor(((y - r.top) / r.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return -1;
    return (flipped ? row : 7 - row) * 8 + (flipped ? 7 - col : col);
  };
  const onPointerDown = (e) => {
    if (setup || promo || e.button > 0) return;
    const sq = squareAt(e.clientX, e.clientY);
    const p = sq >= 0 ? eng.pieceAt(sq) : 0;
    /* Only with nothing picked up: pressing the enemy piece your rook is
       about to take used to hand the first move to the other side. */
    if (selected < 0) takeFirstMove(p);
    if (gameResult(eng)) return;
    if (p === 0 || Math.sign(p) !== eng.getSide()) return;
    setDrag({ from: sq, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false });
  };
  const onPointerMove = (e) => {
    if (!drag) return;
    const moved = drag.moved || Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6;
    if (moved && !drag.moved) {
      /* Picked up: show where it can go. */
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the pointer already ended */ }
      const from120 = M64TO120[drag.from];
      setSelected(drag.from);
      setTargets(eng.legalMoves().filter((m) => mFrom(m) === from120).map((m) => M120TO64[mTo(m)]));
    }
    setDrag({ ...drag, x: e.clientX, y: e.clientY, moved });
  };
  const onPointerUp = (e) => {
    if (!drag) return;
    const d = drag;
    setDrag(null);
    if (!d.moved) return;
    const to = squareAt(e.clientX, e.clientY);
    const found = to >= 0 ? eng.legalMoves().filter((m) => mFrom(m) === M64TO120[d.from] && mTo(m) === M64TO120[to]) : [];
    if (found.length > 1) setPromo({ from: M64TO120[d.from], to: M64TO120[to] });
    else if (found.length === 1) make(found[0]);
    else clearPick();
  };
  const dragPiece = drag?.moved ? eng.pieceAt(drag.from) : 0;

  const promote = (piece) => {
    const move = eng.legalMoves().find((m) => mFrom(m) === promo.from && mTo(m) === promo.to && mPromo(m) === piece);
    if (move !== undefined) make(move);
  };

  const undo = () => {
    if (!moves.length) return;
    eng.unmake();
    setPromo(null);
    clearPick();
    setLastMove(null);
    keep(moves.slice(0, -1));
  };
  const restart = () => {
    if (start) eng.loadFen(start); else eng.reset();
    setPromo(null);
    clearPick();
    setLastMove(null);
    keep([]);
  };

  /* ---- Set up ---- */
  const openSetup = () => { setAnalysing(false); clearPick(); setPromo(null); setSetup({ ...boardOf(fen), tool: 1, error: "", paste: null }); };
  const placeOn = (i64) => setSetup((st) => {
    const board = [...st.board];
    const { tool } = st;
    /* Anything goes: any pieces, any number, kings or none. */
    board[i64] = !tool || board[i64] === tool ? 0 : tool;
    return { ...st, board, error: "" };
  });
  const applyPaste = () => setSetup((st) => {
    const read = readPasted(st.paste);
    if (read.error) return { ...st, error: read.error };
    return { ...st, board: read.board, side: read.side, paste: null, error: "" };
  });
  /* White is to move at first, but in a set-up either side may go first:
     the first piece touched decides (see takeFirstMove). */
  const playFromSetup = () => {
    const fenNow = fenOf(setup.board, setup.side);
    const from = fenNow === STANDARD ? null : fenNow;
    if (from) eng.loadFen(from); else eng.reset();
    setStart(from);
    setLastMove(null);
    clearPick();
    keep([], from);
    setSetup(null);
  };
  /* While setting up, the board shows the set-up pieces instead of the game. */
  const shown = setup ? { pieceAt: (i) => setup.board[i], fen: () => "setup", inCheckNow: () => false, legalMoves: () => [], getSide: () => setup.side } : eng;

  const toMove = eng.getSide() === 1 ? "White" : "Black";
  /* Whether anyone can move at all in a fresh set-up (either side). */
  const createEngineFor = (fenStr, eitherSide) => {
    const a = createEngine(); a.loadFen(fenStr);
    if (!eitherSide || a.legalMoves().length) return a;
    const b = createEngine(); b.loadFen(otherSide(fenStr));
    return b;
  };
  const freshSetup = !!start && moves.length === 0;
  const status = setup ? "Set up a position"
    : freshSetup && !gameResult(createEngineFor(start, true)) ? "Your set-up: either side can move first"
    : result
    ? `${result.reason}${result.winner ? `, ${result.winner === 1 ? "White" : "Black"} wins` : ""} ${result.text}`
    : `${toMove} to move${eng.inCheckNow() ? ", in check" : ""}`;
  const analysisLine = !analysing || result ? null
    : !best ? "Thinking…"
    : best.none ? "No best move found"
    : `Best: ${best.san} · ${scoreLabel(best.score)}`;
  const btn = "btn ghost";

  return (
    <div className="root" style={boardVars}>
      <StarField sweetheart={sweetheart} />
      {/* Phone: one column. Desktop: the board on the left, as big as the
          screen's height allows, and everything else beside it (App.css). */}
      <div className="selfPlayLayout relative z-10">
        <div className="spHead flex flex-col gap-3">
        <button
          type="button"
          onClick={onBack}
          className={`inline-flex h-11 items-center gap-1.5 self-start border-0 bg-transparent text-sm font-bold ${T.dimText} ${T.hoverInk} focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" /></svg>
          Back
        </button>
        <div className="flex items-baseline justify-between gap-2">
          <span className={"text-base font-bold " + T.ink} aria-live="polite">{status}</span>
          {analysisLine && <span className={"text-sm font-bold " + T.interactiveText} aria-live="polite">{analysisLine}</span>}
        </div>
        </div>
        <div ref={boardRef} className="selfPlayBoard" style={{ position: "relative", touchAction: "none" }}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => { setDrag(null); clearPick(); }}>
          <LessonBoard eng={shown} orientation={flipped ? "black" : "white"} selected={setup ? -1 : selected} targets={setup ? [] : targets}
            lastMove={setup ? null : lastMove} onSquare={onSquare} pieceSetId={pieceSetId} arrows={setup ? [] : arrows} circles={setup ? [] : sketch.marks} mateEffect={!setup} drag={false} />
          {dragPiece !== 0 && (() => {
            const r = boardRef.current.getBoundingClientRect(), size = r.width / 8;
            return (
              <img src={getPieceSet(pieceSetId).svgUrl(Math.abs(dragPiece), dragPiece > 0)} alt="" draggable="false"
                style={{ position: "absolute", left: drag.x - r.left - size / 2, top: drag.y - r.top - size / 2, width: size, height: size, pointerEvents: "none", zIndex: 8 }} />
            );
          })()}
          {promo && (
            /* Tapping beside the pieces (or Escape) puts the pawn back. */
            <div className="promoOv" onClick={(e) => { if (e.target === e.currentTarget) { setPromo(null); clearPick(); } }}>
              <div className="promoBox pieceBox" role="dialog" aria-label="Promote to">
                {[QUEEN, 4, 3, 2].map((t) => (
                  <button key={t} type="button" onClick={() => promote(t)} aria-label={["", "", "Knight", "Bishop", "Rook", "Queen"][t]}>
                    <img src={getPieceSet(pieceSetId).svgUrl(t, eng.getSide() === 1)} alt="" width="48" height="48" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="spSide flex flex-col gap-3">
        {setup && (
          <SetupPanel setup={setup} setSetup={setSetup} pieceSetId={pieceSetId} T={T}
            onClear={() => setSetup((st) => ({ ...st, board: Array(64).fill(0), error: "" }))}
            onStandard={() => setSetup((st) => ({ ...st, ...boardOf(STANDARD), error: "" }))}
            onPaste={applyPaste} onPlay={playFromSetup} onCancel={() => setSetup(null)} />
        )}
        {!setup && <>
        <div className="sketchBar">
          {sketched && <button type="button" className="sketchBtn" onClick={sketch.clear}>Clear</button>}
          <button type="button" className={"sketchBtn sketchPen" + (sketch.pen ? " on" : "")} aria-pressed={sketch.pen}
            title="Draw arrows and circles without moving pieces (on a computer: right-click and drag)"
            onClick={() => sketch.setPen((p) => !p)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" /></svg>
            {sketch.pen ? "Drawing: drag for arrows, tap to circle" : "Draw"}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={analysing ? "btn gold" : "btn"} aria-pressed={analysing} onClick={() => setAnalysing((a) => !a)} style={{ flex: 1 }}>
            {analysing ? "Analysis on" : "Analysis"}
          </button>
          <button type="button" className={btn} onClick={undo} disabled={!moves.length}>Undo</button>
          <button type="button" className={btn} onClick={() => setFlipped((f) => !f)}>Flip</button>
          <button type="button" className={btn} onClick={restart} disabled={!moves.length}>Start over</button>
          <button type="button" className={btn} onClick={openSetup}>Set up</button>
        </div>
        {moves.length > 0 && (
          <ol className={"spMoves m-0 grid max-h-40 list-none grid-cols-[auto_1fr_1fr] gap-x-3 overflow-y-auto p-0 text-sm " + T.ink} style={{ fontFamily: "var(--font-mono)" }} aria-label="Moves">
            {Array.from({ length: Math.ceil(moves.length / 2) }, (_, i) => (
              <li key={i} className="contents">
                <span className={T.dimText}>{i + 1}.</span>
                <span>{moves[i * 2]}</span>
                <span>{moves[i * 2 + 1] ?? ""}</span>
              </li>
            ))}
          </ol>
        )}
        </>}
        </div>
      </div>
    </div>
  );
}

/* The set-up tools: a piece to place (tap a square; tap it again, or use
   the eraser, to take it off), whose move it is, clear, the normal start,
   paste a FEN, then play from there. */
function SetupPanel({ setup, setSetup, pieceSetId, T, onClear, onStandard, onPaste, onPlay, onCancel }) {
  const set = getPieceSet(pieceSetId);
  const tool = (p) => (
    <button key={p} type="button" aria-pressed={setup.tool === p} onClick={() => setSetup((st) => ({ ...st, tool: p }))}
      aria-label={p ? `${p > 0 ? "White" : "Black"} ${["", "pawn", "knight", "bishop", "rook", "queen", "king"][Math.abs(p)]}` : "Remove pieces"}
      className={`flex aspect-square min-h-11 w-full items-center justify-center rounded-lg border-2 p-0 ${setup.tool === p ? "border-yellow" : "border-transparent"} bg-[var(--boardLight)] text-[#2A1A40] focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}>
      {p ? <img src={set.svgUrl(Math.abs(p), p > 0)} alt="" className="block h-auto w-[82%]" draggable="false" />
        : <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.24 3.56l4.95 4.94c.78.79.78 2.05 0 2.84L12 20.53a4.01 4.01 0 0 1-5.66 0L2.81 17c-.78-.79-.78-2.05 0-2.84l10.6-10.6c.79-.78 2.05-.78 2.83 0zM4.22 15.58l3.54 3.53c.78.79 2.04.79 2.83 0l3.53-3.53-4.95-4.95-4.95 4.95z" /></svg>}
    </button>
  );
  return (
    <div className={`flex flex-col gap-3 rounded-2xl border ${T.cardBorder} ${T.panelBg} p-3`}>
      <p className={"m-0 text-sm " + T.dimText}>Pick a piece, then tap squares to place it. Tap a piece again to take it off. Anything goes: any pieces, kings or not. When you play, either side can move first.</p>
      <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Piece to place">
        {[1, 2, 3, 4, 5, 6].map(tool)}{tool(0)}
        {[-1, -2, -3, -4, -5, -6].map(tool)}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn ghost" onClick={onClear}>Clear board</button>
        <button type="button" className="btn ghost" onClick={onStandard}>Starting position</button>
        <button type="button" className="btn ghost" onClick={() => setSetup((st) => ({ ...st, paste: st.paste == null ? "" : null, error: "" }))}>Paste position</button>
      </div>
      {setup.paste != null && (
        <div className="flex flex-col gap-2">
          <label className={"text-sm font-bold " + T.ink} htmlFor="selfFen">Position (FEN)</label>
          <textarea id="selfFen" className="modalInput mono" rows={2} spellCheck={false} autoCapitalize="off" value={setup.paste}
            placeholder="rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"
            onChange={(e) => setSetup((st) => ({ ...st, paste: e.target.value }))} />
          <p className={"m-0 text-xs " + T.dimText}>From Chess.com or Lichess: Share or Export, then copy the FEN.</p>
          <button type="button" className="btn" onClick={onPaste} disabled={!setup.paste.trim()}>Put it on the board</button>
        </div>
      )}
      {setup.error && <p role="alert" className="pasteError m-0 text-sm font-bold">{setup.error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn gold" style={{ flex: 1 }} onClick={onPlay}>Play from here</button>
        <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}
