/* Shared presentational board for the Lessons feature (LessonPlayer +
   the Opening Trainer) -- renders any engine instance's position using the
   exact .board/.sq/.pc classes the main Play board owns, so lesson
   boards automatically match the player's board-color theme and piece
   design. Tap a piece then a square, or drag it there (`drag`, on by
   default): a drag goes through the same onSquare calls a tap would, so
   every board that uses this (How to play, the Opening Trainer, 1v1) gets
   it without its own code. Play with yourself has its own drag and turns
   this off. */

import { useEffect, useRef, useState } from "react";
import { useSwipeHint } from "../hooks/useSwipeHint";
import { useNoZoom } from "../hooks/useNoZoom";
import { M64TO120, M120TO64 } from "../engine/chessEngine";
import { getPieceSet } from "../utils/pieceSets";
import { arrowGeometry, arrowPoint } from "../utils/arrowGeometry";
import { useMateShatter } from "../hooks/useMateShatter";
import KingShatter from "./KingShatter";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];

/** `hint` ({ from, to } as 120-squares) outlines a move in gold, the same way
 *  the Play board shows Best Move. `arrows` ([{ from, to, color }]) draws
 *  arrows with the Play board's geometry. */
/* `stars`: squares (0-63) with a star to collect (How to play's drills). */
/* `circles`: 120-squares circled by the player's own drawing (useBoardSketch). */
/* `marks`: squares (0-63) a lesson points at; they glow. */
/* `mateEffect`: real games only (Play with yourself, 1v1) get the site's
   checkmate shatter; `mateSubtitle(winner)` says who won. Lessons and the
   Opening Trainer leave it off. */
export default function LessonBoard({ eng, orientation, selected, targets, lastMove, onSquare, pieceSetId, hint = null, arrows = [], stars = [], circles = [], marks = [], mateEffect = false, mateSubtitle, drag = true }) {
  const flipped = orientation === "black";
  /* No zooming while a board is on screen (hooks/useNoZoom.js). */
  useNoZoom();
  /* Swiping on the board can't scroll the page: say so after a few tries. */
  const boardRef = useRef(null);
  const swipeHint = useSwipeHint(boardRef);
  /* Dragging: a press on a piece becomes a drag once it moves 6 px. The
     piece is picked up through onSquare (as a tap would), and dropped with
     onSquare on the square under the finger. Only a piece the board then
     shows as selected is carried, so the other side's pieces stay put. */
  const pressRef = useRef(null); // { from, sx, sy, lifted }
  const selectedRef = useRef(selected); selectedRef.current = selected;
  const [dragging, setDragging] = useState(null); // { from, x, y }
  useEffect(() => { if (!drag) setDragging(null); }, [drag]);
  const squareAt = (x, y) => {
    const el = boardRef.current; if (!el) return -1;
    const r = el.getBoundingClientRect();
    const w = el.clientWidth || r.width, h = el.clientHeight || r.height;
    const px = x - r.left - el.clientLeft, py = y - r.top - el.clientTop;
    if (px < 0 || py < 0 || px >= w || py >= h) return -1;
    const col = Math.min(7, Math.floor((px / w) * 8)), row = Math.min(7, Math.floor((py / h) * 8));
    return (flipped ? row : 7 - row) * 8 + (flipped ? 7 - col : col);
  };
  const onPointerDown = (e) => {
    pressRef.current = null;
    if (!drag || e.button !== 0) return;
    const sq = squareAt(e.clientX, e.clientY);
    if (sq < 0 || !eng.pieceAt(sq)) return;
    pressRef.current = { from: sq, sx: e.clientX, sy: e.clientY, lifted: false };
  };
  const onPointerMove = (e) => {
    const p = pressRef.current;
    if (!p) return;
    if (!p.lifted) {
      if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 6) return;
      p.lifted = true;
      try { boardRef.current.setPointerCapture(e.pointerId); } catch { /* pointer gone */ }
      if (selectedRef.current !== p.from) onSquare(p.from);
    }
    setDragging({ from: p.from, x: e.clientX, y: e.clientY });
  };
  const onPointerUp = (e) => {
    const p = pressRef.current;
    pressRef.current = null;
    if (!p?.lifted) return;
    setDragging(null);
    const to = squareAt(e.clientX, e.clientY);
    if (to >= 0 && to !== p.from && selectedRef.current === p.from) { droppedRef.current = to; onSquare(to); }
  };
  /* The piece that just moved slides in from where it came from, so a
     beginner sees the move happen (a dropped piece is already there). Only
     boards with this drag: Play with yourself drags its own way. */
  const droppedRef = useRef(-1);
  const slideFrom = (i64) => {
    if (!drag || !lastMove || M64TO120[i64] !== lastMove.to || droppedRef.current === i64 || !boardRef.current) return null;
    const from = M120TO64[lastMove.from];
    if (from == null || from < 0) return null;
    const cell = boardRef.current.clientWidth / 8, dir = flipped ? -1 : 1;
    const dx = ((from & 7) - (i64 & 7)) * dir * cell, dy = ((i64 >> 3) - (from >> 3)) * dir * cell;
    return { key: `${lastMove.from}-${lastMove.to}`, style: { "--dx": `${dx}px`, "--dy": `${dy}px` } };
  };
  useEffect(() => { if (lastMove && droppedRef.current >= 0 && M64TO120[droppedRef.current] !== lastMove.to) droppedRef.current = -1; }, [lastMove]);
  const cancelDrag = () => { pressRef.current = null; setDragging(null); };
  /* Carried only once the board shows it picked up. */
  const carried = dragging && selected === dragging.from ? dragging : null;
  const pieceImgSrc = (type, isWhite) => getPieceSet(pieceSetId).svgUrl(type, isWhite);
  /* Only real games have the effect; a lesson drill passes a bare board
     with no fen() at all (asking it crashed How to play's piece drills). */
  const mateFx = useMateShatter({ eng, fen: mateEffect ? eng.fen() : "", flipped, pieceSrc: pieceImgSrc, enabled: mateEffect, subtitle: mateSubtitle });
  const rows = [];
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
      const hintClass = hint?.from === sq120 ? " hintFrom" : hint?.to === sq120 ? " hintTo" : "";
      const squareName = FILES[f] + (r + 1);
      const star = stars.includes(i64);
      const slide = p !== 0 ? slideFrom(i64) : null;
      cells.push(
        <div key={i64} role="gridcell" tabIndex={0} aria-label={squareName + (star ? ", star" : "") + (isTarget ? ", can move here" : "")}
          onClick={() => onSquare(i64)}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSquare(i64); } }}
          className={"sq " + (light ? "light" : "dark") + (isSel ? " sel" : "") + (isLast ? " last" : "") + hintClass}>
          {marks.includes(i64) && <span className="sqMark" aria-hidden="true" />}
          {p !== 0 && mateFx?.sq !== i64 && carried?.from !== i64 && <img key={slide?.key ?? "pc"} style={slide?.style} className={"pc " + (slide ? "slideIn " : "") + (p > 0 ? "w" : "b") + (pieceSetId === "sweetheart" && Math.abs(p) === 6 ? " kingBoost" : "") + (pieceSetId === "sweetheart" && p === -2 ? " knightBoost" : "")} src={pieceImgSrc(Math.abs(p), p > 0)} alt="" draggable="false" />}
          {star && <span className={"drillStar" + (isTarget ? " reach" : "")} aria-hidden="true">★</span>}
          {isTarget && !star && <span className={"dot" + (p !== 0 ? " ring" : "")} />}
          {vf === 0 && <span className="coord rk">{r + 1}</span>}
          {vr === 7 && <span className="coord fl">{FILES[f]}</span>}
        </div>
      );
    }
    rows.push(<div key={vr} role="row" className="brow">{cells}</div>);
  }
  const drawn = arrows.map((a) => ({ ...a, geo: arrowGeometry(a, flipped) })).filter((a) => a.geo);
  return (
    <div ref={boardRef} className={"board" + (mateFx && !mateFx.done ? " mateJolt" : "")} role="grid" aria-label="Lesson board"
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={cancelDrag}>
      {rows}
      {swipeHint && <div className="boardSwipeHint" role="status">To scroll, swipe outside the board</div>}
      {carried && (() => {
        const el = boardRef.current, r = el.getBoundingClientRect(), size = el.clientWidth / 8, piece = eng.pieceAt(carried.from);
        return piece ? (
          <img src={pieceImgSrc(Math.abs(piece), piece > 0)} alt="" draggable="false" className="dragGhost"
            style={{ position: "absolute", left: carried.x - r.left - el.clientLeft - size / 2, top: carried.y - r.top - el.clientTop - size / 2, width: size, height: size, pointerEvents: "none", zIndex: 8 }} />
        ) : null;
      })()}
      {mateFx && <KingShatter {...mateFx} />}
      {(drawn.length > 0 || circles.length > 0) && (
        <svg className="arrowLayer" viewBox="0 0 8 8" aria-hidden="true">
          {circles.map((sq) => { const c = arrowPoint(sq, flipped); return <circle key={"c" + sq} cx={c.x} cy={c.y} r="0.44" fill="none" stroke="#F0902A" strokeOpacity="0.9" strokeWidth="0.08" />; })}
          {drawn.map((a, i) => (
            <g key={i}>
              <path d={a.geo.path} fill="none" stroke={a.color || "#F5D93E"} strokeOpacity={0.85} strokeWidth="0.26" strokeLinecap="round" strokeLinejoin="round" />
              <polygon points={a.geo.head} fill={a.color || "#F5D93E"} fillOpacity={0.85} />
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}
