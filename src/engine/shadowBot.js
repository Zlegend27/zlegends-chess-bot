/* Picks Rank Bot's move: one Stockfish search for what's safe,
   Maia3 for what looks human, and short searches for which option this player
   is likely to answer badly. The chosen move then gets a much deeper check,
   since a move that looks fine at first can turn out to lose the lead. If Maia
   fails, the bot plays on without it. Loaded only once someone plays Rank Bot,
   so nobody else fetches any of this. */
import { createEngine, fileOf, M120TO64, M64TO120, MATE, mTo, rankOf } from "./chessEngine";
import { uciOf } from "../utils/chessMoves";
import { hangingPieces } from "../utils/gradeGame";
import { PTS } from "../utils/material";
import { MATE_EVAL } from "../utils/reviewScoring";
import {
  barFor, countShowTurn, expectedReplyLoss, hurryShow, humanMoves, humanPull, isLeadLost, isNewGame, isSwindling, isTrusted, learnFromMove, levelsFor, maySlip, mistakeFor,
  newGameState, nextPace, noteTurn, optionsFor, phaseFor, pickOpening, plainMoves, rankOptions, rankSwindles, soundOptions, steerValue, stepFor,
  swindleOptions, targetFor, thinkTimeFor,
} from "../utils/rankBotShadow";
import { isMaiaReady, maiaChances, restMaia, warmMaia } from "./maiaEngine";
import { stockfishAnalyze } from "./stockfishEngine";

export { restMaia, warmMaia };

/* Saved with every move, so results can be compared across rule changes.
   Raise it when the rules change. */
const DESIGN_VERSION = 7;

const SEARCH_NODES = 90000;
const SEARCH_LINES = 18;
const CHECK_NODES = 200000;
const CHECKED_MOVES = 2;
const TRAP_NODES = 30000;
const TRAP_LINES = 5;
const TRAP_OPTIONS = 3;
/* How many he compares when he's behind and living on traps. */
const SWINDLE_OPTIONS = 5;
/* For human moves the main search didn't list. */
const EXTRA_NODES = 40000;
/* Past this, skip the trap search for this move. */
const TRAP_TIME_LIMIT_MS = 3000;
/* How much worse than the best move a careful one may turn out on a deeper look. */
const CAREFUL_SLACK = 45;
const SWINDLE_SLACK = 100;
/* An obvious move only has to survive the deeper look roughly, and how big
   the lead was past a clear win doesn't matter. */
const PLAIN_SLACK = 200;
const PLAIN_LEVEL = 700;
/* His first moves vary, though most people would play the same one. */
const VARIED_PLIES = 4;
/* The most he gives up to avoid repeating a position. */
const REPEAT_GIVE = 150;
/* Behind by more than this, a draw is a good result. */
const REPEAT_WHEN_BEHIND = -50;
const REAL_PIECE = 3;
/* How far along a line to count material. It stops after the opponent's
   move, so a half-finished trade doesn't read as a win. */
const MATERIAL_PLIES = 8;

const reviewCp = (s) => (Math.abs(s) > MATE - 2000 ? Math.sign(s) * MATE_EVAL : s);

const at = (fen) => { const eng = createEngine(); eng.loadFen(fen); return eng; };
const pieceCount = (eng) => {
  let n = 0;
  for (let i = 0; i < 64; i++) { const p = Math.abs(eng.pieceAt(i)); if (p >= 2 && p <= 5) n++; }
  return n;
};

/** Material for `side` once the first moves of a line are played. */
function materialAfter(fen, pv, side) {
  const eng = at(fen);
  const length = pv.length < 2 ? pv.length : Math.min(MATERIAL_PLIES, pv.length - (pv.length % 2));
  for (const uci of pv.slice(0, length)) {
    const move = eng.moveFromUci(uci);
    if (!move) break;
    eng.make(move);
  }
  let total = 0;
  for (let i = 0; i < 64; i++) {
    const piece = eng.pieceAt(i);
    if (piece) total += Math.sign(piece) * side * (PTS[Math.abs(piece)] || 0);
  }
  return total;
}

const linesFrom = (res, fen) => {
  const side = at(fen).getSide();
  return res.lines.filter((l) => l.pv?.length).map((l) => ({
    uci: l.pv[0], score: reviewCp(l.score), info: l, material: materialAfter(fen, l.pv, side),
  }));
};

/** What this player would lose answering each option. A trap only counts if
 *  it would also catch them at their best, so this takes the lower of the two
 *  readings. */
async function trapValues(fen, options, levels, started, pace) {
  const traps = {};
  for (const option of options) {
    if (Date.now() - started > TRAP_TIME_LIMIT_MS) break;
    const eng = at(fen);
    eng.make(eng.moveFromUci(option.uci));
    const replies = eng.legalMoves().map(uciOf);
    if (replies.length < 2) continue;
    const after = eng.fen();
    const lines = linesFrom(await stockfishAnalyze(after, { nodes: Math.round(TRAP_NODES * pace), multiPv: TRAP_LINES }), after);
    if (!lines.length) continue;
    const asTheyPlay = await maiaChances(after, levels.elo, levels.botElo, replies);
    const atTheirBest = levels.potential === levels.elo ? asTheyPlay : await maiaChances(after, levels.potential, levels.botElo, replies);
    traps[option.uci] = Math.min(expectedReplyLoss(asTheyPlay, lines), expectedReplyLoss(atTheirBest, lines));
  }
  return traps;
}

const KING = 6;
/** How much a move is an attack, 0 to 1: a check, or a piece landing near the
 *  enemy king. */
function attackOf(fen, uci) {
  const eng = at(fen);
  const side = eng.getSide();
  const move = eng.moveFromUci(uci);
  const to = mTo(move);
  eng.make(move);
  if (eng.inCheckNow()) return 1;
  const piece = Math.abs(eng.pieceAt(M120TO64[to]));
  if (piece === KING) return 0;
  for (let i = 0; i < 64; i++) {
    if (eng.pieceAt(i) !== -side * KING) continue;
    const king = M64TO120[i];
    const away = Math.max(Math.abs(fileOf(king) - fileOf(to)), Math.abs(rankOf(king) - rankOf(to)));
    return away <= 2 ? 0.6 : away === 3 ? 0.3 : 0;
  }
  return 0;
}

/** What a person a little above the player's level would play here, ordered by how
 *  well each brings the game to `target` in a way the player will find. He
 *  passes up a mate while there's another human move, or the show never
 *  happens. Moves where `hangs(uci)` says he gives a piece away for free
 *  don't count. */
async function steerOptions(fen, lines, chances, target, bar, pull, levels, hangs, started, pace) {
  const human = humanMoves(chances, target < 0 ? "show" : "middle");
  const listed = new Set(lines.map((l) => l.uci));
  const missing = human.filter((uci) => !listed.has(uci));
  const extra = missing.length
    ? linesFrom(await stockfishAnalyze(fen, { nodes: Math.round(EXTRA_NODES * pace), multiPv: missing.length, searchMoves: missing }), fen)
    : [];
  const options = [...lines, ...extra].filter((l) => human.includes(l.uci) && l.score >= bar && l.score < MATE_EVAL && (l.uci === lines[0].uci || !hangs(l.uci)));
  if (!options.length) return { options: [lines[0]], ranked: [lines[0]], traps: {} };
  const best = lines[0].score;
  const likeliest = Math.max(...options.map((o) => chances[o.uci]));
  const attack = Object.fromEntries(options.map((o) => [o.uci, attackOf(fen, o.uci)]));
  const value = (o, reply) => steerValue(o, best, target, chances[o.uci] / likeliest, pull, reply, attack[o.uci]);
  const ranked = [...options].sort((a, b) => value(b) - value(a));
  const traps = await trapValues(fen, ranked.slice(0, TRAP_OPTIONS), { ...levels, potential: levels.elo }, started, pace);
  return { options, traps, ranked: ranked.slice(0, TRAP_OPTIONS).sort((a, b) => value(b, traps[b.uci]) - value(a, traps[a.uci])) };
}

/** The first of `ranked` that still holds the lead when searched deeper, if
 *  any, with the deeper score since that's the truer one. Also says how many
 *  failed the check. */
async function firstSound(fen, ranked, bar, pace) {
  let rejected = 0;
  for (const option of ranked.slice(0, CHECKED_MOVES)) {
    const res = await stockfishAnalyze(fen, { nodes: Math.round(CHECK_NODES * pace), multiPv: 1, searchMoves: [option.uci] });
    const score = reviewCp(res.lines[0]?.score ?? -MATE_EVAL);
    if (score >= bar) return { sound: { ...option, score }, rejected };
    rejected++;
  }
  return { sound: null, rejected };
}

/** `state` comes from newGameState and is updated in place. Returns the
 *  chosen move in UCI form, its search line and a summary for the test
 *  readout. */
export async function chooseShadowMove(fen, ply, state) {
  const started = Date.now();
  warmMaia();
  let lines = linesFrom(await stockfishAnalyze(fen, { nodes: Math.round(SEARCH_NODES * state.pace), multiPv: SEARCH_LINES }), fen);
  if (!lines.length) return null;
  const pace = state.pace;
  state.pace = nextPace(pace, Date.now() - started);
  if (isNewGame(state, ply)) Object.assign(state, newGameState(state));
  state.lastPly = ply;
  const cost = learnFromMove(state, lines[0].score, ply);
  const step = stepFor(mistakeFor(state.recent));
  const levels = levelsFor(state);
  const pieces = pieceCount(at(fen));
  const moment = noteTurn(state, lines[0].score, step, ply);
  hurryShow(state, lines[0].score, ply);
  if (phaseFor(ply, state, pieces) === "show") countShowTurn(state, lines[0].score, step);
  const phase = phaseFor(ply, state, pieces);
  const leadLost = isLeadLost(lines[0], step, phase);

  const searchMs = Date.now() - started;
  let mode = "best";
  let chances = null;
  let traps = {};
  let optionCount = 1;
  let rejected = 0;
  const hungBy = (uci) => {
    const probe = at(fen);
    probe.make(probe.moveFromUci(uci));
    return Math.max(0, ...Object.values(hangingPieces(probe)));
  };
  const hangs = (uci) => hungBy(uci) >= REAL_PIECE;
  const careful = leadLost || phase === "closing";
  /* A move back to a position he has already been in is a step toward a
     draw. Unless he's clearly worse, he plays on. */
  const leavesFen = (uci) => { const eng = at(fen); eng.make(eng.moveFromUci(uci)); return eng.fen().split(" ").slice(0, 4).join(" "); };
  const fresh = lines[0].score > REPEAT_WHEN_BEHIND ? lines.filter((l) => !state.seen.some((s) => s.ply < ply && s.left === leavesFen(l.uci))) : lines;
  if (fresh.length && fresh[0].score >= lines[0].score - REPEAT_GIVE) lines = fresh;
  let pick = lines[0];
  let options = lines;
  let ranked = lines;
  /* The lowest score the chosen move may turn out to have. */
  let bar = barFor(step, phase, lines[0].score);
  /* What each move wins for free, from what the player has left hanging. */
  const free = hangingPieces(at(fen));
  const prize = (uci) => free[M120TO64[mTo(at(fen).moveFromUci(uci))]] ?? 0;
  try {
    /* He sees the board as someone a little better than the player. */
    if (isMaiaReady()) chances = await maiaChances(fen, phase === "show" ? levels.elo : levels.potential, levels.elo, at(fen).legalMoves().map(uciOf));
    const plain = plainMoves(lines, prize, chances, { phase, slack: careful ? CAREFUL_SLACK : ply < VARIED_PLIES ? -Infinity : undefined });
    if (plain.length) {
      options = plain;
      ranked = plain;
      bar = Math.min(lines[0].score, PLAIN_LEVEL) - PLAIN_SLACK;
      mode = "plain";
    } else if (!careful && phase === "opening" && chances) {
      const human = humanMoves(chances);
      const near = optionsFor(lines, step, hangs, phase);
      options = near.filter((l) => human.includes(l.uci));
      if (!options.length) options = near.slice(0, 1);
      ranked = [pickOpening(options, chances)];
      mode = "human";
    } else if (!careful && chances) {
      const gift = (uci) => hangs(uci) && !(phase === "show" && maySlip(state, hungBy(uci), chances[uci]));
      const pull = humanPull(phase === "show" ? state.showTries : 0);
      ({ options, ranked, traps } = await steerOptions(fen, lines, chances, targetFor(step, phase, lines[0].score), bar, pull, levels, gift, started, pace));
      mode = phase === "show" ? "show" : "human";
    } else if (isSwindling(lines[0].score, phase) && isMaiaReady()) {
      options = swindleOptions(lines, hangs);
      traps = options.length > 1 ? await trapValues(fen, options.slice(0, SWINDLE_OPTIONS), levels, started, pace) : {};
      ranked = rankSwindles(options.slice(0, SWINDLE_OPTIONS), traps);
      bar = lines[0].score - SWINDLE_SLACK;
      mode = "swindle";
    } else {
      options = careful ? soundOptions(lines) : optionsFor(lines, step, hangs, phase);
      /* Without Maia: the lowest option brings a lead down, but there's none
         to bring down in the opening or when he needs the best move. */
      ranked = careful || phase === "opening" ? options : rankOptions(options, step, null);
      if (careful) bar = lines[0].score - CAREFUL_SLACK;
      mode = phase === "closing" ? "closing" : leadLost ? "best" : "human";
      if (options.length > 1 && !isMaiaReady()) {
        mode = "maia loading";
      } else if (options.length > 1) {
        chances = await maiaChances(fen, levels.botElo, levels.potential, options.map((o) => o.uci));
        const likeliest = [...options].sort((a, b) => chances[b.uci] - chances[a.uci]).slice(0, TRAP_OPTIONS);
        traps = await trapValues(fen, likeliest, levels, started, pace);
        ranked = rankOptions(options, step, chances, traps);
      }
    }
  } catch {
    chances = null;
    options = lines;
    ranked = lines;
    mode = "maia failed";
  }
  optionCount = options.length;
  if (ranked[0] !== lines[0]) {
    const check = await firstSound(fen, ranked, bar, pace);
    rejected = check.rejected;
    pick = check.sound ?? lines[0];
    if (!check.sound) mode = "best";
  }
  state.seen = [...state.seen.filter((s) => s.ply < ply), { ply, left: leavesFen(pick.uci) }];
  if (mode === "show" && pick.uci !== lines[0].uci && hangs(pick.uci)) state.slips++;
  state.expected = pick.score;
  state.expectedPly = ply;
  const topChance = chances ? Math.max(...Object.values(chances)) : null;
  return {
    uci: pick.uci, score: pick.score, info: pick.info, moment,
    thinkMs: thinkTimeFor({ ply, options: optionCount, topChance, swing: cost ?? 0 }),
    note: {
      v: DESIGN_VERSION, mode, phase, cost, uci: pick.uci, best: lines[0].uci,
      /* Where the move sat in the engine's list: 1 is its first choice. */
      rank: lines.findIndex((l) => l.uci === pick.uci) + 1,
      lead: lines[0].score, after: pick.score, material: lines[0].material, moveMaterial: pick.material,
      step: Math.round(step), mistake: Math.round(mistakeFor(state.recent)), moves: state.recent.length,
      playerElo: levels.elo, potential: levels.potential, botElo: levels.botElo, trusted: isTrusted(state),
      /* Whether Maia3 helped choose this move, and how it read the options. */
      human: chances != null, options: optionCount,
      chance: chances ? Math.round((chances[pick.uci] ?? 0) * 100) : null,
      topChance: topChance != null ? Math.round(topChance * 100) : null,
      trap: traps[pick.uci] != null ? Math.round(traps[pick.uci]) : null,
      /* How the show went: turns still owed to the player, and turning points. */
      showTurns: state.showTurns, showTries: state.showTries, moment,
      rejected, pace: Math.round(pace * 100) / 100, searchMs, totalMs: Date.now() - started,
    },
  };
}
