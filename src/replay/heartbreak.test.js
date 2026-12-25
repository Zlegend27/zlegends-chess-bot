import { describe, expect, test } from "vitest";
import { boardsFor, findHeartbreak, leadAt, timelineFor } from "./heartbreak";

/* A 40-ply game in name only: the story is chosen from the leads. */
const moves = [...new Array(39).fill("a"), "Qh4#"];
const leads = { 1: 0, 3: 20, 5: 180, 7: 310, 9: 290, 11: 250, 13: -80, 15: -60, 25: -200, 39: -2000 };
const lost = { moves, color: 1, winner: -1, leads };

describe("the story of a lost game", () => {
  test("finds the best lead, the move that threw it away, and the end", () => {
    const s = findHeartbreak(lost);
    expect(s).toMatchObject({ good: 6, slip: 12, lead: 310, moveNumber: 4 });
    expect(s.shown).toEqual([6, 7, 12, 13, 37, 38, 39]);
  });

  test("there's none without a loss by checkmate from a winning position", () => {
    expect(findHeartbreak({ ...lost, winner: 1 })).toBeNull();
    expect(findHeartbreak({ ...lost, winner: undefined })).toBeNull();
    expect(findHeartbreak({ ...lost, leads: { 1: 0, 3: 140, 5: -300 } })).toBeNull();
    expect(findHeartbreak({ ...lost, leads: {} })).toBeNull();
    expect(findHeartbreak({ ...lost, moves: moves.slice(0, 39) })).toBeNull();
  });

  test("no single move is blamed when none of them cost much, or some weren't measured", () => {
    expect(findHeartbreak({ ...lost, leads: { 1: 200, 3: 130, 5: 60, 7: 0 } }).slip).toBeNull();
    expect(findHeartbreak({ ...lost, leads: { 5: 300, 21: -400 } }).slip).toBeNull();
  });

  test("lasts about ten seconds at most, and every move is played in order", () => {
    const s = findHeartbreak(lost);
    const t = timelineFor(s, moves);
    expect(t.length).toBeLessThan(10.5);
    let at = s.good;
    for (const step of t.steps) {
      expect(step.kind === "skip" ? step.from : step.index).toBe(at);
      at = step.kind === "skip" ? step.to : step.index + 1;
    }
    expect(at).toBe(moves.length - 1);
  });

  test("an end right after the peak still works", () => {
    const s = findHeartbreak({ moves: ["f3", "e5", "g4", "Qh4#"], color: 1, winner: -1, leads: { 1: 0, 3: 200 } });
    expect(s.shown).toEqual([2, 3]);
    expect(timelineFor(s, ["f3", "e5", "g4", "Qh4#"]).steps).toHaveLength(1);
  });
});

test("the board after every move, and the last lead known by then", () => {
  const { boards, squares } = boardsFor(["e4", "e5"]);
  expect(boards).toHaveLength(3);
  expect(squares[0]).toEqual({ from: 12, to: 28 });
  expect(boards[1][28]).toBe(1);
  expect(boardsFor(["e4", "e4"])).toBeNull();
  expect(leadAt([{ ply: 3, lead: 10 }, { ply: 5, lead: 50 }], 4)).toBe(10);
});
