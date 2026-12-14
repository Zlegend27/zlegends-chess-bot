import { describe, test, expect } from "vitest";
import { createEngine, MATE } from "../engine/chessEngine";
import { explainMove, outlook } from "./explainMove";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("explainMove", () => {
  test("a move that allows mate says so", () => {
    // Fool's mate: after 1.f3 e5, 2.g4?? lets Black mate at once.
    const fen = "rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2";
    const why = explainMove({ fen, san: "g4", bestSan: "e4", grade: "blunder", before: -20, after: MATE - 1 });
    expect(why).toMatch(/force mate in 1/);
    expect(why).toMatch(/Best was e4/);
  });

  test("a missed mate names the move that mated", () => {
    const fen = "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1";
    const why = explainMove({ fen, san: "Rb1", bestSan: "Ra8#", grade: "miss", before: MATE - 1, after: 0 });
    expect(why).toMatch(/forced mate in 1 with Ra8#/);
  });

  test("a piece left to be taken is named with its square", () => {
    // The knight walks to e5, where the d6 pawn takes it for free.
    const fen = "4k3/8/3p4/8/8/5N2/8/4K3 w - - 0 1";
    const why = explainMove({ fen, san: "Ne5", bestSan: "Kd2", grade: "blunder", before: 300, after: 0 });
    expect(why).toMatch(/knight on e5 to be taken/);
  });

  test("good moves get a reason, and checkmate ends the story", () => {
    expect(explainMove({ fen: START, san: "e4", bestSan: "e4", grade: "best", before: 30, after: -30 })).toMatch(/top choice/);
    expect(explainMove({ fen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", san: "Ra8#", bestSan: "Ra8#", grade: "best", before: MATE - 1, after: null })).toMatch(/^Checkmate/);
    expect(explainMove({ fen: START, san: "e4", grade: "book" })).toMatch(/opening/);
  });

  test("outlook words follow the eval", () => {
    expect(outlook(500)).toBe("winning");
    expect(outlook(0)).toBe("about equal");
    expect(outlook(-150)).toBe("worse");
  });
});

test("a mating move counts itself: Qb8+ Nxb8 Rd8# is mate in 2", () => {
  /* The Opera Game, up to White's 16th move. */
  const e = createEngine();
  for (const san of "e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7".split(" ")) e.make(e.legalMoves().find((m) => e.sanOf(m) === san));
  const fen = e.fen();
  const why = explainMove({ fen, san: "Qb8+", bestSan: "Qb8+", grade: "great", before: MATE - 3, after: -(MATE - 2) });
  expect(why).toMatch(/forces mate in 2/);
});
