import { describe, expect, test } from "vitest";
import { MAX_LINE } from "./botLines";
import { afterLossLines, flashback, memoryFromHistory, memoryLines, pieceLostForFree, rememberable } from "./rankBotMemory";

const moves = (text) => text.split(" ");
const TRADES = moves("e4 e5 Nf3 d6 Nxe5 Qh4 Nf3 Qxe4+ Be2 Bg4 d3 Qe7 Ng5 Bxe2 Qxe2 Qxe2+ Kxe2");
const FOOLS = moves("f3 e5 g4 Qh4#");

describe("what he remembers is what happened", () => {
  test("a piece lost for nothing is found, with its move", () => {
    expect(pieceLostForFree(moves("e4 e5 Nf3 Nc6 Nd4 Nxd4 a3 a6 h3 h6"), 1)).toEqual({ piece: "knight", move: 3 });
  });

  test("a trade isn't a piece lost for free, whichever side takes first", () => {
    expect(pieceLostForFree(TRADES, 1)).toBeNull();
    expect(pieceLostForFree(moves("e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 a3 a5"), 1)).toBeNull();
    expect(pieceLostForFree(moves("e4 d5 exd5 Qxd5 Nc3 Qa5 b4 Qxb4 a3 Qxc3 dxc3"), 1)).toBeNull();
  });

  test("a game that doesn't replay is left alone", () => {
    expect(pieceLostForFree(moves("e4 e4"), 1)).toBeNull();
    expect(memoryFromHistory({ player_color: 1, winner: -1 }, moves("e4 e4"))).toBeNull();
  });

  test("losses in a row are counted, a win ends them and leaving doesn't", () => {
    let m = null;
    for (let i = 0; i < 3; i++) m = rememberable({ moves: FOOLS, color: 1, result: "lost" }, m);
    expect(m.row).toBe(3);
    const left = rememberable({ moves: TRADES, color: 1, result: "left" }, m);
    expect(left).toMatchObject({ row: 3, moves: 9, result: "left" });
    expect(rememberable({ moves: FOOLS, color: -1, result: "won" }, m).row).toBe(0);
  });

  test("a game left in its first moves doesn't replace the last one", () => {
    const m = rememberable({ moves: FOOLS, color: 1, result: "lost" });
    expect(rememberable({ moves: ["e4", "e5"], color: 1, result: "left" }, m)).toBe(m);
  });
});

describe("what he says about it", () => {
  const lost = { result: "lost", color: 1, row: 104, moves: 104, leadMove: 104, lostPiece: { piece: "knight", move: 104 }, opening: moves("e4 e5 Nf3 Nc6 Bb5 a6") };
  const all = [lost, { ...lost, leadMove: null, lostPiece: null, row: 1 }, { ...lost, result: "won" }, { ...lost, result: "left" }, { ...lost, result: "draw" }];

  test("every line fits his card", () => {
    const lines = [
      ...all.flatMap(memoryLines),
      ...afterLossLines(lost, { result: "lost", moves: 99 }), ...afterLossLines(lost, { result: "lost", moves: 205 }), ...afterLossLines(lost, { result: "won" }),
      flashback(lost, { moves: new Array(206), color: 1 }), flashback({ ...lost, lostPiece: null }, { moves: new Array(206), color: 1 }),
      flashback(lost, { moves: lost.opening, color: 1 }), flashback({ ...lost, result: "won" }, { moves: lost.opening, color: 1 }),
    ];
    for (const line of lines) expect(line?.length ?? 999, line).toBeLessThanOrEqual(MAX_LINE);
  });

  test("a flashback comes on the same move, once", () => {
    const said = new Set();
    const at = { moves: new Array(206), color: 1 };
    expect(flashback(lost, at, said)).toMatch(/^Move 104/);
    flashback(lost, at, said);
    expect(flashback(lost, at, said)).toBeNull();
    expect(flashback(lost, { moves: new Array(20), color: 1 })).toBeNull();
  });

  test("the same opening only counts from the same side", () => {
    expect(flashback(lost, { moves: lost.opening, color: -1 })).toBeNull();
    expect(flashback(lost, { moves: moves("e4 e5 Nf3 Nc6 Bc4 a6"), color: 1 })).toBeNull();
  });

  test("nothing to say without a last game", () => {
    expect(memoryLines(null)).toEqual([]);
    expect(flashback(null, { moves: [], color: 1 })).toBeNull();
  });
});
