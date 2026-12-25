/* ================================================================
   The database's side of a 1v1 game (supabase/019_fair_1v1.sql). It keeps
   the moves and the clocks and gives each game one result, so both
   players end with the same one even if one of them dropped out and the
   other has already left.

   Moves still go straight from browser to browser, which is quicker; each
   player also records their own here. Once both players have joined, only
   the database ends the game (usePvpMatch). Before that, or on a site
   whose database doesn't have the file yet, or against someone still on an
   older copy of the site, the two browsers settle it as they always did.
   ================================================================ */
import { createEngine } from "../engine/chessEngine";
import { moveBySan } from "../utils/chessMoves";
import { gameResult } from "../utils/gameResult";

const BOARD_ENDINGS = ["Checkmate", "Stalemate", "Fifty-move rule", "Threefold repetition", "Insufficient material"];
const isPrefix = (short, long) => short.length <= long.length && short.every((m, i) => m === long[i]);
const toMove = (moves) => (moves.length % 2 === 0 ? 1 : -1);

/** Asks the database. Answers { state } (null: this game isn't there, or
 *  the players don't agree on it), { missing: true } when the database
 *  doesn't have these functions, or { down: true } when it can't be reached. */
export async function askReferee(supabase, fn, args) {
  try {
    const { data, error } = await supabase.rpc(fn, args);
    if (!error) return { state: data && Array.isArray(data.moves) ? data : null };
    return error.code === "PGRST202" ? { missing: true } : { down: true };
  } catch { return { down: true }; }
}

/** What to tell the database next, given its last answer and my board:
 *  a move of mine it hasn't got, a checkmate against me, what I pressed
 *  (`intent`), or just a look. */
export function nextStep({ state, moves, myColor, over = null, intent = null, spent = {} }) {
  const known = state.moves;
  if (known.length < moves.length && toMove(known) === myColor && isPrefix(known, moves)) {
    const ply = known.length;
    return { fn: "pvp_move", args: { ply, san: moves[ply], spent: Math.max(0, Math.round(spent[ply] ?? 0)), ending: over && ply === moves.length - 1 ? over.reason : null } };
  }
  if (over?.winner === -myColor) return { fn: "pvp_act", args: { act: "mated" } };
  if (intent) return { fn: "pvp_act", intent, args: { act: intent, ply: moves.length } };
  return { fn: "pvp_act", args: { act: "look" } };
}

/** What the database's answer means for my board: { adopt } its moves when
 *  mine are behind or different, { result } when the game is over, and
 *  { dispute: true } when the other player recorded something that isn't
 *  chess: an illegal move, or an ending that isn't on the board. */
export function readAnswer(state, { moves, myColor }) {
  const theirsLast = state.moves.length > 0 && toMove(state.moves) === myColor;
  const eng = createEngine();
  const legal = state.moves.every((san) => {
    const mv = moveBySan(eng, san);
    if (mv === undefined) return false;
    eng.make(mv);
    return true;
  });
  const out = {};
  if (!legal) return theirsLast && !state.reason ? { dispute: true } : state.reason ? { result: { winner: state.winner, reason: state.reason }, dispute: theirsLast && state.winner !== myColor && BOARD_ENDINGS.includes(state.reason) } : out;
  if (!isPrefix(state.moves, moves)) out.adopt = state.moves;
  if (state.reason) {
    out.result = { winner: state.winner, reason: state.reason };
    /* A win for me stands: they may have owned up to a checkmate whose move
       I haven't managed to record yet. */
    if (theirsLast && state.winner !== myColor && BOARD_ENDINGS.includes(state.reason)) {
      const real = gameResult(eng);
      out.dispute = real?.reason !== state.reason || (real.winner ?? 0) !== state.winner;
    }
  }
  return out;
}

/** When my clock display should say this turn began. The database's time
 *  only takes over when the two are further apart than the slack a move is
 *  given to arrive. Null stays null: my clock is waiting for their move to
 *  play out on my board. */
export function turnBegan(mine, age, slack, now = Date.now()) {
  if (age == null) return mine;
  if (mine == null) return age < slack ? null : now - age;
  return Math.abs(now - age - mine) > slack ? now - age : mine;
}
