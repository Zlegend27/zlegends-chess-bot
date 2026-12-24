import { describe, it, expect } from "vitest";
import { believableResult, flaggedWhileOffline, missedMyMove, resultFor } from "./usePvpMatch.js";

const FOOLS_MATE = ["f3", "e5", "g4", "Qh4#"];

describe("believableResult: what the other player may tell my browser", () => {
  it("accepts anything that is good for me", () => {
    expect(believableResult(resultFor(1, "Resignation"), { moves: ["e4"], myColor: 1 })).toBe(true);
    expect(believableResult(resultFor(-1, "Timeout"), { moves: ["e4"], myColor: -1 })).toBe(true);
  });

  it("refuses a made-up win for them", () => {
    expect(believableResult(resultFor(-1, "Resignation"), { moves: ["e4", "e5"], myColor: 1 })).toBe(false);
    expect(believableResult(resultFor(-1, "Opponent left"), { moves: ["e4", "e5"], myColor: 1 })).toBe(false);
    expect(believableResult(resultFor(-1, "Checkmate"), { moves: ["e4", "e5"], myColor: 1 })).toBe(false);
  });

  it("accepts a real checkmate against me", () => {
    expect(believableResult(resultFor(-1, "Checkmate"), { moves: FOOLS_MATE, myColor: 1 })).toBe(true);
  });

  it("believes my timeout only when my own clock is out", () => {
    expect(believableResult(resultFor(-1, "Timeout"), { moves: ["e4"], myColor: 1, myTimeLeft: 60_000 })).toBe(false);
    expect(believableResult(resultFor(-1, "Timeout"), { moves: ["e4"], myColor: 1, myTimeLeft: 200 })).toBe(true);
  });

  it("draws by agreement only after my offer, aborts only at the start", () => {
    expect(believableResult(resultFor(0, "Agreement"), { moves: ["e4"], myColor: 1, offer: null })).toBe(false);
    expect(believableResult(resultFor(0, "Agreement"), { moves: ["e4"], myColor: 1, offer: "sent" })).toBe(true);
    expect(believableResult(resultFor(0, "Aborted"), { moves: ["e4"], myColor: 1 })).toBe(true);
    expect(believableResult(resultFor(0, "Aborted"), { moves: ["e4", "e5", "Nf3"], myColor: 1 })).toBe(false);
  });

  it("ignores junk", () => {
    expect(believableResult(null, { moves: [], myColor: 1 })).toBe(false);
    expect(believableResult({ winner: "me" }, { moves: [], myColor: 1 })).toBe(false);
  });
});

describe("missedMyMove: my last move was lost on the way", () => {
  it("is true only when their game is mine without my own last move", () => {
    expect(missedMyMove(["e4", "e5", "Nf3"], ["e4", "e5"], 1)).toBe(true);
    expect(missedMyMove(["e4", "e5"], ["e4"], -1)).toBe(true);
  });
  it("is false when nothing is missing, the move is theirs, or the games differ", () => {
    expect(missedMyMove(["e4", "e5"], ["e4", "e5"], -1)).toBe(false);
    expect(missedMyMove(["e4", "e5"], ["e4"], 1)).toBe(false);
    expect(missedMyMove(["e4", "e5", "Nf3"], ["d4", "e5"], 1)).toBe(false);
    expect(missedMyMove(["e4"], undefined, 1)).toBe(false);
  });
});

describe("flaggedWhileOffline: my clock ran out on their board", () => {
  /* A turn that began at 0 with a minute left; I moved at 10 seconds. */
  const lastMove = { turnFrom: 0, at: 10_000, left: 60_000 };
  it("is true when I dropped as I moved and stayed away past my clock", () => {
    expect(flaggedWhileOffline(lastMove, [{ from: 9_000, to: 90_000 }])).toBe(true);
    expect(flaggedWhileOffline(lastMove, [{ from: 40_000, to: 90_000 }])).toBe(true);
  });
  it("is false when I was online, back in time, or dropped much later", () => {
    expect(flaggedWhileOffline(lastMove, [])).toBe(false);
    expect(flaggedWhileOffline(lastMove, [{ from: 9_000, to: 30_000 }])).toBe(false);
    expect(flaggedWhileOffline(lastMove, [{ from: 0, to: 5_000 }])).toBe(false);
    expect(flaggedWhileOffline(lastMove, [{ from: 80_000, to: 200_000 }])).toBe(false);
  });
  it("is false without a clock or a move", () => {
    expect(flaggedWhileOffline({ ...lastMove, left: null }, [{ from: 0, to: 1e9 }])).toBe(false);
    expect(flaggedWhileOffline(null, [{ from: 0, to: 1e9 }])).toBe(false);
  });
  it("makes their win on time believable", () => {
    expect(believableResult(resultFor(-1, "Timeout"), { moves: ["e4"], myColor: 1, myTimeLeft: 50_000, lostOnTime: true })).toBe(true);
  });
});
