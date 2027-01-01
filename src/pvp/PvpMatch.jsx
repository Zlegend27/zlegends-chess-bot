/* ================================================================
   A 1v1 game between two people in the lobby, on the flat board. The
   game itself (moves over Realtime, clocks, draw offers, results, rejoin
   after a refresh) is usePvpMatch, shared with Chess Tactica's 1v1.
   ================================================================ */
import { useState, useEffect } from "react";
import { M64TO120, M120TO64, mFrom, mTo, mPromo } from "../engine/chessEngine";
import { lastMoveOf } from "../utils/chessMoves";
import { timeControl, clockText } from "../utils/lobby";
import { fullMoves } from "../utils/moveNumber";
import LessonBoard from "../components/LessonBoard";
import PlayerSprite from "../components/PlayerSprite";
import TakenPieces from "../components/TakenPieces";
import { materialState } from "../utils/material";
import { usePvpMatch, calledOff } from "./usePvpMatch";
import { getPieceSet } from "../utils/pieceSets";
import { useOwnPress } from "../hooks/useOwnPress";
import Modal from "../components/Modal";
import { track } from "../utils/track";

/* Promotion choices, engine piece types, best first. */
const PROMOTIONS = [[5, "Queen"], [4, "Rook"], [3, "Bishop"], [2, "Knight"]];

export default function PvpMatch({ supabase, me, match, pieceSetId, signedIn, onExit, onRated, onRematch, onBlock, onLive }) {
  const game = usePvpMatch({ supabase, me, match, signedIn, onRated, onRematch });
  /* Tells the app a match is being played (no result yet), so a stray back
     swipe or a bottom-bar tap can't walk out of it mid-game. */
  const live = !game.result;
  useEffect(() => { onLive?.(live); }, [live, onLive]);
  useEffect(() => () => onLive?.(false), [onLive]);
  /* Block or report: either way the two never get matched again on this
     device; a report also tells us (the player's id and why, nothing typed). */
  const [flag, setFlag] = useState("closed"); // closed | open | done
  const blockThem = (reason) => {
    onBlock(opponent.id);
    track(reason ? "player_report" : "player_block", { player: opponent.id, reason: reason ?? null, match: match.id });
    setFlag("done");
  };
  const { eng, moves, result, myColor, opponent, sideToMove, myTurn, timeLeft, drawOffer, oppGoneLong, canAbort, status } = game;
  const [selected, setSelected] = useState(-1);
  const [targets, setTargets] = useState([]);
  /* A pawn reaching the last rank: the moves to choose between. */
  const [promotion, setPromotion] = useState(null);
  useOwnPress(!!promotion);
  const play = (mv) => {
    game.submit(eng.sanOf(mv));
    setSelected(-1);
    setTargets([]);
    setPromotion(null);
  };

  const onSquare = (i64) => {
    if (!myTurn) return;
    const legal = eng.legalMoves();
    const sq120 = M64TO120[i64];
    if (selected >= 0) {
      const found = legal.filter((m) => mFrom(m) === M64TO120[selected] && mTo(m) === sq120);
      /* Several moves to one square means a promotion: ask which piece. */
      if (found.length > 1) { setPromotion(found); return; }
      if (found.length === 1) { play(found[0]); return; }
    }
    const p = eng.pieceAt(i64);
    if (p !== 0 && Math.sign(p) === myColor) {
      setSelected(i64);
      setTargets(legal.filter((m) => mFrom(m) === sq120).map((m) => M120TO64[mTo(m)]));
    } else {
      setSelected(-1);
      setTargets([]);
    }
  };

  const mat = materialState(eng);
  const playerRow = (player, color) => (
    <div className={"pvpPlayer" + (color === sideToMove && !result ? " toMove" : "")}>
      <PlayerSprite avatar={player.avatar} discordUrl={player.discordUrl} playerId={player.id} size={40} />
      <div className="cardMeta">
        <div className="cardTop">
          <span className="pvpName">{player.name}{player.id === me.id ? " (you)" : ""}</span>
          {player.elo != null && <span className="pvpElo">{player.elo}</span>}
        </div>
        <TakenPieces pieces={color === 1 ? mat.capturedBlack : mat.capturedWhite} white={color !== 1} lead={color * mat.diff} src={getPieceSet(pieceSetId).svgUrl} />
      </div>
      <span className={"pvpClock" + (timeLeft(color) != null && timeLeft(color) < 20_000 ? " low" : "")}>{clockText(timeLeft(color))}</span>
    </div>
  );

  return (
    <div className="trainerCol">
      <Modal open={!!promotion && myTurn} onClose={() => setPromotion(null)} closeLabel="Cancel the promotion">
        <div className="boxHead">Promote to</div>
        <div className="flex justify-center gap-2">
          {PROMOTIONS.map(([type, name]) => {
            const mv = promotion?.find((m) => mPromo(m) === type);
            return mv === undefined ? null : (
              <button key={type} type="button" className="btn ghost" style={{ padding: 6 }} aria-label={name} title={name} onClick={() => play(mv)}>
                <img src={getPieceSet(pieceSetId).svgUrl(type, myColor === 1)} alt="" width="44" height="44" />
              </button>
            );
          })}
        </div>
      </Modal>
      {playerRow(opponent, -myColor)}
      <LessonBoard
        eng={eng}
        orientation={myColor === 1 ? "white" : "black"}
        selected={selected}
        targets={targets}
        lastMove={lastMoveOf(moves)}
        onSquare={onSquare}
        pieceSetId={pieceSetId}
        mateEffect
        mateSubtitle={(winner) => (winner === myColor ? "You win!" : `${opponent.name || "Your opponent"} wins`)}
      />
      {playerRow(me, myColor)}

      <div className="box trainerBox">
        <p className="lessonText" style={{ margin: 0 }} role="status">{status}</p>
        <p className="lessonHint" style={{ margin: "6px 0 0" }}>
          {timeControl(match.tc).label} · {match.ranked ? "Ranked" : "Casual"} · Move {fullMoves(moves.length + (result ? 0 : 1))}
          {game.ratingChange != null && <b style={{ color: "var(--cyan)" }}> · Rating {game.ratingChange >= 0 ? "+" : ""}{game.ratingChange}</b>}
        </p>
        <div className="trainerActions" style={{ minHeight: 0, marginTop: 10 }}>
          {result ? (
            <>
              {!calledOff(result) && (
                <button className="btn gold" disabled={game.rematch === "sent"} onClick={game.offerRematch}>
                  {game.rematch === "sent" ? "Waiting for them…" : game.rematch === "received" ? "Accept rematch" : "Rematch"}
                </button>
              )}
              <button className={calledOff(result) ? "btn gold" : "btn ghost"} onClick={() => { game.forget(); onExit(); }}>Back to the lobby</button>
            </>
          ) : (
            <>
              {drawOffer === "received" && (
                <>
                  <button className="btn gold" onClick={game.acceptDraw}>Accept draw</button>
                  <button className="btn ghost" onClick={game.declineDraw}>Decline</button>
                </>
              )}
              {oppGoneLong && !canAbort && <button className="btn gold" onClick={game.claimWin}>Claim the win</button>}
              {canAbort
                ? <button className="btn ghost" onClick={game.abort}>Abort</button>
                : <button className="btn ghost" onClick={game.resign}>Resign</button>}
              {!canAbort && drawOffer !== "received" && drawOffer !== "sent" && (
                <button className="btn ghost" onClick={game.offerDraw}>Offer draw</button>
              )}
            </>
          )}
        </div>
        {game.rematch === "received" && <p className="lessonHint" style={{ margin: "8px 0 0" }} role="status">{opponent.name} wants a rematch.</p>}
        {flag === "closed" && (
          <button type="button" className="pvpFlag" onClick={() => setFlag("open")}>Block or report {opponent.name}</button>
        )}
        {flag === "open" && (
          <div className="pvpFlagBox" role="group" aria-label={`Block or report ${opponent.name}`}>
            <span>You won&apos;t be matched with them again.</span>
            <button className="btn ghost" onClick={() => blockThem(null)}>Just block</button>
            <button className="btn ghost" onClick={() => blockThem("cheating")}>Report: cheating</button>
            <button className="btn ghost" onClick={() => blockThem("name")}>Report: offensive name</button>
            <button className="btn ghost" onClick={() => blockThem("stalling")}>Report: stalling or leaving</button>
            <button className="btn ghost" onClick={() => setFlag("closed")}>Cancel</button>
          </div>
        )}
        {flag === "done" && <p className="lessonHint" style={{ margin: "8px 0 0" }} role="status">Done. You won&apos;t be matched with {opponent.name} again.</p>}
      </div>
    </div>
  );
}
