import { afterEach, beforeEach, expect, test, vi } from "vitest";

/* A weak signal: some of the puzzle files never answer. Fresh modules each
   time, since files already fetched are kept. */
const START = "6k1/5ppp/8/8/8/8/5PPP/R5K1 b - - 0 1";
const rows = (from) => Array.from({ length: 30 }, (_, i) => [`${from}-${i}`, from + i * 10, START, "h7h6 a1a8", ""]);
const answers = (hangs) => vi.fn((url) => {
  const from = Number(/(\d+)[bc]?\.json/.exec(url)[1]);
  return hangs(from) ? new Promise(() => {}) : Promise.resolve({ ok: true, json: async () => rows(from) });
});
const feed = async () => (await import("./rushFeed")).createRushFeed();
/* Long enough for a promise chain and the 1.5 s waits, far under the 15 s a request may take. */
const within = async (promise, ms) => {
  const late = Symbol("late");
  const limit = new Promise((r) => setTimeout(r, ms, late));
  const settled = Promise.race([promise, limit]);
  await vi.advanceTimersByTimeAsync(ms);
  const got = await settled;
  expect(got).not.toBe(late);
  return got;
};

beforeEach(() => { vi.resetModules(); vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test("the next file hanging doesn't hold up the run: it goes on with what is here", async () => {
  vi.stubGlobal("fetch", answers((from) => from >= 700));
  const f = await feed();
  expect((await within(f.next(0), 100)).id).toMatch(/^400-/);
  const next = await within(f.next(6), 5000); // aims at 760: the 700 file never comes
  expect(next.moves.length).toBeGreaterThan(0);
});

test("with no file at all, the puzzles that come with the site are used", async () => {
  await import("./puzzles");
  vi.stubGlobal("fetch", answers(() => true));
  const first = await within((await feed()).next(0), 5000);
  expect(first.fen).toBeTruthy();
});

test("a file that answers is waited for no longer than it takes", async () => {
  vi.stubGlobal("fetch", answers(() => false));
  const f = await feed();
  for (const solved of [0, 5, 10, 20]) expect(await within(f.next(solved), 50)).toBeTruthy();
});
