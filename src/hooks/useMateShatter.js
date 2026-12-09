import { useEffect, useState } from "react";
import { M64TO120 } from "../engine/chessEngine";
import { arrowPoint } from "../utils/arrowGeometry";
import { playSfx } from "../utils/sfxBridge";

/* The checkmate moment, the same on every board on the site: the mated king
   cracks and shatters (KingShatter), the board jolts, a "Checkmate" banner
   stamps across it with the checkmate sound, then the rubble stays. */

/** How long the whole effect runs before it settles into the rubble. */
export const MATE_FX_MS = 4600;

/** The mated king on the board now, or null if it isn't checkmate. */
export function matedKing(eng) {
  if (!eng.inCheckNow() || eng.legalMoves().length > 0) return null;
  const loser = eng.getSide();
  for (let i = 0; i < 64; i++) if (eng.pieceAt(i) === loser * 6) return { sq: i, loser };
  return null;
}

/** Props for <KingShatter> (plus `sq`, the 0-63 square whose king it replaces)
 *  while the position on `eng` is checkmate, or null. `fen` is the position's
 *  key: the effect starts when it turns into a mate. `subtitle(winner)` names
 *  who won (1 White, -1 Black); the default says "White wins" / "Black wins". */
export function useMateShatter({ eng, fen, flipped = false, pieceSrc, enabled = true, subtitle }) {
  const [fx, setFx] = useState(null);
  useEffect(() => {
    const mate = enabled ? matedKing(eng) : null;
    if (!mate) { setFx(null); return undefined; }
    setFx({ ...mate, done: false });
    playSfx("sfxCheckmate");
    const timer = setTimeout(() => setFx((f) => f && { ...f, done: true }), MATE_FX_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, enabled]);
  if (!fx) return null;
  const winner = -fx.loser;
  return {
    sq: fx.sq,
    ...arrowPoint(M64TO120[fx.sq], flipped),
    src: pieceSrc(6, fx.loser === 1),
    colorClass: fx.loser === 1 ? "w" : "b",
    title: "Checkmate",
    subtitle: subtitle ? subtitle(winner) : `${winner === 1 ? "White" : "Black"} wins`,
    done: fx.done,
  };
}
