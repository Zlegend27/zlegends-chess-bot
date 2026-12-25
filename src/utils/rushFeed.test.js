import { describe, expect, test } from "vitest";
import { pickRush, rushMaxPlies, rushRating } from "./rushFeed";

const p = (rating, plies = 1, id = `p${rating}-${plies}`) => ({ id, rating, plies });

describe("Puzzle Rush's climb", () => {
  test("starts very easy and gets harder with every solve, never in jumps", () => {
    expect(rushRating(0)).toBe(400);
    for (let n = 0; n < 40; n++) {
      const step = rushRating(n + 1) - rushRating(n);
      expect(step).toBeGreaterThan(0);
      expect(step).toBeLessThanOrEqual(60);
    }
    expect(rushRating(10)).toBe(1000);
    expect(rushRating(20)).toBe(1600);
    expect(rushRating(500)).toBeLessThanOrEqual(2800);
  });

  test("each solve brings a harder puzzle than the last", () => {
    const pool = Array.from({ length: 1000 }, (_, i) => p(380 + i, 1));
    const run = Array.from({ length: 15 }, (_, n) => pickRush(pool, n, new Set(), new Set()).rating);
    for (let n = 1; n < run.length; n++) expect(run[n]).toBeGreaterThanOrEqual(run[n - 1]);
  });

  test("early puzzles are short", () => {
    const pool = [p(400, 9), p(410, 3)];
    for (let i = 0; i < 20; i++) expect(pickRush(pool, 0, new Set(), new Set()).plies).toBe(3);
    expect(rushMaxPlies(40)).toBe(Infinity);
  });

  test("never repeats in a run, and keeps recently seen ones for last", () => {
    const pool = [p(400, 1, "a"), p(405, 1, "b"), p(410, 1, "c")];
    expect(pickRush(pool, 0, new Set(["a"]), new Set(["b"])).id).toBe("c");
    expect(pickRush(pool, 0, new Set(["a", "c"]), new Set(["b"])).id).toBe("b");
    expect(pickRush(pool, 0, new Set(["a", "b", "c"]), new Set())).toBeNull();
  });

  test("takes the nearest rating that has any", () => {
    expect(pickRush([p(600), p(2000)], 0, new Set(), new Set()).rating).toBe(600);
    expect(pickRush([p(2000)], 0, new Set(), new Set()).rating).toBe(2000);
  });
});
