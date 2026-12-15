import { describe, test, expect } from "vitest";
import { codeFromUrl, isNewer } from "./kidPlay";

describe("Play a grown-up", () => {
  test("the room code comes from ?play=, tidied up", () => {
    expect(codeFromUrl("?play=abc234")).toBe("ABC234");
    expect(codeFromUrl("?play= ab-c2 34 ")).toBe("ABC234");
    expect(codeFromUrl("?play=ab")).toBeNull();
    expect(codeFromUrl("")).toBeNull();
  });

  const base = { code: "ABC234", gameId: 1, kidColor: 1, moves: ["e4"], ver: 3, by: "kid" };
  test("the copy changed last wins when the two devices meet", () => {
    expect(isNewer({ ...base, ver: 4, moves: ["e4", "e5"] }, base, "kid")).toBe(true);
    expect(isNewer({ ...base, ver: 2, moves: [] }, base, "kid")).toBe(false);
  });

  test("a tie (both changed at once) goes to the grown-up's copy", () => {
    const grownUps = { ...base, moves: ["d4"], by: "grownup" };
    expect(isNewer(grownUps, base, "kid")).toBe(true);
    expect(isNewer(base, grownUps, "grownup")).toBe(false);
  });

  test("another room's game, or a broken one, is ignored", () => {
    expect(isNewer({ ...base, ver: 9, code: "ZZZZZZ" }, base, "kid")).toBe(false);
    expect(isNewer({ ...base, ver: 9, moves: null }, base, "kid")).toBe(false);
  });
});
