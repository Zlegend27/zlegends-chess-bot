import { describe, test, expect } from "vitest";
import { readRun, carriedOn } from "./savedRun";

const puzzle = { id: "a", fen: "8/8/8/8/8/8/8/8 w - - 0 1", moves: ["Ke2", "Ke7", "Ke3"] };
const run = { v: 1, at: "puzzle", floor: 14, phase: 1, health: 50, score: 9, streak: 3, rest: 0, left: 21000, elapsed: 60000, puzzle, played: ["Ke2", "Ke7"], used: ["a"], effect: null, hard: false, run: { from: 1, wrong: 2, pauses: 0, ideas: [] } };

describe("a saved run", () => {
  test("comes back as it was", () => {
    expect(readRun(JSON.parse(JSON.stringify(run)))).toMatchObject({ floor: 14, phase: 1, health: 50, left: 21000, played: ["Ke2", "Ke7"] });
  });
  test("is refused when it can't be carried on", () => {
    for (const bad of [null, 5, { ...run, v: 0 }, { ...run, at: "nowhere" }, { ...run, floor: 41 }, { ...run, health: 0 }, { ...run, puzzle: null }, { ...run, run: null }, { ...run, at: "choice" }]) expect(readRun(bad)).toBe(null);
  });
  test("leaving in the middle of a puzzle is a pause, counted once", () => {
    expect(carriedOn(run).pauses).toBe(1);
    expect(carriedOn({ ...run, paused: true, run: { ...run.run, pauses: 1 } }).pauses).toBe(1);
    expect(carriedOn({ ...run, at: "choice" }).pauses).toBe(0);
  });
  test("time away isn't time played", () => {
    expect(carriedOn(run, 1000000).startedAt).toBe(940000);
  });
});
