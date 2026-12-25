import { beforeEach, afterEach, describe, expect, test, vi } from "vitest";

let mode, workers;
class FakeWorker {
  constructor() { this.dead = false; workers.push(this); if (mode === "missing") setTimeout(() => this.onerror?.({ message: "404" }), 5); }
  terminate() { this.dead = true; }
  postMessage(job) { if (mode === "works") setTimeout(() => { if (!this.dead) this.onmessage({ data: { id: job.id, result: { san: job.moveList.at(-1) ?? "start" } } }); }, job.timeMs); }
}

let engineSearch;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }); // the search itself runs on the real clock
  vi.resetModules();
  workers = [];
  mode = "works";
  vi.stubGlobal("Worker", FakeWorker);
  ({ engineSearch } = await import("./searchWorker"));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("the homemade engine always answers", () => {
  test("its file is missing: a move is found on the page itself", async () => {
    mode = "missing";
    const search = engineSearch({ moveList: ["e4"], timeMs: 100 });
    await vi.advanceTimersByTimeAsync(10);
    expect((await search).san).toBeTruthy();
  });

  test("its worker goes quiet: the same, and the next search gets a new worker", async () => {
    mode = "quiet";
    const search = engineSearch({ moveList: [], timeMs: 100 });
    await vi.advanceTimersByTimeAsync(16000);
    expect((await search).move).toBeTruthy();
    mode = "works";
    const again = engineSearch({ moveList: ["e4"], timeMs: 100 });
    await vi.advanceTimersByTimeAsync(150);
    expect((await again).san).toBe("e4");
  });

  test("a new game doesn't wait for the old game's long think", async () => {
    const old = engineSearch({ moveList: ["e4"], timeMs: 12000 });
    await vi.advanceTimersByTimeAsync(500);
    const fresh = engineSearch({ moveList: ["d4"], timeMs: 200 });
    expect(await old).toBe(null);
    await vi.advanceTimersByTimeAsync(250);
    expect((await fresh).san).toBe("d4");
  });

  test("of several short searches asked for in a row, only the newest runs next", async () => {
    const searches = ["a", "b", "c"].map((san) => engineSearch({ moveList: [san], timeMs: 800 }));
    await vi.advanceTimersByTimeAsync(1700);
    expect((await Promise.all(searches)).map((r) => r?.san ?? null)).toEqual(["a", null, "c"]);
    expect(workers).toHaveLength(1);
  });
});
