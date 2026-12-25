import { describe, expect, test } from "vitest";
import { restoreGrades, reviewRow, reviewSummary, slipPlies } from "./savedReviews";

const moves = ["e4", "e5", "Qh5", "Nc6"];
const grades = ["book", "book", "mistake", "blunder"];
const detail = {
  scores: [20, -20, 30, 40, -10], scoreOk: [true, true, true, true, true],
  bestSans: [undefined, undefined, "Nf3", "Nf6"],
  plyScores: moves.map((_, i) => ({ before: 30, after: i === 2 ? -200 : 20 })),
};
const meta = { site: "chesscom", side: 1, opponent: "ellie", outcome: "loss", playedAt: 1700000000000 };
const row = (over = {}) => reviewRow({ moves, grades, detail, meta: { ...meta, ...over }, pgn: "1. e4 e5 2. Qh5 Nc6" });

describe("saved reviews", () => {
  test("counts only the player's own mistakes that have a better move", () => {
    expect(slipPlies(grades, detail.bestSans, 1)).toEqual([2]);
    expect(slipPlies(grades, detail.bestSans, -1)).toEqual([3]);
    expect(slipPlies(grades, detail.bestSans, null)).toEqual([2, 3]);
    expect(slipPlies(grades, [], 1)).toEqual([]);
    expect(row()).toMatchObject({ side: 1, mistakes: 1, outcome: "loss", opponent: "ellie", played_at: "2023-11-14T22:13:20.000Z" });
  });

  test("the same game has the same key, another game or side doesn't", () => {
    expect(row().game_key).toBe(row().game_key);
    expect(row({ side: -1 }).game_key).not.toBe(row().game_key);
    expect(row({ playedAt: 1700000001000 }).game_key).not.toBe(row().game_key);
  });

  test("a game played here is one saved game, from its own board or from Game History", () => {
    const here = { site: "zlegend", opponent: "Rank Bot" };
    expect(row({ ...here, playedAt: 1700000001000 }).game_key).toBe(row({ ...here, playedAt: 1700000009000 }).game_key);
  });

  test("a saved review comes back as it was, even after a trip through JSON", () => {
    const back = restoreGrades(JSON.parse(JSON.stringify(row())), moves);
    expect(back.grades).toEqual(grades);
    expect(back.detail.scores).toEqual(detail.scores);
    expect(back.detail.fens).toHaveLength(moves.length + 1);
    expect(slipPlies(back.grades, back.detail.bestSans, 1)).toEqual([2]);
  });

  test("grades that don't fit the game are thrown away", () => {
    expect(restoreGrades(row(), ["e4", "e5", "Qh5", "Nf6"])).toBeNull();
    expect(restoreGrades({ detail: {} }, moves)).toBeNull();
    expect(restoreGrades({ detail: { ...row().detail, scores: [1] } }, moves)).toBeNull();
  });

  test("accuracy runs oldest to newest, and practiced games are left out", () => {
    const r = (id, day, over) => ({ id, accuracy: day, mistakes: 2, practiced: false, played_at: `2026-12-${day}T00:00:00Z`, ...over });
    const s = reviewSummary([r("a", 20), r("b", 22, { practiced: true }), r("c", 21, { mistakes: 0 }), r("d", 19, { accuracy: null })]);
    expect(s).toEqual({ accuracy: [20, 21, 22], mistakes: 4, open: ["a", "d"] });
    expect(reviewSummary([])).toEqual({ accuracy: [], mistakes: 0, open: [] });
  });
});
