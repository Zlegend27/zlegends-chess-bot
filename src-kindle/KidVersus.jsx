/* Play a grown-up (see kidPlay.js). One screen for both sides:
   role "kid" on the tablet, inside Kinnda's Game Room; role "grownup" on
   the grown-up's phone or laptop, opened straight from the link
   (?play=<code>, see GrownUpApp at the bottom). Tap a piece, then where it
   goes. Either side can take back a move or start a new game (the kid picks
   their colour); it's a family game, so nothing needs agreeing to. */
import { useMemo, useState } from "react";
import { createEngine, EMPTY, M64TO120, M120TO64, mFrom, mTo, mPromo, WQ } from "../src/engine/chessEngine";
import { replayIntoEngine } from "../src/utils/share";
import { gameResult } from "../src/utils/gameResult";
import { cburnettPieceSvgUrl } from "../src/utils/cburnettPieceSvg";
import Confetti from "../src/components/Confetti";
import KidBoard from "./KidBoard";
import { grownUpLink, useKidPlay } from "./kidPlay";

export default function KidVersus({ role, code, renderPiece, boardVars, onBack }) {
  const { game, conn, otherHere, update, retry } = useKidPlay({ role, code });
  const eng = useMemo(() => {
    const e = createEngine();
    replayIntoEngine(e, game.moves);
    return e;
  }, [game.moves]);
  const myColor = role === "kid" ? game.kidColor : -game.kidColor;
  const over = gameResult(eng);
  const myTurn = !over && eng.getSide() === myColor;
  const [selected, setSelected] = useState(-1);
  const [choosing, setChoosing] = useState(false);
  const kid = role === "kid";

  const legal = useMemo(() => (myTurn ? eng.legalMoves() : []), [eng, myTurn]);
  const targets = selected < 0 ? [] : legal.filter((m) => M120TO64[mFrom(m)] === selected).map((m) => M120TO64[mTo(m)]);
  const last = useMemo(() => {
    if (!game.moves.length) return null;
    const e = createEngine();
    replayIntoEngine(e, game.moves.slice(0, -1));
    const m = e.legalMoves().find((x) => e.sanOf(x) === game.moves[game.moves.length - 1]);
    return m ? { from: M120TO64[mFrom(m)], to: M120TO64[mTo(m)] } : null;
  }, [game.moves]);

  const onSquare = (i64) => {
    if (!myTurn) return;
    if (selected >= 0 && targets.includes(i64)) {
      /* A pawn reaching the end becomes a queen. */
      const options = legal.filter((m) => M120TO64[mFrom(m)] === selected && mTo(m) === M64TO120[i64]);
      const move = options.find((m) => !mPromo(m) || mPromo(m) === WQ) ?? options[0];
      const san = eng.sanOf(move);
      setSelected(-1);
      update((g) => ({ ...g, moves: [...g.moves, san] }));
      return;
    }
    const p = eng.pieceAt(i64);
    setSelected(p !== EMPTY && Math.sign(p) === myColor && i64 !== selected ? i64 : -1);
  };

  /* Back to my turn: my last move, and their reply if they've made it. */
  const takeBack = () => {
    setSelected(-1);
    update((g) => {
      const e = createEngine();
      replayIntoEngine(e, g.moves);
      const n = e.getSide() === myColor ? Math.min(2, g.moves.length) : 1;
      return { ...g, moves: g.moves.slice(0, g.moves.length - n) };
    });
  };
  const newGame = (kidColor) => {
    setChoosing(false);
    setSelected(-1);
    update((g) => ({ ...g, gameId: g.gameId + 1, kidColor, moves: [] }));
  };
  /* Kids say which colour they'll play; the grown-up just starts again
     with the colours swapped. */
  const askNew = () => (kid ? setChoosing(true) : newGame(-game.kidColor));

  const iWon = over && over.winner === myColor;
  const status = conn === "unavailable" ? "Playing a grown-up isn't set up on this site yet."
    : conn === "error" ? "Can't connect right now. Check the internet, then try again."
    : conn === "connecting" ? "Connecting…"
    : over ? (over.reason === "Checkmate" ? (iWon ? (kid ? "Checkmate! You win! 🎉" : "Checkmate! You win.") : (kid ? "Checkmate! Your grown-up wins this one." : "Checkmate! The kid wins! 🎉")) : "It's a draw!")
    : !otherHere ? (kid ? "Waiting for your grown-up to join…" : "Waiting for the tablet. Open Kinnda's Game Room › Play a grown-up on it.")
    : myTurn ? "Your move!" : `${kid ? "Your grown-up is" : "The kid is"} thinking…`;

  return (
    <div className="khRoot">
      {iWon && kid && <Confetti />}
      <div className="khTop">
        {onBack ? <button className="khBack" onClick={onBack}>← Game Room</button> : <span />}
        <span className="khChip" title="Room code">Room {code}</span>
      </div>
      <h1 className="khTitle">{kid ? "Play a grown-up" : "Play the kid"}</h1>
      <p className="khSub kvStatus" role="status">{status}</p>
      {conn === "error" && <button className="khBig khWhite" onClick={retry}>Try again</button>}

      <KidBoard
        pieceAt={(i) => eng.pieceAt(i)}
        flipped={myColor === -1}
        selected={selected}
        targets={targets}
        lastMove={last}
        onSquare={onSquare}
        renderPiece={renderPiece}
        boardVars={boardVars}
        label={`Board, you play ${myColor === 1 ? "White" : "Black"}`}
      />

      {choosing ? (
        <div className="khPlayRow">
          <button className="khBig khWhite" onClick={() => newGame(1)}>Play White</button>
          <button className="khBig khMint" onClick={() => newGame(-1)}>Play Black</button>
          <button className="khBig khWhite" onClick={() => setChoosing(false)}>Cancel</button>
        </div>
      ) : (
        <div className="khPlayRow">
          <button className="khBig khWhite" onClick={takeBack} disabled={!game.moves.length || conn !== "ready"}>↩ Take back</button>
          <button className="khBig khMint" onClick={askNew} disabled={conn !== "ready"}>New game</button>
        </div>
      )}

      {kid && (
        <p className="khSub kvHow">
          On your grown-up's phone or laptop, open <b>{grownUpLink(code)}</b>
        </p>
      )}
    </div>
  );
}

/** The grown-up's side, opened from the link: just this game, with the
 *  site's standard pieces and the Classic board. */
const GROWNUP_BOARD = { "--kBoardLight": "#FFF7E6", "--kBoardDark": "#BFE6C7" };
export function GrownUpApp({ code }) {
  const renderPiece = (p) => (p === EMPTY ? null : <img className="kPcImg" src={cburnettPieceSvgUrl(Math.abs(p), p > 0)} alt="" draggable="false" />);
  return (
    <div className="kRoot kvGrownUp">
      <KidVersus role="grownup" code={code} renderPiece={renderPiece} boardVars={GROWNUP_BOARD} />
    </div>
  );
}
