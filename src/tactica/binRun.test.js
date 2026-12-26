import { describe, test, expect } from "vitest";
import {
  phasesForFloor, isStoryFloor, timerSeconds, ratingFor, rushDamage, pickPuzzle,
  effectFloors, offer, choose, floorScore, REWARDS, CHALLENGES, maxPliesFor, rememberSeen, isBonusAfter, SEEN_MEMORY,
  minPliesFor, wrongMoveDamage, BOSS_MIN_PLIES, BOSS_LAST_PLIES, HARD_MODE_RATING, clockTightens,
} from "./binRun";
import { WORLDS, LAST_FLOOR, worldIndex, floorInWorld, firstFloorOf, isBossFloor, isIntensify, isSnowFloor, isWorldStart } from "./worlds";

const puzzle = (moves, fen = "8/8/8/8/8/8/8/8 w - - 0 1", id = "x", rating = 800) => ({ id, rating, fen, moves: Array(moves).fill("e4") });

describe("the worlds", () => {
  test("four worlds of eight floors, 32 in all", () => {
    expect(WORLDS.map((w) => w.id)).toEqual(["bin", "ice", "volcano", "demon"]);
    expect(LAST_FLOOR).toBe(32);
    expect([1, 8, 9, 16, 17, 24, 25, 32, 33].map(worldIndex)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 3]);
    expect([1, 8, 9, 21, 32].map(floorInWorld)).toEqual([1, 8, 1, 5, 8]);
    expect([0, 1, 2, 3].map(firstFloorOf)).toEqual([1, 9, 17, 25]);
  });

  test("each world opens on its first floor and steps up on its fifth", () => {
    expect([1, 9, 17, 25].every(isWorldStart)).toBe(true);
    expect([5, 13, 21, 29].every(isIntensify)).toBe(true);
    expect([4, 6, 8].some(isIntensify)).toBe(false);
  });

  test("every world ends on a boss floor", () => {
    expect([8, 16, 24, 32].every(isBossFloor)).toBe(true);
    expect(WORLDS.map((w) => w.boss)).toEqual(["The pizza monster", "The polar bear", "The fire dragon", "The demon"]);
    expect([7, 9, 15, 17].some(isBossFloor)).toBe(false);
  });

  test("the bin's last two floors are under snow", () => {
    expect([6, 7, 8, 9, 15].map(isSnowFloor)).toEqual([false, true, true, false, false]);
  });
});

describe("the Chess Run", () => {
  test("each world sets its puzzles a floor, and its boss has more rounds than any floor before him", () => {
    expect([1, 4, 5, 7, 8, 9, 15, 16, 17, 21, 24, 25, 32].map(phasesForFloor)).toEqual([2, 2, 3, 3, 4, 3, 3, 4, 3, 4, 5, 4, 5]);
  });

  test("puzzles stay short early on, and a boss's are long, his last the longest", () => {
    expect([1, 3, 4, 7, 8, 9, 12, 13, 16, 17, 24].map(maxPliesFor)).toEqual([3, 3, 5, 5, 7, 5, 5, Infinity, 9, Infinity, Infinity]);
    expect([7, 8, 32].map((f) => minPliesFor(f))).toEqual([0, BOSS_MIN_PLIES, BOSS_MIN_PLIES]);
    expect([minPliesFor(8, 3), minPliesFor(32, 4)]).toEqual([BOSS_LAST_PLIES, BOSS_LAST_PLIES]);
  });

  test("puzzles get harder every floor up to the boss, and each world starts above the last", () => {
    const r = Array.from({ length: LAST_FLOOR }, (_, i) => ratingFor(i + 1, 0));
    expect(r[0]).toBe(400);
    for (let i = 1; i < r.length; i++) expect(r[i]).toBeGreaterThan(r[i - 1]);
    expect(Math.max(...r)).toBeLessThanOrEqual(2400);
    expect(ratingFor(5, 2)).toBeGreaterThan(ratingFor(5, 0));
  });

  test("a boss is harder than anything else in his world, and each round harder than the last", () => {
    for (const boss of [8, 16, 24, 32]) {
      expect(ratingFor(boss, 0)).toBeGreaterThan(ratingFor(boss - 1, 0) + 40);
      expect(ratingFor(boss, 1)).toBeGreaterThan(ratingFor(boss, 0));
    }
  });

  test("a wrong move costs more from the volcano on", () => {
    expect([1, 15, 17, 32].map(wrongMoveDamage)).toEqual([25, 25, 34, 34]);
  });

  test("a long puzzle is preferred on a boss floor, and a shorter one is taken if there's none", () => {
    const pool = [puzzle(1, undefined, "short"), puzzle(7, undefined, "long")];
    for (let i = 0; i < 10; i++) expect(pickPuzzle(pool, 800, new Set(), null, Math.random, { minPlies: 7 }).id).toBe("long");
    expect(pickPuzzle([pool[0]], 800, new Set(), null, Math.random, { minPlies: 7 }).id).toBe("short");
  });

  test("light puzzles from the big pool are chosen by their own side and length", () => {
    const light = (id, side, plies) => ({ id, rating: 800, side, plies });
    const pool = [light("w-short", 1, 1), light("b-short", -1, 1), light("b-long", -1, 7)];
    for (let i = 0; i < 10; i++) {
      expect(pickPuzzle(pool, 800, new Set(), 1).id).toBe("w-short");
      expect(pickPuzzle(pool, 800, new Set(), -1, Math.random, { minPlies: 7 }).id).toBe("b-long");
      expect(pickPuzzle(pool, 800, new Set(), -1, Math.random, { maxPlies: 3 }).id).toBe("b-short");
    }
  });

  test("new puzzles come before ones seen in earlier runs", () => {
    const pool = [puzzle(1, undefined, "a"), puzzle(1, undefined, "b"), puzzle(1, undefined, "c")];
    for (let i = 0; i < 10; i++) expect(pickPuzzle(pool, 800, new Set(), null, Math.random, { seen: ["a", "b"] }).id).toBe("c");
    /* All seen: the one seen longest ago. */
    expect(pickPuzzle(pool, 800, new Set(), null, Math.random, { seen: ["b", "c", "a"] }).id).toBe("b");
  });

  test("a length limit is kept while possible", () => {
    const pool = [puzzle(5, undefined, "long"), puzzle(1, undefined, "short")];
    expect(pickPuzzle(pool, 800, new Set(), null, Math.random, { maxPlies: 3 }).id).toBe("short");
    expect(pickPuzzle([pool[0]], 800, new Set(), null, Math.random, { maxPlies: 3 }).id).toBe("long");
  });

  test("the seen memory keeps the newest ids, once each", () => {
    expect(rememberSeen(["a", "b"], ["a", "c"])).toEqual(["b", "a", "c"]);
    const many = rememberSeen([], Array.from({ length: SEEN_MEMORY + 5 }, (_, i) => String(i)));
    expect(many).toHaveLength(SEEN_MEMORY);
    expect(many.at(-1)).toBe(String(SEEN_MEMORY + 4));
  });

  test("bonus escapes follow a world's third and sixth floors", () => {
    expect([2, 3, 5, 6, 8, 11, 14].map(isBonusAfter)).toEqual([false, true, false, true, false, true, true]);
  });

  test("a world's first and fifth floors are story floors", () => {
    expect([1, 4, 5, 8, 9, 13, 16].map(isStoryFloor)).toEqual([true, false, true, false, true, true, false]);
  });

  test("the clock is 30 seconds plus 10 per extra player move, and tighter from the volcano on", () => {
    expect([1, 3, 5].map((n) => timerSeconds(puzzle(n), null, 9))).toEqual([30, 40, 50]);
    expect(timerSeconds(puzzle(1), null, 17)).toBe(25);
    expect(timerSeconds(puzzle(5), null, 17)).toBe(41);
  });

  test("the clock gets shorter every two floors, and is full again for the boss and the next world", () => {
    expect([9, 10, 11, 12, 13, 14, 15, 16, 17].map((f) => timerSeconds(puzzle(1), null, f))).toEqual([30, 30, 26, 26, 22, 22, 18, 30, 25]);
    expect([9, 10, 11, 12, 13, 15, 16, 17].map(clockTightens)).toEqual([false, false, true, false, true, true, false, false]);
  });

  test("a run's first floors give more time, and floor 1's rush costs half", () => {
    expect([1, 2, 3, 4, 5].map((f) => timerSeconds(puzzle(1), null, f))).toEqual([55, 45, 36, 31, 22]);
    expect([1, 2].map((f) => rushDamage(null, f))).toEqual([25, 50]);
  });

  test("the +10 reward and the short fuse change the timer", () => {
    expect(timerSeconds(puzzle(3), { id: "time" }, 9)).toBe(50);
    expect(timerSeconds(puzzle(3), { id: "fuse" }, 9)).toBe(30);
  });

  test("puzzles get harder by floor, and much harder under the challenge", () => {
    expect(ratingFor(2, 0)).toBeGreaterThan(ratingFor(1, 0));
    expect(ratingFor(30, 3, { id: "hard" }) - ratingFor(30, 3)).toBe(200);
    expect(ratingFor(1, 0, { id: "hard" }) - ratingFor(1, 0)).toBe(200);
  });

  test("a heavy rush deals 75%, a normal one 50%", () => {
    expect(rushDamage()).toBe(50);
    expect(rushDamage({ id: "heavy" })).toBe(75);
  });

  test("a floor's puzzles all share the first puzzle's colour", () => {
    const pool = [puzzle(1, "8/8/8/8/8/8/8/8 w - - 0 1", "w1"), puzzle(1, "8/8/8/8/8/8/8/8 b - - 0 1", "b1"), puzzle(1, "8/8/8/8/8/8/8/8 b - - 0 1", "b2")];
    for (let i = 0; i < 20; i++) expect(pickPuzzle(pool, 800, new Set(), -1).fen.split(" ")[1]).toBe("b");
    expect(pickPuzzle(pool, 800, new Set(["b1"]), -1).id).toBe("b2");
  });

  test("effects last 3 floors, or end at the next story floor", () => {
    expect(effectFloors(1)).toBe(3); // floors 2, 3, 4
    expect(effectFloors(2)).toBe(2); // floors 3 and 4, then 5 is a story floor
    expect(effectFloors(4)).toBe(0); // floor 5 is a story floor
    expect(effectFloors(5)).toBe(3); // floors 6, 7 and the boss
    expect(effectFloors(8)).toBe(0); // floor 9 opens the next world
  });

  test("hard mode offers no rewards, only challenges, and is 200 points harder", () => {
    const o = offer(Math.random, true);
    expect(o.rewards).toEqual([]);
    expect(o.challenges).toHaveLength(2);
    expect(HARD_MODE_RATING).toBe(200);
  });

  test("the offer is two rewards and two challenges", () => {
    const o = offer();
    expect(o.rewards).toHaveLength(2);
    expect(o.challenges).toHaveLength(2);
    for (const r of o.rewards) expect(REWARDS).toContain(r);
    for (const c of o.challenges) expect(CHALLENGES).toContain(c);
  });

  test("a reward can be cursed into a challenge that doesn't double the score", () => {
    const cursed = choose(REWARDS[0], "reward", 1, () => 0);
    expect(cursed.cursed).toBe(true);
    expect(cursed.effect.kind).toBe("challenge");
    expect(floorScore(cursed.effect)).toBe(1);
  });

  test("an uncursed heal heals 25%; a chosen challenge doubles the score", () => {
    const heal = choose(REWARDS.find((r) => r.id === "heal"), "reward", 1, () => 0.9);
    expect(heal.cursed).toBe(false);
    expect(heal.heal).toBe(25);
    const fuse = choose(CHALLENGES[0], "challenge", 1, () => 0.9);
    expect(floorScore(fuse.effect)).toBe(2);
    expect(floorScore(null)).toBe(1);
  });

  test("a heal is over at once, so the next floor can offer a pick again", () => {
    const heal = choose(REWARDS.find((r) => r.id === "heal"), "reward", 1, () => 0.9);
    expect(heal.effect).toBeNull();
    expect(heal.restUntil).toBe(4);
  });

  test("Heal and Shield can't be stacked: neither is offered again for as long as one would last", () => {
    for (const id of ["heal", "shield"]) {
      expect(choose(REWARDS.find((r) => r.id === id), "reward", 5, () => 0.9).restUntil).toBe(8);
    }
    for (let i = 0; i < 20; i++) {
      expect(offer(Math.random, false, true).rewards.map((r) => r.id)).toEqual(["time"]);
    }
    expect(choose(REWARDS.find((r) => r.id === "time"), "reward", 7, () => 0.9).restUntil).toBe(0);
  });

  test("taking a heal whenever it's offered gets no more heals than when it blocked the next pick", () => {
    const before = [], now = [];
    let left = 0, rest = 0;
    for (let floor = 1; floor < 40; floor++) {
      /* As it was: the heal sat there like any effect until its floors ran out. */
      if (isStoryFloor(floor)) left = 0;
      if (left > 0) left--;
      if (!left && effectFloors(floor)) { before.push(floor); left = effectFloors(floor); }
      if (effectFloors(floor) && floor >= rest) {
        now.push(floor);
        rest = choose(REWARDS.find((r) => r.id === "heal"), "reward", floor, () => 0.9).restUntil;
      }
    }
    expect(now).toEqual(before);
  });

  test("a challenge forced by hard mode scores no double", () => {
    expect(floorScore(choose(CHALLENGES[0], "challenge", 1, () => 0.9, true).effect)).toBe(1);
  });
});
