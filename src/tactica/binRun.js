/* The Chess Run's rules, kept apart from the 3D so they can be tested.
   A run is 32 floors across four worlds (worlds.js); each floor is a
   battle of a few puzzle phases, all played as the same colour. A world's
   first and fifth floors are story floors: the world opens, then steps up.
   Between floors, when nothing is active, the player picks one reward or
   one challenge; it lasts 3 floors or until the next story floor. */
import { FLOORS_PER_WORLD, worldOf, floorInWorld, isIntense, isWorldStart, isIntensify, isBossFloor, worldIndex } from "./worlds.js";

export const START_HEALTH = 100;
export const WRONG_MOVE_DAMAGE = 25;
export const RUSH_DAMAGE = 50, HEAVY_RUSH_DAMAGE = 75;
export const EFFECT_FLOORS = 3;
export const CURSE_CHANCE = 1 / 20;

export const REWARDS = [
  { id: "time", name: "+10 seconds", text: "Every timer gets 10 more seconds." },
  { id: "heal", name: "Heal 25%", text: "Get a quarter of your health back now." },
  { id: "shield", name: "Shield", text: "Blocks the next enemy rush completely." },
];
export const CHALLENGES = [
  { id: "fuse", name: "Short fuse", text: "Every timer is 10 seconds shorter." },
  { id: "nomap", name: "No map", text: "Phases start up close and the map is locked." },
  { id: "hard", name: "Harder puzzles", text: "Puzzles are about 200 rating points harder." },
  { id: "heavy", name: "Heavy rush", text: "Enemy rushes deal 75% instead of 50%." },
];

/** Phases (puzzles) in a floor's battle: each world sets a count for its
 *  floors before it steps up and after. A boss's rounds are its phases. */
export function phasesForFloor(floor) {
  if (isBossFloor(floor)) return worldOf(floor).rounds;
  return worldOf(floor).phases[isIntense(floor) ? 1 : 0];
}

/** The longest puzzle (in plies, both sides' moves) a floor uses: the
 *  warm-up floors keep to one or two moves of yours, the rest of the bin
 *  and the icy lake's first half to three, after that anything goes. A round
 *  of the first boss takes four at most, of the second five. */
export function maxPliesFor(floor) {
  const world = worldIndex(floor);
  if (isBossFloor(floor)) return [7, 9][world] ?? Infinity;
  if (world === 0) return floorInWorld(floor) <= 3 ? 3 : 5;
  if (world === 1 && !isIntense(floor)) return 5;
  return Infinity;
}

/** The shortest puzzle a floor wants: each round of a boss takes at least
 *  three of your moves, and his last one four, when the pool has them. */
export const BOSS_MIN_PLIES = 5, BOSS_LAST_PLIES = 7;
export const minPliesFor = (floor, phase = 0) => (!isBossFloor(floor) ? 0 : phase === phasesForFloor(floor) - 1 ? BOSS_LAST_PLIES : BOSS_MIN_PLIES);

/** A world's first floor (it opens) and fifth (it steps up). Any reward or
 *  challenge ends there. */
export const isStoryFloor = (floor) => isWorldStart(floor) || isIntensify(floor);

/** What a wrong move costs on a floor, in health. */
export const wrongMoveDamage = (floor) => worldOf(floor).wrongMoveDamage;

/** How many moves the player makes in a puzzle (the solution alternates the
 *  player's moves and the opponent's replies, starting with the player). */
export function playerMoves(puzzle) {
  return Math.ceil(puzzle.moves.length / 2);
}

/* A run's first floors give more time, while the controls are still new. */
const GENTLE_SECONDS = { 1: 25, 2: 15, 3: 10, 4: 5 };

/** How many times a world has shortened the clock by this floor: once every
 *  two floors, and not at all for its boss. */
export const clockSteps = (floor) => (isBossFloor(floor) ? 0 : Math.floor((floorInWorld(floor) - 1) / 2));
/** Whether the clock is shorter than on the floor before. */
export const clockTightens = (floor) => floor > 1 && clockSteps(floor) > clockSteps(floor - 1);

/** The phase timer in seconds: the floor's world sets the base and what
 *  each extra move adds (30 and 10 in the first two worlds, 25 and 8 after),
 *  a little less every two floors until the boss (clockSteps), with more on
 *  a run's first floors, adjusted by the active reward or
 *  challenge. */
export function timerSeconds(puzzle, effect, floor = 1) {
  const world = worldOf(floor);
  let s = world.baseSeconds - world.tighter * clockSteps(floor) + world.secondsPerMove * (playerMoves(puzzle) - 1);
  s += GENTLE_SECONDS[floor] ?? 0;
  if (effect?.id === "time") s += 10;
  if (effect?.id === "fuse") s -= 10;
  return Math.max(10, s);
}

/* Target ratings: each world climbs evenly from its own low to its own
   high over the seven floors before its boss, so a new world is a step up,
   not one more notch. A boss starts 50 above his world's high and each of
   his rounds is harder still, so he is the hardest thing in his world and
   the next one opens a little easier than he ended. Each puzzle within a
   floor is a little harder too. Never above 2400, so the pool doesn't run dry. */
const RATING_CAP = 2400, BOSS_EXTRA = 50, HARDER_PHASE = 20, HARDER_ROUND = 40;
export function ratingFor(floor, phase, effect) {
  const [low, high] = worldOf(floor).rating;
  const base = isBossFloor(floor) ? high + BOSS_EXTRA : low + ((high - low) * (floorInWorld(floor) - 1)) / (FLOORS_PER_WORLD - 2);
  return Math.min(RATING_CAP, Math.round(base) + phase * (isBossFloor(floor) ? HARDER_ROUND : HARDER_PHASE)) + (effect?.id === "hard" ? 200 : 0);
}

/* How many puzzle ids the run remembers across runs, so new runs show new
   puzzles first. */
export const SEEN_MEMORY = 400;

/** What an enemy rush costs. Floor 1 forgives half of it. */
export const rushDamage = (effect, floor = 2) => (effect?.id === "heavy" ? HEAVY_RUSH_DAMAGE : floor === 1 ? RUSH_DAMAGE / 2 : RUSH_DAMAGE);

/* A puzzle from the big pool is light until it's chosen (puzzlePool.js): it
   carries its side and length itself. A full one has a position and moves. */
const sideOf = (puzzle) => puzzle.side ?? (puzzle.fen.split(" ")[1] === "b" ? -1 : 1);
const pliesOf = (puzzle) => puzzle.plies ?? puzzle.moves.length;

/** A puzzle near `rating`, for the given side if one is set (a floor's
 *  battle is all one colour), no longer than `maxPlies` and, if the pool
 *  allows, no shorter than `minPlies`. Never one already
 *  used this run (`used`). Among the rest it prefers one you haven't seen
 *  in recent runs (`seen`, oldest first); if every candidate has been seen,
 *  the one seen longest ago. Widens the rating band, then drops the length
 *  limit, if the pool runs dry. */
export function pickPuzzle(puzzles, rating, used, side = null, random = Math.random, { seen = [], maxPlies = Infinity, minPlies = 0 } = {}) {
  const seenAt = new Map(seen.map((id, i) => [id, i]));
  const choose = (pool) => {
    const fresh = pool.filter((p) => !seenAt.has(p.id));
    if (fresh.length) return fresh[Math.floor(random() * fresh.length)];
    return pool.reduce((a, b) => (seenAt.get(b.id) < seenAt.get(a.id) ? b : a));
  };
  /* A long puzzle is worth looking a little further in rating for, but not
     at any rating: after two widenings the length asked for comes down. */
  for (const least of minPlies > 0 ? [minPlies, minPlies - 2, 0] : [0]) {
    for (const limit of maxPlies === Infinity ? [Infinity] : [maxPlies, Infinity]) {
      for (let widen = 1.5; widen <= (least > 0 ? 3 : 16); widen *= 2) {
        const pool = puzzles.filter((p) => !used.has(p.id) && (side == null || sideOf(p) === side)
          && pliesOf(p) <= limit && pliesOf(p) >= least && Math.abs(p.rating - rating) <= 100 * widen);
        if (pool.length) return choose(pool);
      }
    }
  }
  const any = puzzles.filter((p) => side == null || sideOf(p) === side);
  return any[Math.floor(random() * any.length)];
}

/** The run's memory of seen puzzles with `ids` added, newest last, trimmed
 *  to SEEN_MEMORY. */
export function rememberSeen(seen, ids) {
  const next = [...seen.filter((id) => !ids.includes(id)), ...ids];
  return next.slice(Math.max(0, next.length - SEEN_MEMORY));
}

/** Bonus Escape floors come after clearing a world's third and sixth
 *  floors (3, 6, 11, 14...). They don't count as floors. */
export const isBonusAfter = (floor) => floorInWorld(floor) === 3 || floorInWorld(floor) === 6;

/** How many floors an effect picked after `floor` lasts: 3, or fewer if a
 *  story floor comes first (it ends there). */
export function effectFloors(floor) {
  let n = 0;
  for (let f = floor + 1; f <= floor + EFFECT_FLOORS; f++) {
    if (isStoryFloor(f)) break;
    n++;
  }
  return n;
}

/** Two rewards and two challenges to choose from. In hard mode there are
 *  no rewards: one of the challenges has to be taken. */
export function offer(random = Math.random, hard = false, resting = false) {
  const pick = (list) => [...list].sort(() => random() - 0.5).slice(0, 2);
  const rewards = resting ? REWARDS.filter((r) => !PROTECTION.includes(r.id)) : REWARDS;
  return { rewards: hard ? [] : pick(rewards), challenges: pick(CHALLENGES) };
}

/** How much harder every puzzle is in hard mode, in rating points. */
export const HARD_MODE_RATING = 200;

/* Heal and Shield keep you alive, so only one of them can be had at a time:
   after taking either, neither is offered again for the floors an effect
   lasts, even once the heal is taken or the shield is used up. The other
   picks carry on. */
export const PROTECTION = ["heal", "shield"];

/** Applies the player's pick. A reward has a 1 in 20 chance of being cursed:
 *  it melts away and a random challenge (not chosen, so no double score)
 *  takes its place. Returns { effect, cursed, heal }. */
export function choose(option, kind, floor, random = Math.random, hard = false) {
  const floors = effectFloors(floor);
  if (kind === "reward" && random() < CURSE_CHANCE) {
    const challenge = CHALLENGES[Math.floor(random() * CHALLENGES.length)];
    return { effect: { ...challenge, kind: "challenge", chosen: false, floorsLeft: floors }, cursed: true, lost: option, heal: 0 };
  }
  return {
    /* A heal is over as soon as it's taken, so the next pick isn't blocked.
       In hard mode a challenge is forced, so it scores no double. */
    effect: option.id === "heal" ? null : { ...option, kind, chosen: kind === "challenge" && !hard, floorsLeft: floors },
    cursed: false,
    heal: option.id === "heal" ? 25 : 0,
    /* No Heal or Shield is offered until this floor has been cleared. */
    restUntil: PROTECTION.includes(option.id) ? floor + floors : 0,
  };
}

/** Score for clearing a floor: 1, or 2 under a challenge taken on purpose. */
export function floorScore(effect) {
  return effect?.kind === "challenge" && effect.chosen ? 2 : 1;
}
