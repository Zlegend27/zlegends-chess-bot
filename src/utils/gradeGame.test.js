import { describe, test, expect } from "vitest";
import { createEngine, M64TO120, MATE } from "../engine/chessEngine";
import { exchangeGain, gradeGame, hangingPieces, isBrilliant, isGreat, isMiss, materialLost, mateGrade, offeredPoints } from "./gradeGame";

const square = (name) => M64TO120[(name.charCodeAt(1) - 49) * 8 + name.charCodeAt(0) - 97];
const at = (fen) => { const eng = createEngine(); eng.loadFen(fen); return eng; };

describe("exchanges", () => {
  test("an undefended piece is worth its full value", () => {
    expect(exchangeGain(at("4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1"), square("d5"))).toBe(3);
  });

  test("a square nobody attacks is worth nothing", () => {
    expect(exchangeGain(at("4k3/8/8/3n4/8/8/8/4K2R w - - 0 1"), square("d5"))).toBe(0);
  });

  test("a defended piece costs the taker its own piece", () => {
    expect(exchangeGain(at("4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1"), square("d5"))).toBe(0);
    expect(exchangeGain(at("4k3/8/2p5/3r4/4P3/8/8/4K3 w - - 0 1"), square("d5"))).toBe(4);
  });

  test("hanging means the opponent can take at a profit", () => {
    const hung = at("4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1");
    expect(Object.values(hangingPieces(hung))).toEqual([3]);
    const safe = at("4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1");
    expect(hangingPieces(safe)).toEqual({});
  });

  test("material lost counts the whole trade, not the first capture", () => {
    const trade = at("4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1");
    expect(materialLost(trade, ["d1d5", "e6d5"])).toBe(-2);
    const loose = at("4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1");
    expect(materialLost(loose, ["d1d5", "e8e7"])).toBe(3);
    expect(loose.fen()).toBe(at("4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1").fen());
    expect(materialLost(loose, undefined)).toBe(0);
  });
});

describe("brilliant", () => {
  const offer = { hanging: { 10: 3 }, hangingBefore: {}, captured: 0, movedSq: 10, movedPawn: false };

  test("the moved piece counts once what it captured is paid back", () => {
    expect(offeredPoints(offer)).toBe(3);
    expect(offeredPoints({ ...offer, captured: 1 })).toBe(2);
    expect(offeredPoints({ ...offer, captured: 3 })).toBe(0);
    expect(offeredPoints({ ...offer, movedPawn: true })).toBe(0);
  });

  test("another piece counts only if it wasn't already hanging", () => {
    const other = { ...offer, hanging: { 20: 3 } };
    expect(offeredPoints(other)).toBe(3);
    expect(offeredPoints({ ...other, hangingBefore: { 20: 3 } })).toBe(0);
    expect(offeredPoints({ ...other, captured: 3 })).toBe(0);
  });

  test("needs a real offer, out of check, that leaves a good position", () => {
    const good = { inCheck: false, after: 60, offered: 3 };
    expect(isBrilliant(good)).toBe(true);
    expect(isBrilliant({ ...good, inCheck: true })).toBe(false);
    expect(isBrilliant({ ...good, after: 40 })).toBe(false);
    expect(isBrilliant({ ...good, offered: 0 })).toBe(false);
  });
});

describe("great and miss", () => {
  const good = { before: 50, second: 30, lastLoss: 0, winsMaterial: false };

  test("great is the only move that holds", () => {
    expect(isGreat(good)).toBe(true);
    expect(isGreat({ ...good, second: 45 })).toBe(false);
    expect(isGreat({ ...good, second: null })).toBe(false);
  });

  test("winning material outright and saving a lost game aren't great", () => {
    expect(isGreat({ ...good, winsMaterial: true })).toBe(false);
    expect(isGreat({ ...good, before: 20, second: 0 })).toBe(false);
  });

  test("punishing a slip needs a smaller gap", () => {
    expect(isGreat({ ...good, second: 42 })).toBe(false);
    expect(isGreat({ ...good, second: 42, lastLoss: 25 })).toBe(true);
  });

  test("a miss hands back about what the opponent gave, no more", () => {
    const miss = { lastLoss: 25, loss: 20, before: 70 };
    expect(isMiss(miss)).toBe(true);
    expect(isMiss({ ...miss, lastLoss: 5 })).toBe(false);
    expect(isMiss({ ...miss, loss: 5 })).toBe(false);
    expect(isMiss({ ...miss, loss: 60 })).toBe(false);
    expect(isMiss({ ...miss, before: 30 })).toBe(false);
  });
});

describe("forced mates", () => {
  const mate = (n) => MATE - n * 2;

  test("a longer mate is still a mate", () => {
    expect(mateGrade(mate(2), mate(4), 100, 100)).toBe("excellent");
    expect(mateGrade(mate(2), mate(6), 100, 100)).toBe("good");
    expect(mateGrade(mate(1), mate(5), 100, 100)).toBe("miss");
  });

  test("letting a short mate go is a miss, a long one only if it costs the win", () => {
    expect(mateGrade(mate(2), 900, 100, 99)).toBe("miss");
    expect(mateGrade(mate(5), 900, 100, 99)).toBe("good");
    expect(mateGrade(mate(5), 50, 100, 55)).toBe("miss");
  });

  test("being mated from a lost position depends on how soon", () => {
    expect(mateGrade(-900, -mate(2), 1, 0)).toBe("mistake");
    expect(mateGrade(-900, -mate(6), 1, 0)).toBe("good");
    expect(mateGrade(-mate(5), -mate(1), 0, 0)).toBe("inaccuracy");
    expect(mateGrade(-mate(5), -mate(4), 0, 0)).toBe("excellent");
  });

  test("walking into mate from a live position is left to the plain rules", () => {
    expect(mateGrade(0, -mate(1), 50, 0)).toBeNull();
    expect(mateGrade(30, 10, 52, 51)).toBeNull();
  });
});

describe("gradeGame", () => {
  const base = {
    list: ["f3", "e5", "g4", "Qh4#"],
    scores: [0, 40, -60, MATE - 2, 0],
    secondScores: [null, null, null, null, null],
    bestSans: ["e4", "e5", "e4", "Qh4#"],
    scoreOk: [true, true, true, true, true],
    theoryPlies: 0,
  };

  test("labels a whole game, and the mating move is best", () => {
    const { grades, plyScores } = gradeGame(base);
    expect(grades).toHaveLength(4);
    expect(grades[1]).toBe("best");
    expect(grades[2]).toBe("blunder");
    expect(grades[3]).toBe("best");
    expect(plyScores[1].isBest).toBe(true);
  });

  test("book moves are labelled before their scores matter", () => {
    const { grades, plyScores } = gradeGame({ ...base, theoryPlies: 2, scoreOk: [false, false, true, true, true] });
    expect(grades.slice(0, 2)).toEqual(["book", "book"]);
    expect(plyScores[0].book).toBe(true);
  });

  test("a failed search leaves the move unlabelled and unscored", () => {
    const { grades, plyScores } = gradeGame({ ...base, scoreOk: [true, true, false, true, true] });
    expect(grades[1]).toBeNull();
    expect(plyScores[1]).toBeNull();
  });

  test("the only legal move is forced", () => {
    const list = ["e4", "f6", "Qh5+", "g6"]; // the king has no square and nothing else blocks
    const { grades } = gradeGame({ ...base, list, scores: [30, -30, 90, 0, 0], secondScores: [], bestSans: [] });
    expect(grades[3]).toBe("forced");
  });

  test("the same slip costs a beginner less than a master", () => {
    const slip = { ...base, list: ["e4", "e5", "h3"], scores: [30, -30, 30, 45], secondScores: [], bestSans: ["e4", "e5", "Nf3"], scoreOk: Array(4).fill(true) };
    const at = (white) => gradeGame({ ...slip, elo: { white, black: white } });
    expect(at(600).losses[2]).toBeLessThan(at(2400).losses[2]);
    expect(at(2400).grades[2]).toBe("mistake");
    expect(at(600).grades[2]).toBe("good");
  });
});
