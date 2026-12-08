/* Fix My Oopsies: a past oops from her own games (the Oops Notebook,
   kidProgress.js), back on the board at the moment before it. She looks
   for a safer move herself; the engine checks it. Any move about as good
   as the best one counts (a beginner doesn't need THE move, just one that
   doesn't give something away). Wrong tries get Owl's reason (what they
   could take), and "Show me" draws the best move.

   Used two ways: from Learn, going through every waiting oopsie
   (`mistakes`), and inside Owl's Replay for the game just played (one). */
import { useEffect, useMemo, useState } from "react";
import { createEngine, M64TO120, M120TO64, mFrom, mTo, mPromo } from "../src/engine/chessEngine";
import { AnimalIcon } from "./AnimalIcon";
import KidBoard from "./KidBoard";

/* How much worse than the best move (centipawns) still counts as safe. */
const SAFE_MARGIN = 150;
const NAMES = ["", "pawn", "knight", "bishop", "rook", "queen", "king"];
const QUEEN = 5;

function at(moves) {
  const e = createEngine();
  for (const san of moves) { const m = e.legalMoves().find((x) => e.sanOf(x) === san); if (!m) break; e.make(m); }
  return e;
}

export default function KidFix({ mistakes, runSearch, renderPiece, boardVars, audio, onFixed, onExit, embedded = false }) {
  const [idx, setIdx] = useState(0);
  const item = mistakes[idx];
  const [, tick] = useState(0);
  const eng = useMemo(() => (item ? at(item.moves) : null), [item]);
  const [selected, setSelected] = useState(-1);
  const [targets, setTargets] = useState([]);
  const [state, setState] = useState("try"); // try | checking | wrong | fixed
  const [say, setSay] = useState("");
  const [arrows, setArrows] = useState([]);
  const [best, setBest] = useState(null); // { score, move, san }

  useEffect(() => {
    if (!item) return;
    setSelected(-1); setTargets([]); setState("try"); setArrows([]); setBest(null);
    setSay(`Last time you played ${item.san}${item.reply ? `, and they answered ${item.reply}` : ""}. Can you find a safer move?`);
    let live = true;
    runSearch(item.moves, 700, 0, false).then((r) => { if (live && r) setBest(r); });
    return () => { live = false; };
  }, [item, runSearch]);

  if (!item) {
    return (
      <div className="krPanel">
        <div className="kcOwl"><AnimalIcon kind="Owl" size={52} mood="happy" /><div className="khBubble">No oopsies waiting. Every one is fixed! Play a game and I&apos;ll save the next one here.</div></div>
        {!embedded && <button className="khBig" onClick={onExit}>Back</button>}
      </div>
    );
  }

  const flipped = item.colour === -1;
  const isMine = (p) => p !== 0 && Math.sign(p) === eng.getSide();

  const check = async (move) => {
    const san = eng.sanOf(move);
    setSelected(-1); setTargets([]);
    if (san === item.san) {
      setState("wrong");
      setSay(`That's the same move as last time (${san}). Look again: what could they take after it?`);
      audio?.sfxLose?.();
      return;
    }
    setState("checking");
    setSay("Owl is thinking…");
    eng.make(move);
    const mate = eng.inCheckNow() && eng.legalMoves().length === 0;
    eng.unmake();
    const bestNow = best ?? await runSearch(item.moves, 700, 0, false);
    const after = mate ? null : await runSearch([...item.moves, san], 700, 0, false);
    const score = mate ? 100000 : after ? -after.score : 0;
    const ok = mate || !bestNow || score >= bestNow.score - SAFE_MARGIN;
    if (ok) {
      setState("fixed");
      setArrows([[M120TO64[mFrom(move)], M120TO64[mTo(move)], "#4F9E6E"]]);
      setSay(mate ? `${san} is checkmate! Even better than safe.` : `${san}! That's a safe move. Nothing of yours is left for them to grab. Oopsie fixed!`);
      audio?.sfxWin?.();
      onFixed?.(item.id);
      return;
    }
    /* What they'd take after her try, if anything. */
    let why = "That still gives them something.";
    if (after?.move) {
      const e2 = at([...item.moves, san]);
      const took = Math.abs(e2.pieceAt(M120TO64[mTo(after.move)]));
      if (took) why = `After ${san}, they could take your ${NAMES[took]} with ${after.san}.`;
      setArrows([[M120TO64[mFrom(move)], M120TO64[mTo(move)], "#E8853B"], [M120TO64[mFrom(after.move)], M120TO64[mTo(after.move)], "#E0507F"]]);
    }
    setState("wrong");
    setSay(`${why} Try another move!`);
    audio?.sfxLose?.();
    tick((n) => n + 1);
  };

  const onSquare = (i64) => {
    if (state === "checking" || state === "fixed") return;
    if (selected >= 0 && i64 === selected) { setSelected(-1); setTargets([]); return; }
    if (selected >= 0) {
      const move = eng.legalMoves().find((m) => mFrom(m) === M64TO120[selected] && mTo(m) === M64TO120[i64] && (!mPromo(m) || mPromo(m) === QUEEN));
      if (move !== undefined) { check(move); return; }
    }
    if (isMine(eng.pieceAt(i64))) {
      setSelected(i64);
      setTargets(eng.legalMoves().filter((m) => mFrom(m) === M64TO120[i64]).map((m) => M120TO64[mTo(m)]));
      if (state === "wrong") { setArrows([]); setState("try"); }
    } else { setSelected(-1); setTargets([]); }
  };

  const showMe = () => {
    if (!best?.move) return;
    setArrows([[M120TO64[mFrom(best.move)], M120TO64[mTo(best.move)], "#4A9EE0"]]);
    setSay(`Here's a safe idea: ${best.san} (the blue arrow). Try playing it!`);
  };

  return (
    <div className={embedded ? "" : "krPanel"}>
      {!embedded && (
        <>
          <h2 className="khTitle" style={{ textAlign: "center" }}>Fix My Oopsies</h2>
          <p className="khSub" style={{ textAlign: "center", margin: 0 }}>Oopsie {idx + 1} of {mistakes.length}</p>
        </>
      )}
      <div className={embedded ? "krBoard" : "krBoard kfBig"}>
        <KidBoard pieceAt={(i) => eng.pieceAt(i)} flipped={flipped} selected={selected} targets={targets} arrows={arrows}
          onSquare={onSquare} renderPiece={renderPiece} boardVars={boardVars} label="Find a safer move" />
      </div>
      <div className="kcOwl"><AnimalIcon kind="Owl" size={46} mood={state === "fixed" ? "happy" : undefined} /><div className="khBubble" aria-live="polite">{say}</div></div>
      <div className="kfRow">
        {state !== "fixed" && <button className="khBig khWhite" onClick={showMe} disabled={!best?.move || state === "checking"}>💡 Show me</button>}
        {state === "fixed" && idx < mistakes.length - 1 && <button className="khBig" onClick={() => setIdx((i) => i + 1)}>Next oopsie →</button>}
        {!embedded && state !== "fixed" && idx < mistakes.length - 1 && <button className="khBig khWhite" onClick={() => setIdx((i) => i + 1)}>Skip</button>}
        {!embedded && (state === "fixed" ? idx >= mistakes.length - 1 : false) && <button className="khBig" onClick={onExit}>Done</button>}
        {!embedded && !(state === "fixed" && idx >= mistakes.length - 1) && <button className="khBig khWhite" onClick={onExit}>Back</button>}
      </div>
    </div>
  );
}
