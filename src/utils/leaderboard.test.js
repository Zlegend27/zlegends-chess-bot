import { describe, expect, test } from "vitest";
import { periodStart, wallEntry } from "./leaderboard";

test("today starts at the player's midnight and the week on their Monday", () => {
  const thursday = new Date(2026, 11, 24, 22, 30), sunday = new Date(2026, 11, 27, 9), monday = new Date(2026, 11, 21);
  expect(periodStart("day", thursday)).toBe(new Date(2026, 11, 24).toISOString());
  expect(periodStart("week", thursday)).toBe(monday.toISOString());
  expect(periodStart("week", sunday)).toBe(monday.toISOString());
  expect(periodStart("week", monday)).toBe(monday.toISOString());
  expect(periodStart("all", thursday)).toBeNull();
});

describe("the Wall of Fame", () => {
  const row = { display_name: "Ann", player_color: -1, moves: ["f3", "e5", "g4", "Qh4#"], wins: 1, created_at: "2026-12-25T00:00:00Z" };
  test("a real checkmate by the player is shown, with its game", () => {
    expect(wallEntry(row)).toEqual({ display_name: "Ann", wins: 1, created_at: row.created_at, color: -1, moves: row.moves });
  });
  test("a game that isn't one isn't", () => {
    expect(wallEntry({ ...row, player_color: 1 })).toBeNull();
    expect(wallEntry({ ...row, moves: ["f3", "e5"] })).toBeNull();
    expect(wallEntry({ ...row, moves: ["f3", "Qh4#"] })).toBeNull();
    expect(wallEntry({ ...row, moves: "x" })).toBeNull();
  });
});
