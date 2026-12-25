import { expect, test } from "vitest";
import { periodStart } from "./leaderboard";

test("today starts at the player's midnight and the week on their Monday", () => {
  const thursday = new Date(2026, 11, 24, 22, 30), sunday = new Date(2026, 11, 27, 9), monday = new Date(2026, 11, 21);
  expect(periodStart("day", thursday)).toBe(new Date(2026, 11, 24).toISOString());
  expect(periodStart("week", thursday)).toBe(monday.toISOString());
  expect(periodStart("week", sunday)).toBe(monday.toISOString());
  expect(periodStart("week", monday)).toBe(monday.toISOString());
  expect(periodStart("all", thursday)).toBeNull();
});
