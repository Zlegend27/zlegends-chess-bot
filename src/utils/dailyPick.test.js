import { expect, test } from "vitest";
import data from "./puzzles-lichess.json";
import { dailyPick } from "./dailyPick";

test("the daily is never very easy or very hard, and changes difficulty from day to day", () => {
  const days = Array.from({ length: 365 }, (_, i) => dailyPick(data.puzzles, 20800 + i));
  expect(days.every((p) => p.rating >= 800 && p.rating <= 1600)).toBe(true);
  expect(new Set(days.map((p) => p.id)).size).toBe(365);
  for (let i = 0; i + 7 <= days.length; i += 7) {
    const week = days.slice(i, i + 7).map((p) => p.rating);
    expect(Math.max(...week) - Math.min(...week)).toBeGreaterThan(200);
  }
});

test("the same day gives the same puzzle, and an empty set gives none", () => {
  expect(dailyPick(data.puzzles, 20812)).toBe(dailyPick(data.puzzles, 20812));
  expect(dailyPick([], 1)).toBeNull();
});
