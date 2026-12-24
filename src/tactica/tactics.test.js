import { describe, test, expect } from "vitest";
import { ideasOf, tally, whyWrong, IDEAS } from "./tactics";
import { showyRows, lightRow, expandPuzzle } from "./puzzlePool";
import { attackMs } from "./pieces/timing";
import LICHESS from "../utils/puzzles-lichess.json";

describe("naming the tactics in a solved puzzle", () => {
  test.each([
    ["fork", "r4rk1/1Q2bppp/p1N1p3/1p1q4/2pP1n2/2P5/PP3PPP/R4RK1 w - - 2 1", "Nxe7+ Kh8 Nxd5"],
    ["skewer", "8/4R3/p4kpp/3B4/5q2/8/5P1P/6K1 w - - 6 1", "Rf7+ Ke5 Rxf4"],
    ["pin", "r2qk2r/3pppb1/p4npp/1p6/3p3B/3P1Q2/PPP2PPP/R3RBK1 w kq - 2 1", "Bxf6 Bxf6 Qxf6"],
    ["smothered", "r2qkb1r/pp1bpppp/8/1Np5/Q1P5/8/PP1P1PPP/R1B1R1K1 w kq - 0 1", "Nd6#"],
    ["sacrifice", "kr6/1pR4p/p4R2/n7/P3p3/3rB3/6PP/6K1 w - - 1 1", "Rxa6+ bxa6 Ra7#"],
    ["promotion", "1R6/P7/6p1/7p/2q5/7k/K7/8 w - - 2 1", "Rb3+ Kg4 a8=Q"],
    ["mate", "2r2rk1/5ppp/bq2p3/p2pP1N1/Pb1p2P1/1P2P2P/2QN4/2R1K2R w K - 0 1", "Qxh7#"],
  ])("a %s", (id, fen, sans) => {
    expect(ideasOf(fen, sans.split(" "))).toContain(id);
  });

  /* Lichess labels its puzzles; a tactic we name should be one they do too. */
  test.each([
    ["fork", ["fork"]], ["pin", ["pin"]], ["sacrifice", ["sacrifice"]], ["promotion", ["promotion", "underPromotion"]],
    ["smothered", ["smotheredMate"]], ["discovered", ["discoveredAttack", "discoveredCheck", "doubleCheck"]],
  ])("'%s' agrees with Lichess's labels at least 8 times in 10", (id, themes) => {
    const named = LICHESS.puzzles.filter((p) => ideasOf(p.fen, p.moves).includes(id));
    expect(named.length).toBeGreaterThan(2);
    expect(named.filter((p) => p.themes.some((t) => themes.includes(t))).length / named.length).toBeGreaterThan(0.8);
  });

  test("every puzzle gets one or two names the game knows", () => {
    for (const p of LICHESS.puzzles.slice(0, 200)) {
      const ideas = ideasOf(p.fen, p.moves);
      expect([1, 2]).toContain(ideas.length);
      for (const id of ideas) expect(IDEAS[id]).toBeTruthy();
    }
  });

  test("a floor's tactics are counted, the most telling first", () => {
    expect(tally(["mate", "fork", "mate"]).map((x) => [x.name, x.n])).toEqual([["Fork", 1], ["Checkmate", 2]]);
  });
});

describe("why a wrong move was wrong", () => {
  test("a piece left where nobody can take back", () => {
    expect(whyWrong("4k3/8/8/3p4/4Q3/8/8/4K3 b - - 0 1", "dxe4")).toBe("Your queen was undefended.");
  });
  test("a guarded piece taken by something cheaper", () => {
    expect(whyWrong("4k3/8/8/3p4/4R3/3P4/8/4K3 b - - 0 1", "dxe4")).toBe("Their pawn could take your rook.");
  });
  test("a fork, a mate, a threat, and nothing in particular", () => {
    expect(whyWrong("4k3/8/8/8/1n6/8/8/R3K3 b - - 0 1", "Nc2+")).toBe("Their knight attacks your king and your rook at once.");
    expect(whyWrong("r5k1/8/8/8/8/8/5PPP/6K1 b - - 0 1", "Ra1#")).toBe("It let the enemy checkmate your king.");
    expect(whyWrong("4k3/7p/8/6N1/8/8/8/4K3 b - - 0 1", "h6", 38)).toBe("It left your knight in danger.");
    expect(whyWrong("4k3/7p/8/8/8/8/8/4K3 b - - 0 1", "h6")).toMatch(/off the hook/);
  });
});

test("a run opens on captures that are checkmate", () => {
  const rows = [
    ["a", 600, "6k1/5ppp/8/8/8/8/8/R5K1 b - - 0 1", "g8h8 a1a8"],
    ["b", 600, "1r4k1/5ppp/8/8/8/8/8/1R4K1 b - - 0 1", "g8h8 b1b8"],
  ].map(lightRow);
  expect(showyRows(rows).map((r) => r.id)).toEqual(["b"]);
  expect(expandPuzzle(rows[1]).moves).toEqual(["Rxb8#"]);
});

test("the blow that punishes a mistake is slower, but still under a second and a half", async () => {
  const { BEATS, beatOf } = await import("./pieces/timing");
  for (const kind of Object.keys(BEATS)) {
    const b = beatOf(kind, "full", "punish");
    expect(b.lead + b.hold + b.tail).toBeGreaterThan(attackMs(kind));
    expect(b.lead + b.hold + b.tail).toBeLessThan(1500);
  }
});
