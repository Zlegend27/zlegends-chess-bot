import { describe, expect, it } from "vitest";
import { START, aimFor, applyResult, freshState, kFactor, loadState, pickNext, targetSeconds, weakThemes } from "./puzzleRank";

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

  it("doesn't rate you on time: a slow solve wins as much as a quick one", () => {
    const s = freshState();
    const quick = applyResult(s, puzzle(500), true, 3), slow = applyResult(s, puzzle(500), true, 600);
    expect(slow.delta).toBe(quick.delta);
    expect([quick.fast, slow.fast]).toEqual([true, false]);
    expect(applyResult(s, puzzle(500), false, 3).fast).toBe(false);
  });

  it("gets harder with every solve in a row, and eases after a miss", () => {
    let s = { ...freshState(), rating: 1000, played: 30 };
    const aims = [];
    for (let i = 0; i < 6; i++) { aims.push(aimFor(s)); s = applyResult(s, puzzle(1000, 1, "s" + i), true, 5).state; }
    expect(aims[0]).toBeLessThan(1000);
    for (let i = 1; i < aims.length; i++) expect(aims[i]).toBeGreaterThan(aims[i - 1]);
    const top = aimFor(s);
    expect(aimFor(applyResult(s, puzzle(1100), false, 5).state)).toBeLessThan(top);
    expect(aimFor({ ...s, streak: 500 }) - s.rating).toBeLessThanOrEqual(200);
  });

  it("remembers which themes get missed", () => {
    let s = freshState();
    const themed = (code, i) => ({ ...puzzle(500, 1, code + i), themes: code });
    for (let i = 0; i < 4; i++) s = applyResult(s, themed("f", i), i === 0, 5).state;
    for (let i = 0; i < 4; i++) s = applyResult(s, themed("g", i), true, 5).state;
    s = applyResult(s, themed("h", 0), false, 5).state;
    expect(weakThemes(s)).toEqual([{ code: "f", solved: 1, tried: 4 }]);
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

  it("always wins something for a solve, even a very easy one", () => {
    const s = { ...freshState(), rating: 2500, played: 40 };
    expect(applyResult(s, puzzle(600), true, 500).delta).toBe(1);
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
    const pool = [puzzle(380, 1, "a"), puzzle(400, 1, "b"), puzzle(1500, 1, "c")];
    const s = { ...freshState(), seen: ["a"] };
    expect(pickNext(pool, s, () => 0.45).id).toBe("b");
    expect(pickNext([], s)).toBeNull();
  });

  it("repairs a broken saved state", () => {
    expect(loadState({ rating: "x" }).rating).toBe(START);
    expect(loadState(null).history).toEqual([]);
    expect(loadState({ rating: 700, themes: null }).themes).toEqual({});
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
