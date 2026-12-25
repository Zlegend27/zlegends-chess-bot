import { describe, expect, test } from "vitest";
import { GAME_LINES, MAX_LINE, gameLineBank, pickGameLine, pickOpeningLine, pickPostGameLine } from "./botLines";

const quiet = { botId: "rank", playerSan: "Nf3", botSan: "Nc6", ply: 20, gap: 4 };

describe("the bot's lines", () => {
  test("every line fits his card, shows no rating and doesn't mention a step ahead", () => {
    for (const line of Object.values(GAME_LINES).flat()) {
      expect(line.length, line).toBeLessThanOrEqual(MAX_LINE);
      expect(line).not.toMatch(/\d{3,}|elo|step (ahead|above)/i);
    }
  });

  test("lines after a game fit too", () => {
    const result = { winner: 1 };
    const cases = [{ isDraw: true }, { playerWon: true, youDiff: 0 }, { playerWon: true, youDiff: -3 }, { youDiff: 5 }, { youDiff: 0 }, { youDiff: 0, lostLeadMove: 104 }];
    for (const c of cases) for (let i = 0; i < 40; i++) {
      const line = pickPostGameLine({ result, styleLabel: "Aggressive", ...c });
      expect(line.length, line).toBeLessThanOrEqual(MAX_LINE);
    }
  });

  test("nothing is repeated until its bank runs out", () => {
    const said = new Set();
    const lines = GAME_LINES.even.map(() => pickGameLine("even", said));
    expect(new Set(lines).size).toBe(GAME_LINES.even.length);
    expect(GAME_LINES.even).toContain(pickGameLine("even", said));
  });

  test("each bot opens in his own way", () => {
    expect(GAME_LINES.openingDumb).toContain(pickOpeningLine({ botId: "dumb", games: 0 }));
    expect(GAME_LINES.opening).toContain(pickOpeningLine({ games: 0 }));
    expect(GAME_LINES.openingRank).toContain(pickOpeningLine({ botId: "rank", games: 0 }));
  });
});

describe("what he reacts to", () => {
  test("a queen can't wait, a smaller piece can", () => {
    expect(gameLineBank({ ...quiet, gap: 2, botSan: "Bxd1", taken: [5, 1], takenBefore: [1] })).toBe("tookQueen");
    expect(gameLineBank({ ...quiet, gap: 2, playerSan: "Bxd8", lost: [5], lostBefore: [] })).toBe("lostQueen");
    expect(gameLineBank({ ...quiet, gap: 2, botSan: "Bxf3", taken: [2], takenBefore: [] })).toBeNull();
    expect(gameLineBank({ ...quiet, botSan: "Bxf3", taken: [2], takenBefore: [] })).toBe("tookPiece");
  });

  test("a second piece of the same kind counts", () => {
    expect(gameLineBank({ ...quiet, playerSan: "Rxc6", lost: [2, 2, 1], lostBefore: [2, 1] })).toBe("lostPiece");
  });

  /* A promoted pawn leaves the board, so it looks captured. */
  test("the player's promotion isn't his capture", () => {
    expect(gameLineBank({ ...quiet, playerSan: "a8=Q", taken: [1], takenBefore: [] })).toBe("youPromoted");
  });

  test("a check gets its own line, or small talk", () => {
    expect(gameLineBank({ ...quiet, botSan: "Qh4+", roll: 0.9 })).toBe("gaveCheck");
    expect(gameLineBank({ ...quiet, botSan: "Qh4+", roll: 0.1 })).toBe("even");
  });

  test("small talk only fills a silence, and follows the game", () => {
    expect(gameLineBank(quiet)).toBeNull();
    expect(gameLineBank({ ...quiet, gap: 8 })).toBe("even");
    expect(gameLineBank({ ...quiet, gap: 8, edge: 3 })).toBe("winning");
    expect(gameLineBank({ ...quiet, gap: 8, edge: -3 })).toBe("losing");
    expect(gameLineBank({ ...quiet, gap: 8, botId: "dumb" })).toBe("dumb");
  });
});
