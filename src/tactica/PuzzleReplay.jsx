import { useEffect, useMemo, useState } from "react";
import MiniBoard from "../components/MiniBoard";
import { createEngine } from "../engine/chessEngine";
import { BOARDS } from "./pieces/skins";
import { loadLooks } from "./looks";

const STEP_MS = 900;

/** A puzzle from a finished rush, on a flat board: its solution plays out
 *  move by move, then the moves are written under it. */
export default function PuzzleReplay({ puzzle, pieceImgSrc, onClose }) {
  const fens = useMemo(() => {
    const eng = createEngine();
    eng.loadFen(puzzle.fen);
    const list = [puzzle.fen];
    for (const san of puzzle.moves) {
      const m = eng.legalMoves().find((x) => eng.sanOf(x) === san);
      if (!m) break;
      eng.make(m);
      list.push(eng.fen());
    }
    return list;
  }, [puzzle]);
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (at >= fens.length - 1) return undefined;
    const t = setTimeout(() => setAt((n) => n + 1), STEP_MS);
    return () => clearTimeout(t);
  }, [at, fens]);
  const black = puzzle.fen.split(" ")[1] === "b";
  return (
    <div className="tc-scrim absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 p-6 text-center" role="dialog" aria-label="The solution">
      <p className="tc-label m-0">{black ? "Black" : "White"} to move · rated {puzzle.rating}</p>
      <MiniBoard fen={fens[at]} colors={BOARDS[loadLooks().board]} pieceImgSrc={pieceImgSrc} size={280} flipped={black} label="The solution, played out" />
      <p className="m-0 min-h-6 text-base text-[var(--tc-cream)]" role="status">{puzzle.moves.slice(0, at).join("  ")}</p>
      <div className="flex gap-2">
        <button type="button" className="tc-link" onClick={() => setAt(0)} disabled={at < fens.length - 1}>Play it again</button>
        <button type="button" className="tc-link" onClick={onClose}>Back to results</button>
      </div>
    </div>
  );
}
