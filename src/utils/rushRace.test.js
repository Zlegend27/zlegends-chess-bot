import { afterEach, describe, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import { racePath, raceResult, raceScoreAt, readRace, withoutRace } from "./rushRace";
import { createRushFeed } from "./rushFeed";

const entry = (id, rating, ok, at) => ({ puzzle: { id, rating }, ok, at });
const LOG = [entry("abcde", 410, true, 3.2), entry("0Zz9a", 700, false, 61.04), entry("QQQQQ", 2900, true, 179.9)];
const path = (over = {}) => racePath({ log: LOG, set: "b", seconds: 180, name: "Sam & Zoë", ...over });
const read = (p) => readRace(p.slice(p.indexOf("?")));

afterEach(() => vi.unstubAllGlobals());

describe("a race link", () => {
  test("carries the run: puzzles, results, times, clock and name", () => {
    expect(read(path())).toEqual({
      name: "Sam & Zoë", set: "b", seconds: 180, solved: 2,
      rows: [
        { id: "abcde", bucket: 400, ok: true, at: 3.2 },
        { id: "0Zz9a", bucket: 700, ok: false, at: 61 },
        { id: "QQQQQ", bucket: 2500, ok: true, at: 179.9 },
      ],
    });
    expect(read(path({ seconds: null })).seconds).toBeNull();
  });

  test("names follow the leaderboard's rules", () => {
    expect(path({ name: "" })).not.toContain("by=");
    expect(read(path({ name: "" })).name).toBe("Your friend");
    expect(read(path({ name: "sh1t" })).name).toBe("Player");
    expect(read(path({ name: "x".repeat(90) })).name).toHaveLength(24);
  });

  test("a broken or made-up link is just a normal Rush", () => {
    const code = new URLSearchParams(path().split("?")[1]).get("race");
    const bad = ["", "1", code.slice(0, -1), "2" + code.slice(1), "19" + code.slice(2), code + code.slice(3), code.replace("abcde", "ab<de"),
      code.slice(0, -2) + "__", "101" + "abcde000", "101" + ["aaaaa", "bbbbb", "ccccc", "ddddd"].map((id) => id + "000").join("") + "eeeee100"];
    for (const c of bad) expect(readRace("?race=" + encodeURIComponent(c))).toBeNull();
    expect(readRace("")).toBeNull();
    expect(racePath({ log: [], set: "", seconds: 60 })).toBeNull();
    expect(path({ log: [entry("odd-id", 400, true, 1)] })).toBeNull();
  });

  test("comes off the address without touching the rest", () => {
    expect(withoutRace("?a=1&by=Sam&race=1")).toBe("?a=1");
    expect(withoutRace("?by=Sam&race=1")).toBe("");
    expect(withoutRace("?by=Sam")).toBe("?by=Sam");
  });
});

test("the friend's score climbs as it did", () => {
  const race = read(path());
  expect([0, 3.1, 3.2, 100, 180].map((t) => raceScoreAt(race, t))).toEqual([0, 0, 1, 1, 2]);
  expect([1, 2, 3].map((n) => raceResult(race, n))).toEqual(["Sam & Zoë wins", "A tie with Sam & Zoë", "You beat Sam & Zoë!"]);
});

test("a race serves the friend's puzzles in order whatever the score, then carries on in the same set", async () => {
  const fetched = [];
  vi.stubGlobal("fetch", async (url) => {
    fetched.push(String(url));
    return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(new URL("../../public" + url, import.meta.url), "utf8")) };
  });
  const first = createRushFeed(), log = [];
  for (let i = 0; i < 12; i++) log.push({ puzzle: await first.next(i), ok: i !== 5, at: i * 4 });
  const race = read(racePath({ log, set: first.set, seconds: 60, name: "Sam" }));
  const second = createRushFeed(race);
  const got = [];
  for (let i = 0; i < 12; i++) got.push((await second.next(0)).id);
  expect(got).toEqual(log.map((l) => l.puzzle.id));
  const extra = await second.next(12);
  expect(got).not.toContain(extra.id);
  expect(fetched.every((u) => u.endsWith(first.set + ".json"))).toBe(true);
});
