/* The pieces a player has captured, with their lead in points after them: one
   row under the name, on the bot game's cards and in 1v1. The row keeps its
   height when it's empty, so a first capture never moves the board.
   `pieces`: engine piece types, biggest first (see utils/material.js).
   `white`: the captured pieces are White's. `src(type, white)`: a piece's picture. */
export default function TakenPieces({ pieces, white, lead = 0, src }) {
  return (
    <div className="cardTaken">
      <div className="tray">
        {pieces.map((t, i) => (
          <img key={i} className={"trayPc " + (white ? "wpc" : "bpc") + (t === 1 ? " pawn" : "") + (t === pieces[i - 1] ? " same" : "")}
            src={src(t, white)} alt="" draggable="false" />
        ))}
      </div>
      {lead > 0 && <span className="lead">+{lead}</span>}
    </div>
  );
}
