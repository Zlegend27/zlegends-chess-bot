/* The rules behind the one-step-ahead Rank Bot. Instead of guessing a rating
   and playing at it, the bot searches at full strength and stays one of this
   player's typical mistakes ahead in position, and at least even in material.
   Below that it stops being human and plays the engine's best moves until
   it's back in front. Mid-game (design 5) he puts on a show: he makes the
   mistakes a person makes until the player is clearly winning, lets them
   enjoy it, then takes it back with traps (design 6). Design 7: whatever the
   phase, he takes what's free and answers the obvious the way a person does,
   and he likes to attack. The numbers come from 1,500 real games and
   from simulated games in scripts/review-lab (rankbot-maia-sim.mjs). */
import { MATE_EVAL } from "./reviewScoring.js";

const START_MISTAKE = 38;
const MAX_COUNTED_MISTAKE = 300;
/* Moves remembered, across games, and how many it takes to trust them. */
const MEMORY = 80;
/* Below this many, the estimate leans on the starting guess. */
const SETTLED_MOVES = 16;
/* Enough moves to span a couple of games, before a rating or a best level
   rests on them. */
const TRUSTED_MOVES = 40;
/* Once a game is decided, moves say little about skill, so they aren't
   counted. */
const DECIDED_CP = 400;
/* The worst of those moves are left out, so one blunder doesn't read as a
   collapse in skill. */
const KEPT_SHARE = 0.9;
const MIN_STEP = 25;
const MAX_STEP = 200;
const STEP_PER_MISTAKE = 1.5;
/* Design 3 (2026-11-15), from 841 live moves in 32 games: 72% of his moves
   were the engine's first choice (85% in the first ten moves), his lead was
   300+ on 40% of moves instead of about one step, and players won 0 of 32.
   So he now plays a human opening, hands back more of a big lead per move,
   and starts closing the game out later. */
const MIN_GIVE_BACK = 120;
const GIVE_BACK_SHARE = 0.7;
const CLOSE_PLY_MIN = 76;
const CLOSE_PLY_MAX = 100;
/* The opening: nobody is a step ahead on move five, and demanding it made
   him play the engine's first choice every move. For these plies the bar is
   "about level", and he picks the most human of the moves near the best. */
const OPENING_PLIES = 20;
const OPENING_FLOOR = -80;
const OPENING_GIVE = 70;
/* Design 5, the show (2026-12-23). The ragebait moment is a player who was
   winning and still lost. Design 4 only allowed a lead: it lowered his bar
   and waited, but by move 15 he was usually so far ahead that nothing he was
   willing to play gave it back. The player was 1.5 pawns up in 3% of 120
   simulated games, and never by more than 0.8 in real ones. So now he works
   toward the player's lead. From around move 9 he picks, out of the moves a
   person of the player's own level would play, the ones that hand the game
   over. Once the player has been ahead for a few turns, he takes it back. */
const SHOW_PLY_MIN = 12;
const SHOW_PLY_MAX = 20;
const SHOW_TURNS_MIN = 3;
const SHOW_TURNS_MAX = 6;
/* The lead the player is given, in steps: enough to feel won, and smaller
   for a strong player, who would really win from it. Design 6 (2026-12-25)
   lowered it from 6 steps and at most 5 pawns: in a real game he gave a bishop
   and a knight, then kept giving until his queen was gone, and never got back. */
const SHOW_DEPTH = 4;
const SHOW_MIN_CP = 200;
const SHOW_MAX_CP = 300;
/* The show counts as reached at this share of that lead. */
const SHOW_REACHED = 0.75;
/* He may land a little past the target, never far past it. */
const SHOW_SLACK = 1.15;
/* Once the player has the lead, the most he gives up on any one move. */
const HOLD_GIVE = 40;
/* Behind by this much outside the show, he stops waiting for a mistake and
   sets traps. A trap may cost this much against the engine's best move. */
const SWINDLE_CP = -50;
const SWINDLE_GIVE = 70;
/* A show that hasn't worked gets this many plies past his usual closing move. */
const SHOW_OVERTIME = 20;
/* Turns of trying before he cares as much about the lead as he ever will. */
const SHOW_URGENT_AFTER = 4;
/* A move counts as human if people play it this often here, and not far less
   often than the move most of them would play. */
const HUMAN_CHANCE = 0.06;
const HUMAN_SHARE = 0.15;
/* Design 7 (2026-12-26). Players said he plays like an engine and then ignores
   a free queen. The logs agreed: to bring a big lead down he passed up a free
   queen for three moves running, choosing 5% moves where 58% of people take
   it. In simulated games against a newcomer it was 3.5 times a game. So: a free queen
   or rook is always taken, a free piece whenever people would notice it, and
   when nearly everyone would play one move, so does he. He gives a lead back
   only with mistakes a person makes, and never more than this at once. */
const BIG_PRIZE = 5;
const PRIZE = 3;
const NOTICED = 0.15;
/* Taking it may be this much worse than the best move, so he doesn't grab a
   poisoned piece. */
const TAKE_SLACK = 120;
const OBVIOUS_MOVE = 0.55;
const OBVIOUS_SLACK = 150;
const MATE_NOTICED = 0.2;
/* Past this, winning is winning: a queen for free beats finding a mate. */
const WON_CP = 700;
const MOST_GIVEN = 220;
/* In the show it takes a real mistake, up to about a rook. */
const MOST_GIVEN_SHOW = 550;
/* He may leave a piece hanging in the show, the way people do, but only this
   many a game, never a queen, and only where people really would. */
const SLIPS = 4;
const SLIP_CHANCE = 0.06;
const SLIP_MOST = 5;
/* Mistakes come more easily in the show too: rarer moves count, and he has to
   be surer before a move is too obvious to miss. */
const SHOW_HUMAN_SHARE = 0.1;
const SHOW_OBVIOUS_MOVE = 0.65;
/* A player this far behind early on gets their show at once, or the game is
   over before it starts. */
const EARLY_SHOW_CP = 250;
const EARLY_SHOW_PLY = 8;
/* How much he likes a move for being an attack: a check, or a piece brought
   near their king. */
const ATTACK_PULL = 0.35;
/* How much the most human move is preferred, calm and urgent. Lower means
   less. */
const HUMAN_PULL = 0.5;
const URGENT_PULL = 0.2;
/* What a move is worth to him when it doesn't move the lead at all. */
const STILL_VALUE = 0.12;
/* When he needs good moves (behind, or finishing a game), he picks the most
   human and awkward of the ones this close to the best. */
const SOUND_GIVE = 25;
/* A jump back of more plies than this isn't a takeback but another game. */
const TAKEBACK_PLIES = 12;
/* His thinking time. People answer the obvious at once and stop to think
   when there's a real choice, or when the game has just turned. A steady
   beat is one of the things that gives a bot away. */
const OPENING_THINK = [500, 1300];
const OBVIOUS_THINK = [450, 1000];
const CHOICE_THINK = [900, 2600];
const SHOCK_THINK = 900;
const MAX_THINK_MS = 3500;
const OBVIOUS_CHANCE = 0.7;
const SHOCK_CP = 150;
const ENDGAME_PIECES = 6;
const TRAP_WEIGHT = 1;
const SLOW_SEARCH_MS = 2500;
const QUICK_SEARCH_MS = 1200;
const MIN_PACE = 0.3;

/* That average mistake against rating, from 1,500 real games. */
const MISTAKE_TO_ELO = [[53.4, 470], [38.5, 985], [31.2, 1370], [28.6, 1795], [21.8, 2215], [20.8, 2735]];
/* A player can always play above their recent form, so predictions aim
   higher than the estimate. */
const POTENTIAL_MARGIN = 200;
/* The bot plays as someone slightly better than that. */
const BOT_ELO_EDGE = 100;

const between = (random, min, max) => min + Math.floor(random() * (max - min));

export const newGameState = ({ recent = [], peakElo = 0, pace = 1 } = {}, random = Math.random) => ({
  recent,
  peakElo,
  pace,
  expected: null,
  expectedPly: null,
  lastPly: 0,
  closePly: between(random, CLOSE_PLY_MIN, CLOSE_PLY_MAX),
  showPly: between(random, SHOW_PLY_MIN, SHOW_PLY_MAX),
  /* Turns the player still gets to be ahead for. The show is over at 0. */
  showTurns: between(random, SHOW_TURNS_MIN, SHOW_TURNS_MAX),
  /* Turns he has been trying to hand the lead over. */
  showTries: 0,
  /* The player's best lead this game and the move it came on, and which of
     the two turning points he has already remarked on. */
  peak: { lead: 0, move: 0 },
  said: { ahead: false, turned: false },
  /* Pieces he has left hanging this game. */
  slips: 0,
  /* Positions he has already left behind, so he doesn't repeat a won game
     into a draw. */
  seen: [],
});

/** The player's average mistake, leaving out their worst moves. Early on,
 *  most of it is the starting guess. */
export function mistakeFor(recent) {
  const known = [...recent, ...new Array(Math.max(0, SETTLED_MOVES - recent.length)).fill(START_MISTAKE)];
  const sorted = known.sort((a, b) => a - b).slice(0, Math.ceil(known.length * KEPT_SHARE));
  return sorted.reduce((a, b) => a + b, 0) / sorted.length;
}

export function eloFor(mistake) {
  const table = MISTAKE_TO_ELO;
  if (mistake >= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [m1, e1] = table[i - 1];
    const [m2, e2] = table[i];
    if (mistake >= m2) return Math.round(e1 + ((m1 - mistake) / (m1 - m2)) * (e2 - e1));
  }
  return table[table.length - 1][1];
}

/** Notes what the player's last move cost, measured from the bot's own search:
 *  the lead it expected after moving, against the lead it finds now. Takebacks
 *  change the ply, so they measure nothing. Returns the cost, or null if
 *  this move didn't count. */
export function learnFromMove(state, best, ply) {
  if (state.expected == null || state.expectedPly !== ply - 2 || Math.abs(state.expected) >= DECIDED_CP) return null;
  const cost = Math.min(MAX_COUNTED_MISTAKE, Math.max(0, best - state.expected));
  state.recent = [...state.recent, cost].slice(-MEMORY);
  if (state.recent.length >= TRUSTED_MOVES) state.peakElo = Math.max(state.peakElo, eloFor(mistakeFor(state.recent)));
  return cost;
}

/** Whether `ply` belongs to another game than the last move he made. Taking
 *  moves back doesn't start one, or each takeback would earn a fresh show. */
export const isNewGame = (state, ply) => ply < state.lastPly && (ply <= 1 || state.lastPly - ply > TAKEBACK_PLIES);

/** Follows who is winning, from his score `best`. Returns "ahead" the first
 *  time the player is clearly winning, "turned" the first time he has won it
 *  back after that, and null the rest of the time. */
export function noteTurn(state, best, step, ply) {
  if (-best > state.peak.lead) state.peak = { lead: -best, move: Math.floor(ply / 2) + 1 };
  if (!state.said.ahead && isShowReached(best, step)) {
    state.said = { ahead: true, turned: false };
    return "ahead";
  }
  if (state.said.ahead && !state.said.turned && best >= step) {
    state.said = { ahead: true, turned: true };
    return "turned";
  }
  return null;
}

/** The move the player was winning by most on, or null if they never clearly
 *  were. */
export const lostLeadMove = (state) => (state?.said.ahead ? state.peak.move : null);

/** How long he should seem to think, in ms. `topChance` is how sure a person
 *  would be of the move here (0 to 1), `swing` how far the player's last move
 *  changed the game. */
export function thinkTimeFor({ ply, options, topChance, swing }, random = Math.random) {
  const within = ([min, max], share) => min + (max - min) * share;
  if (isOpening(ply)) return Math.round(within(OPENING_THINK, random()));
  const shock = swing >= SHOCK_CP ? SHOCK_THINK * random() : 0;
  if (options <= 1 || topChance >= OBVIOUS_CHANCE) return Math.round(within(OBVIOUS_THINK, random()) + shock);
  const doubt = 1 - (topChance ?? 0.5);
  return Math.round(Math.min(MAX_THINK_MS, within(CHOICE_THINK, random() * (0.4 + 0.6 * doubt)) + shock));
}

export const isTrusted = (state) => state.recent.length >= TRUSTED_MOVES;

export const stepFor = (mistake) => Math.max(MIN_STEP, Math.min(MAX_STEP, mistake * STEP_PER_MISTAKE));

/** The ratings the bot plans around: what this player has shown, and what
 *  they might still play like. */
export function levelsFor(state) {
  const elo = eloFor(mistakeFor(state.recent));
  const potential = Math.max(elo, state.peakElo) + POTENTIAL_MARGIN;
  return { elo, potential, botElo: potential + BOT_ELO_EDGE };
}

/** How much of the full search to run next, so a slow phone still gets a
 *  reply in reasonable time. It backs off after a slow search and recovers
 *  after a quick one. */
export function nextPace(pace, searchMs) {
  if (searchMs > SLOW_SEARCH_MS) return Math.max(MIN_PACE, pace * 0.7);
  if (searchMs < QUICK_SEARCH_MS) return Math.min(1, pace * 1.2);
  return pace;
}

export const isClosing = (ply, closePly, pieces) => ply >= closePly || pieces <= ENDGAME_PIECES;

const isOpening = (ply) => ply < OPENING_PLIES;

/** The lead the show gives this player, in centipawns. */
export const showLead = (step) => Math.max(SHOW_MIN_CP, Math.min(SHOW_MAX_CP, SHOW_DEPTH * step));

/** Where the game is for his rules: "opening", "show" (the player is meant to
 *  get ahead), "middle" (he keeps a step ahead, or wins it back) or
 *  "closing". */
export function phaseFor(ply, state, pieces) {
  const showOn = state.showTurns > 0;
  if (isClosing(ply, state.closePly + (showOn ? SHOW_OVERTIME : 0), pieces)) return "closing";
  if (ply >= state.showPly) return showOn ? "show" : "middle";
  return isOpening(ply) ? "opening" : "middle";
}

/** Starts the show early for a player who is already losing badly. */
export function hurryShow(state, best, ply) {
  if (best >= EARLY_SHOW_CP && ply >= EARLY_SHOW_PLY) state.showPly = Math.min(state.showPly, ply);
}

/** Notes how the show is going: a turn the player spent clearly ahead, or
 *  another one spent trying to get them there. */
export function countShowTurn(state, best, step) {
  if (isShowReached(best, step)) state.showTurns--;
  else state.showTries++;
}

/** Whether the player already has the lead the show is meant to give them. */
const isShowReached = (best, step) => best <= -SHOW_REACHED * showLead(step);

/** The score he steers toward, from his side: level in the opening, a step
 *  ahead in the middle, and the player's lead in the show. */
export function targetFor(step, phase, best = null) {
  const target = phase === "show" ? -showLead(step) : phase === "opening" ? 0 : step;
  return best == null ? target : Math.max(target, best - (phase === "show" ? MOST_GIVEN_SHOW : MOST_GIVEN));
}

/** The lead he has to keep: a step, about level in the opening, or in the
 *  show as far behind as the player's lead is meant to go. Once the player has
 *  that lead (`best`), he holds the game there instead of giving more. */
export function barFor(step, phase = "middle", best = null) {
  if (phase === "opening") return OPENING_FLOOR;
  if (phase === "show") {
    const deepest = -SHOW_SLACK * showLead(step);
    if (best != null && !isShowReached(best, step)) return Math.max(deepest, best - MOST_GIVEN_SHOW);
    return best != null && isShowReached(best, step) ? Math.max(deepest, best - HOLD_GIVE) : deepest;
  }
  return best == null ? step : Math.max(step, best - MOST_GIVEN);
}

/** Behind his bar in position or (outside the show) in material, even after
 *  the engine's best line. */
export const isLeadLost = (best, step, phase = "middle") => best.score < barFor(step, phase) || (phase !== "show" && best.material < 0);

/** The good moves, for when he can't afford a loose one: close to the best,
 *  and no worse in material. A mate is always played. */
export function soundOptions(lines) {
  const best = lines[0];
  if (best.score >= MATE_EVAL) return [best];
  return lines.filter((l) => l.score >= best.score - SOUND_GIVE && l.material >= Math.min(0, best.material));
}

/** Whether he's far enough behind to play for tricks. */
export const isSwindling = (best, phase) => phase !== "show" && best <= SWINDLE_CP;

/** The moves worth trying when he's behind: near the best, and not leaving a
 *  piece for free unless that is the best move. */
export const swindleOptions = (lines, hangs) =>
  lines.filter((l, i) => i === 0 || (l.score >= lines[0].score - SWINDLE_GIVE && !hangs(l.uci)));

/** Those moves by where the game should stand after the player's reply:
 *  `traps` is what they're expected to lose answering each one. */
export const rankSwindles = (options, traps) =>
  [...options].sort((a, b) => (b.score + (traps[b.uci] ?? 0)) - (a.score + (traps[a.uci] ?? 0)));

/** Whether he may leave `hung` points hanging with a move people play this
 *  often here. */
export const maySlip = (state, hung, chance) => state.slips < SLIPS && hung <= SLIP_MOST && chance >= SLIP_CHANCE;

/** Which of `chances` ({ uci: chance }) a person would really play here. */
export const humanMoves = (chances, phase) => {
  const top = Math.max(...Object.values(chances));
  const least = Math.min(top, Math.max(HUMAN_CHANCE, (phase === "show" ? SHOW_HUMAN_SHARE : HUMAN_SHARE) * top));
  return Object.keys(chances).filter((uci) => chances[uci] >= least);
};

/** How strongly he prefers the most human move. It fades while a show isn't
 *  working, so he settles for a rarer mistake. */
export const humanPull = (showTries) => HUMAN_PULL - (HUMAN_PULL - URGENT_PULL) * Math.min(1, showTries / SHOW_URGENT_AFTER);

/** How much he wants to play a move: how human it is (`share`, against the
 *  most likely move), and how far it brings the game toward `target`. `reply`
 *  is what the player is expected to lose answering, since a gift they won't
 *  spot gives nothing. */
export function steerValue(option, best, target, share, pull, reply = 0, attack = 0) {
  const lands = Math.max(target, option.score + reply);
  const progress = best <= target ? 0 : Math.max(0, best - lands) / (best - target);
  return share ** pull * (STILL_VALUE + progress + ATTACK_PULL * attack);
}

/** The moves a person wouldn't think twice about, best first, or [] when
 *  there's a real choice: a mate they'd see, a free piece, or the one move
 *  nearly everyone plays. `prize(uci)` is what a move wins for free, in points,
 *  `chances` Maia's { uci: chance } (null before it's loaded). `slack` is how
 *  far below the best an obvious move may be. */
export function plainMoves(lines, prize, chances, { slack = OBVIOUS_SLACK, phase } = {}) {
  const best = lines[0];
  const seen = (l) => chances?.[l.uci] ?? 0;
  if (best.score >= MATE_EVAL && (!chances || seen(best) >= MATE_NOTICED)) return [best];
  const level = Math.min(best.score, WON_CP);
  const takes = lines.filter((l) => l.score >= level - TAKE_SLACK && prize(l.uci) >= PRIZE);
  const most = Math.max(0, ...takes.map((l) => prize(l.uci)));
  const top = takes.filter((l) => prize(l.uci) >= most - 1).sort((a, b) => seen(b) - seen(a));
  if (most >= BIG_PRIZE || (most >= PRIZE && (!chances || top.reduce((sum, l) => sum + seen(l), 0) >= NOTICED))) return top;
  return lines.filter((l) => seen(l) >= (phase === "show" ? SHOW_OBVIOUS_MOVE : OBVIOUS_MOVE) && l.score >= level - slack);
}

/** One of the opening `options`, the way people choose: mostly the popular
 *  moves, not the same one every game. */
export function pickOpening(options, chances, random = Math.random) {
  let r = random() * options.reduce((sum, o) => sum + chances[o.uci], 0);
  return options.find((o) => (r -= chances[o.uci]) <= 0) ?? options[0];
}

/** The moves worth choosing between, out of `lines` ({ uci, score, material },
 *  best first). With the lead lost, only the engine's move. Otherwise anything
 *  that keeps him a step ahead and at least even in material, leaving only
 *  moves near the bottom of that range, so a big lead comes down. It comes
 *  down in part per move, so no one move looks like a gift. `hangs(uci)` rules
 *  out moves that leave a whole piece for free. */
export function optionsFor(lines, step, hangs, phase = "middle") {
  const best = lines[0];
  if (best.score >= MATE_EVAL || isLeadLost(best, step, phase)) return [best];
  if (phase === "opening") {
    /* Any sound move close to the best one, best first: the most human of
       them gets played, not the weakest. */
    const floor = Math.max(OPENING_FLOOR, best.score - OPENING_GIVE);
    return lines.filter((l, i) => i === 0 || (l.score >= floor && l.material >= 0 && !hangs(l.uci)));
  }
  const bar = barFor(step, phase);
  const floor = Math.max(bar, best.score - Math.min(MOST_GIVEN, Math.max(MIN_GIVE_BACK, GIVE_BACK_SHARE * (best.score - bar))));
  const safe = lines.filter((l, i) => i === 0 || (l.score >= floor && l.material >= 0 && !hangs(l.uci)));
  const lowest = safe[safe.length - 1].score;
  const reach = Math.max(30, step / 2);
  return safe.filter((l) => l.score <= lowest + reach);
}

/** Options from most to least wanted: the most human, with a boost for ones
 *  this player is likely to answer badly. `chances` is Maia's { uci: chance },
 *  `traps` the cp the player is expected to lose replying. Without Maia, the
 *  lowest option first still brings the lead down. */
export function rankOptions(options, step, chances, traps = {}) {
  if (!chances) return [...options].reverse();
  const likeliest = Math.max(...options.map((o) => chances[o.uci] ?? 0)) || 1;
  const value = (o) => (chances[o.uci] ?? 0) / likeliest + TRAP_WEIGHT * Math.min(1, (traps[o.uci] ?? 0) / (2 * step));
  return [...options].sort((a, b) => value(b) - value(a));
}

/** The cp a player is expected to give up replying, given Maia's chances and
 *  the engine's reply `lines`, best first. A reply outside the lines counts
 *  as being as bad as the worst one listed. */
export function expectedReplyLoss(chances, lines) {
  const best = lines[0].score;
  const worst = lines[lines.length - 1].score;
  const scores = Object.fromEntries(lines.map((l) => [l.uci, l.score]));
  return Object.entries(chances).reduce((sum, [uci, chance]) => sum + chance * (best - (scores[uci] ?? worst)), 0);
}
