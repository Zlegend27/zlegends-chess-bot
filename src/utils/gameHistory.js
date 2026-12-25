import { getSupabase } from "./supabase";
import { getClientId } from "./clientId";
import { isConfigured, restGet, storedUserId, restRpc } from "./restApi";
import { currentUserId } from "./auth";
import { buildPgn } from "./pgn";

/** Best-effort game save — never throws, never blocks/disrupts gameplay.
 *  No-ops entirely if Supabase isn't configured (e.g. local dev without
 *  a .env file). */
export async function saveGame({ difficultyLabel, playerColor, moveList, result, finalEval, style, engineVersion, gameUid, rankEloAtGame, fair }) {
  const supabase = await getSupabase();
  if (!supabase) return;
  try {
    const userId = await currentUserId();
    const row = {
      client_id: getClientId(),
      ...(userId ? { user_id: userId } : {}),
      difficulty_label: difficultyLabel,
      player_color: playerColor,
      moves: moveList,
      pgn: buildPgn(moveList, result.text),
      result_text: result.text,
      result_reason: result.reason,
      winner: result.winner ?? null,
      final_eval: finalEval,
      style: style ?? null,
      engine_version: engineVersion ?? null,
      game_uid: gameUid ?? null,
      rank_elo_at_game: rankEloAtGame ?? null,
    };
    /* A Rank Bot game without Undo or Best Move: only those can reach the
       Wall of Fame. Before supabase/017_wall_of_fame.sql has run there's no
       such column, and the game is still worth saving. */
    const { error } = await supabase.from("games").insert(fair ? { ...row, fair: true } : row);
    if (error && fair) await supabase.from("games").insert(row);
  } catch {
    /* stats are a nice-to-have, not worth surfacing an error over */
  }
}

/* The three Stockfish-backed tiers (see stockfishEngine.js) have a real,
   calibrated Elo -- Casual and Master are the homemade engine with no
   true rating, so games against them can't anchor an estimate and are
   excluded. Games against the calibrated tiers are folded in with a
   standard sequential Elo update, starting from a neutral 1000. This is
   a personal estimate only (no login, no leaderboard) -- just "roughly
   what you'd be rated if these three bots were real opponents." */
const ANCHOR_ELO = { "1000 Elo": 1000, "1500 Elo": 1500, "2000 Elo": 2000 };
const START_RATING = 1000;
const K_FACTOR = 32;

/** Returns { rating, games } from this browser's own games against the
 *  calibrated tiers, or { error: true } if Supabase isn't configured or
 *  the fetch fails. { games: 0 } means no qualifying games yet. */
export async function estimateRating() {
  if (!isConfigured()) return { error: true, message: "Rating isn't set up on this deployment yet." };
  try {
    /* Abandoned games (saved for the analysis dataset with winner:null)
       must not reach the fold below -- a null winner scores 0.5 there,
       so every walked-away game would silently count as a draw.
       Explicitly ordered, too: the fold is a *sequential* Elo update, so
       the same set of games in a different order yields a different
       final rating. Postgres guarantees no ordering without an ORDER BY,
       so without this the estimate could drift between loads even though
       the player hadn't played anything. */
    const params = new URLSearchParams({
      select: "winner,player_color,difficulty_label,created_at",
      client_id: `eq.${getClientId()}`,
      result_reason: "neq.Abandoned",
      difficulty_label: `in.(${Object.keys(ANCHOR_ELO).map((l) => `"${l}"`).join(",")})`,
      order: "created_at.asc",
    });
    const data = await restRpc("my_rated_games", { client: getClientId(), labels: Object.keys(ANCHOR_ELO) })
      ?? await restGet("games", params.toString());
    let rating = START_RATING;
    for (const g of data) {
      const opponentElo = ANCHOR_ELO[g.difficulty_label];
      if (opponentElo === undefined) continue;
      const actual = g.winner === null || g.winner === undefined || g.winner === 0 ? 0.5
        : g.winner === g.player_color ? 1 : 0;
      const expected = 1 / (1 + 10 ** ((opponentElo - rating) / 400));
      rating += K_FACTOR * (actual - expected);
    }
    return { rating: Math.round(rating), games: data.length };
  } catch (e) {
    return { error: true, message: e?.message || "Couldn't load rating." };
  }
}

const GAMES_UNREACHABLE = "Couldn't reach your game history right now. Check your connection and try again.";

/** PostgREST filter for a signed-in player's games: everything on their
 *  account from any device, plus this browser's games that haven't been
 *  claimed yet. The null check matters on a shared browser, where the same
 *  client_id can also hold games claimed by someone else's account. */
export function ownGamesFilter(userId, clientId) {
  return `user_id.eq.${userId},and(client_id.eq.${clientId},user_id.is.null)`;
}

/** Most recent saved games, newest first: the player's whole account when
 *  signed in, otherwise just this browser. Each row carries the PGN so tapping one can load it straight into review mode
 *  through the same path as a pasted game. Returns { games } or
 *  { error } -- an unconfigured or unreachable backend should read as
 *  "couldn't load", not as "you haven't played any games". */
export async function fetchRecentGames(limit = 15, offset = 0) {
  if (!isConfigured()) return { error: "Game history isn't set up on this deployment yet." };
  try {
    /* Through a function once supabase/007_private_data.sql has been run
       (the table can't be read directly after that); the plain read before. */
    const viaFunction = await restRpc("my_games", { client: getClientId(), lim: limit, off: offset });
    if (viaFunction) return { games: viaFunction };
    const userId = storedUserId();
    const who = userId ? `or=(${ownGamesFilter(userId, getClientId())})` : `client_id=eq.${getClientId()}`;
    const data = await restGet(
      "games",
      `select=id,created_at,difficulty_label,player_color,winner,result_text,result_reason,pgn&pgn=not.is.null&order=created_at.desc&limit=${limit}&offset=${offset}&${who}`
    );
    return { games: data };
  } catch (e) {
    /* Raw fetch failures read as "TypeError: Failed to fetch" -- true, but
       not something to show a player. The detail stays in the console. */
    console.warn("[recent games]", e);
    return { error: GAMES_UNREACHABLE };
  }
}

/** Who a saved game was against, for "vs ...". Voice and 1v1 games are saved
 *  as "Blind 1500 Elo" and "1v1 vs Sam", which read "vs 1v1 vs Sam". */
export function opponentName(label) {
  const blind = /^Blind (.+)$/.exec(label ?? "");
  if (blind) return `${blind[1]} (No-Look Chess)`;
  const pvp = /^((?:Tactica )?1v1) vs (.+)$/.exec(label ?? "");
  return pvp ? `${pvp[2]} (${pvp[1]})` : label || "Unknown";
}

/** Turns one saved row into what the list shows. Pure, so it can be
 *  tested without a backend. Outcome is from the player's side: an
 *  abandoned game is reported as such rather than as a loss, since
 *  walking away isn't losing. */
export function summarizeGame(row) {
  const abandoned = row.result_reason === "Abandoned";
  let outcome;
  if (abandoned) outcome = "abandoned";
  else if (row.winner == null || row.winner === 0) outcome = "draw";
  else outcome = row.winner === row.player_color ? "win" : "loss";
  const when = new Date(row.created_at);
  return {
    id: row.id,
    opponent: opponentName(row.difficulty_label),
    playerColor: row.player_color === -1 ? -1 : 1,
    outcome,
    reason: row.result_reason || "",
    endedAt: when.getTime(),
    /* The year only when it isn't this one. */
    date: when.toLocaleDateString(undefined, when.getFullYear() === new Date().getFullYear() ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" }),
    pgn: row.pgn,
  };
}
