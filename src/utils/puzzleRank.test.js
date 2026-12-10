import { describe, expect, it } from "vitest";
import { START, applyResult, freshState, kFactor, loadState, pickNext, scoreFor, targetSeconds } from "./puzzleRank";

const puzzle = (rating, moves = 1, id = "p" + rating) => ({ id, rating, moves: Array.from({ length: moves * 2 - 1 }, () => "e4") });

describe("puzzleRank", () => {
  it("starts low so the first puzzles are easy", () => {
    expect(freshState().rating).toBe(START);
    expect(START).toBeLessThanOrEqual(600);
  });

  it("gives longer targets for longer and harder puzzles", () => {
    expect(targetSeconds(puzzle(600, 1))).toBeLessThan(targetSeconds(puzzle(600, 3)));
    expect(targetSeconds(puzzle(600, 2))).toBeLessThan(targetSeconds(puzzle(2000, 2)));
  });

  it("scores fast solves fully, slow solves less, misses zero", () => {
    expect(scoreFor(true, 5, 20)).toBe(1);
    expect(scoreFor(true, 40, 20)).toBeCloseTo(0.7);
    expect(scoreFor(true, 600, 20)).toBe(0.4);
    expect(scoreFor(false, 1, 20)).toBe(0);
  });

  it("moves a lot while provisional and settles later", () => {
    expect(kFactor(0)).toBe(96);
    expect(kFactor(30)).toBe(16);
  });

  it("raises the rating for a quick solve and lowers it for a miss", () => {
    const s = freshState();
    const win = applyResult(s, puzzle(500), true, 3);
    const miss = applyResult(s, puzzle(500), false, 3);
    expect(win.delta).toBeGreaterThan(0);
    expect(miss.delta).toBeLessThan(0);
    expect(win.state.played).toBe(1);
    expect(win.state.solved).toBe(1);
    expect(miss.state.streak).toBe(0);
  });

  it("can cost points for a very slow solve of a much easier puzzle", () => {
    const s = { ...freshState(), rating: 1500, played: 40 };
    expect(applyResult(s, puzzle(900), true, 500).delta).toBeLessThan(0);
  });

  it("never drops below the floor", () => {
    const s = { ...freshState(), rating: 105, played: 0 };
    expect(applyResult(s, puzzle(2500), false, 1).rating).toBeGreaterThanOrEqual(100);
  });

  it("climbs from the start toward a strong solver's level", () => {
    let s = freshState();
    for (let i = 0; i < 25; i++) s = applyResult(s, puzzle(s.rating + 100, 2, "x" + i), true, 4).state;
    expect(s.rating).toBeGreaterThan(1200);
  });

  it("picks unseen puzzles near the rating", () => {
    const pool = [puzzle(480, 1, "a"), puzzle(520, 1, "b"), puzzle(1500, 1, "c")];
    const s = { ...freshState(), seen: ["a"] };
    expect(pickNext(pool, s, () => 0.45).id).toBe("b");
    expect(pickNext([], s)).toBeNull();
  });

  it("repairs a broken saved state", () => {
    expect(loadState({ rating: "x" }).rating).toBe(START);
    expect(loadState(null).history).toEqual([]);
  });
});

describe("puzzleRankSync.mergeRank", async () => {
  const { mergeRank } = await import("./puzzleRankSync");
  it("keeps the record with more puzzles played, the newer on a tie", () => {
    const a = { played: 5, rating: 700, updatedAt: 1 }, b = { played: 9, rating: 650, updatedAt: 0 };
    expect(mergeRank(a, b)).toBe(b);
    expect(mergeRank(a, null)).toBe(a);
    expect(mergeRank({ played: 3, updatedAt: 1 }, { played: 3, updatedAt: 2 }).updatedAt).toBe(2);
  });
});
