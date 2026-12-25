import { beforeEach, afterEach, describe, expect, test, vi } from "vitest";

/* A stand-in for the engine's worker. `mode` says how it behaves. */
let mode, workers;
class FakeWorker {
  constructor() { this.listeners = []; this.dead = false; workers.push(this); }
  addEventListener(type, fn) { this.listeners.push(fn); }
  removeEventListener(type, fn) { this.listeners = this.listeners.filter((l) => l !== fn); }
  say(data) { if (!this.dead) [...this.listeners].forEach((l) => l({ data })); }
  terminate() { this.dead = true; }
  postMessage(m) {
    if (m === "isready" && mode !== "never starts") setTimeout(() => this.say("readyok"), 10);
    if (m.startsWith("go") && mode === "works") setTimeout(() => { this.say("info depth 5 score cp 30 pv e2e4"); this.say("bestmove e2e4"); }, 10);
  }
}

let sf;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  workers = [];
  mode = "works";
  vi.stubGlobal("Worker", FakeWorker);
  sf = await import("./stockfishEngine");
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const settle = async (promise, ms) => {
  const done = promise.then((value) => ({ value }), (error) => ({ error: error.message }));
  await vi.advanceTimersByTimeAsync(ms);
  return Promise.race([done, Promise.resolve("still waiting")]);
};

describe("Stockfish never keeps a game waiting for good", () => {
  test("answers when all is well", async () => {
    expect((await settle(sf.stockfishBestMove("fen", 1500), 100)).value.uci).toBe("e2e4");
  });

  test("an engine that goes quiet is replaced, and the next search works", async () => {
    await settle(sf.warmUpStockfish(), 100);
    mode = "goes quiet";
    const first = sf.stockfishAnalyze("fen");
    const second = sf.stockfishAnalyze("fen");
    expect(await settle(first, 6005)).toEqual({ error: "Stockfish stopped answering" });
    mode = "works";
    expect((await settle(second, 7000)).value.uci).toBe("e2e4");
    expect(workers.filter((w) => !w.dead)).toHaveLength(1);
  });

  test("an engine that crashes mid-search ends that search at once", async () => {
    await settle(sf.warmUpStockfish(), 100);
    mode = "goes quiet";
    const search = sf.stockfishBestMove("fen", 1500);
    await vi.advanceTimersByTimeAsync(50);
    workers[0].onerror({ message: "out of memory" });
    expect(await settle(search, 10)).toEqual({ error: "out of memory" });
    expect(sf.isStockfishWarm()).toBe(false);
  });

  test("a bot's move doesn't wait for a download that never ends", async () => {
    mode = "never starts";
    expect(await settle(sf.stockfishBestMove("fen", 1500), 16000)).toEqual({ error: "Stockfish is still loading" });
  });
});
