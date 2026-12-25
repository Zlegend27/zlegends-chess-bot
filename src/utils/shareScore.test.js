import { describe, it, expect } from "vitest";
import { dailyShareText, rushShareText } from "./shareScore";
import { RUSH_DURATIONS } from "./rushDurations";

describe("shared puzzle results", () => {
  it("mentions a daily streak only once there is one", () => {
    expect(dailyShareText(0)).toBe("I solved today's chess puzzle. Can you?");
    expect(dailyShareText(1)).toBe("I solved today's chess puzzle. Can you?");
    expect(dailyShareText(4)).toBe("I solved today's chess puzzle, 4 days in a row. Can you?");
  });

  it("names the Rush that was played", () => {
    expect(RUSH_DURATIONS.map((d) => rushShareText(12, d.seconds))).toEqual([
      "I solved 12 chess puzzles in a 1-minute Puzzle Rush. Can you beat that?",
      "I solved 12 chess puzzles in a 3-minute Puzzle Rush. Can you beat that?",
      "I solved 12 chess puzzles in a 5-minute Puzzle Rush. Can you beat that?",
      "I solved 12 chess puzzles in Puzzle Rush with no clock. Can you beat that?",
    ]);
    expect(rushShareText(1, 60)).toContain("1 chess puzzle in");
    expect(rushShareText(12, 180, true)).toBe("I solved 12 chess puzzles in a 3-minute Puzzle Rush. Race me on the same ones?");
  });
});
