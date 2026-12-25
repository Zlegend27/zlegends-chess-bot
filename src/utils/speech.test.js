import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRecognizer, createSpeaker, readResults } from "./speech";

const result = (isFinal, ...alts) => Object.assign(alts.map(([transcript, confidence]) => ({ transcript, confidence })), { isFinal });

describe("readResults", () => {
  it("Android's growing repeats don't pile up", () => {
    expect(readResults([result(true, ["knight", 0]), result(true, ["knight to f3", 0])])[0].text).toBe("knight to f3");
  });
  it("joins real parts and keeps the other guesses", () => {
    const g = readResults([result(true, ["knight", 0.9]), result(true, ["f3", 0.8], ["s3", 0.4])]);
    expect(g.map((x) => x.text)).toEqual(["knight f3", "knight s3"]);
  });
});

describe("createRecognizer", () => {
  let made, log, rec;
  beforeEach(() => {
    vi.useFakeTimers();
    made = []; log = [];
    vi.stubGlobal("window", {
      SpeechRecognition: class {
        constructor() { made.push(this); }
        start() { this.onstart?.(); }
        stop() { this.stopped = true; }
        abort() { this.aborted = true; }
      },
    });
    rec = createRecognizer({
      onResult: (t, c, g) => log.push(["result", t, g.length]),
      onInterim: (t) => log.push(["interim", t]),
      onEnd: () => log.push(["end"]),
      onError: (e) => log.push(["error", e]),
      isDone: (t) => t === "knight f3",
    });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("gives the final answer once, with every guess", () => {
    rec.start();
    made[0].onresult({ results: [result(true, ["knight f3", 0.9], ["night f3", 0.5])] });
    made[0].onend();
    expect(log).toEqual([["end"], ["result", "knight f3", 2]]);
    expect(rec.active).toBe(false);
  });
  it("uses the words so far when no final answer ever comes (iPhone)", () => {
    rec.start();
    made[0].onresult({ results: [result(false, ["knight f3", 0])] });
    vi.advanceTimersByTime(2000);
    expect(made[0].stopped).toBe(true);
    expect(log.at(-1)).toEqual(["result", "knight f3", 1]);
  });
  it("gives an unfinished move time to be finished", () => {
    rec.start();
    made[0].onresult({ results: [result(false, ["knight", 0])] });
    vi.advanceTimersByTime(2000);
    expect(log).toEqual([["interim", "knight"]]);
  });
  it("a tap right after stopping listens again; the old listen is ignored", () => {
    rec.start(); rec.stop(); rec.start();
    expect(made).toHaveLength(2);
    made[0].onresult({ results: [result(true, ["e4", 0.9])] });
    made[0].onend();
    expect(rec.active).toBe(true);
    expect(log).toEqual([["end"]]);
  });
  it("says so when nothing was heard", () => {
    rec.start(); made[0].onend();
    expect(log).toEqual([["end"], ["error", "no-speech"]]);
  });
  it("a blocked microphone isn't asked again until reset", () => {
    rec.start(); made[0].onerror({ error: "not-allowed" });
    rec.start();
    expect(made).toHaveLength(1);
    rec.resetBlock(); rec.start();
    expect(made).toHaveLength(2);
  });
});

describe("createSpeaker", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("a sentence waiting its turn is dropped by cancel", async () => {
    const said = [];
    const u = [];
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(t) { this.text = t; } });
    vi.stubGlobal("window", { speechSynthesis: { getVoices: () => [{ name: "x", lang: "en-US" }], speak: (x) => { said.push(x.text); u.push(x); }, cancel: () => u.forEach((x) => x.onend()) } });
    const s = createSpeaker();
    s.speak("one"); const two = s.speak("two");
    await Promise.resolve(); await Promise.resolve();
    s.cancel();
    await two;
    expect(said).toEqual(["one"]);
  });
});
