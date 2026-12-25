import { describe, it, expect } from "vitest";
import { createEngine } from "../engine/chessEngine";
import { parseUtterance } from "./blindChess";
import { hearUtterance, isWholeMove } from "./moveHearing";

const at = (fen) => { const e = createEngine(); if (fen) e.loadFen(fen); return e; };
const hear = (e, ...texts) => hearUtterance(e, texts.map((t) => (typeof t === "string" ? { text: t, confidence: 0.9 } : t)));
const sans = (r) => (r.matches || []).map((m) => m.san).sort();
const TWO_KNIGHTS = "rnbqkbnr/pppppppp/8/8/8/8/PPPNPPPP/R1BQKBNR w KQkq - 0 1";
/* 1.e4 e5 2.Nf3 Nc6: the bishop has b5 but not d5. */
const ITALIAN = "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3";

describe("words the browser gets wrong", () => {
  it.each([
    ["night of three", "Nf3"],
    ["knight off three", "Nf3"],
    ["night if 3", "Nf3"],
    ["night 2f3", "Nf3"],
    ["nightf3", "Nf3"],
    ["light f3", "Nf3"],
    ["9 F3", "Nf3"],
    ["night to see three", "Nc3"],
    ["pond E4", "e4"],
    ["spawn e4", "e4"],
    ["before", "b4"],
    ["knight to s3", "Nf3"],
  ])("plays '%s' as %s", (said, san) => {
    const r = hear(at(), said);
    expect(r.kind).toBe("move");
    expect(r.sure).toBe(true);
    expect(sans(r)).toEqual([san]);
  });

  it("asks when two moves sound alike: 'night at three'", () => {
    const r = hear(at(), "night at three");
    expect(r.kind).toBe("choose");
    expect(sans(r)).toEqual(["Na3", "Nf3"]);
  });

  it("a bare square is the pawn move", () => {
    expect(sans(hear(at(), "f3"))).toEqual(["f3"]);
  });

  it("asks for the square when only the piece came through", () => {
    expect(hear(at(ITALIAN), "bishop").kind).toBe("where");
    expect(hear(at(), "923").kind).not.toBe("unknown");
  });

  it("never plays something else for a clear but impossible square", () => {
    const r = hear(at(ITALIAN), "bishop d5");
    expect(r.kind).toBe("choose");
    expect(sans(r)).toContain("Bb5");
    expect(hear(at(), "queen to h5").matches).toHaveLength(0);
  });

  it("'queen takes bishop' needs no square", () => {
    const e = at("4k3/8/8/3b4/8/8/8/3QK3 w - - 0 1");
    expect(sans(hear(e, "queen takes bishop"))).toEqual(["Qxd5"]);
  });

  it("says so when that piece can't move", () => {
    expect(hear(at(), "queen takes king").kind).toBe("stuck");
  });

  it("doesn't turn chatter into moves", () => {
    for (const t of ["banana sandwich", "what time is dinner", "I think so", "hello there"]) {
      expect(hear(at(), t).kind).toBe("unknown");
    }
  });
});

describe("the browser's other guesses", () => {
  it("uses a later guess when the first is nonsense", () => {
    const r = hear(at(), "nice tree", "Nike tree", "knight c3");
    expect(sans(r)).toEqual(["Nc3"]);
  });
  it("a shaky first guess offers both moves", () => {
    const r = hear(at(), { text: "d4", confidence: 0.3 }, { text: "b4", confidence: 0.3 });
    expect(r.kind).toBe("choose");
    expect(sans(r)).toEqual(["b4", "d4"]);
  });
  it("no score (Android reports 0) isn't a shaky guess", () => {
    expect(hear(at(), { text: "knight f3", confidence: 0 }).sure).toBe(true);
  });
  it("a clear command stays a command", () => {
    expect(hear(at(), "repeat", "e4").command).toBe("repeat");
  });
});

describe("typed moves", () => {
  it.each([["Nf3", "Nf3"], ["nf3", "Nf3"], ["e4", "e4"], ["knight f3", "Nf3"]])("%s", (text, san) => {
    expect(sans(hearUtterance(at(), [{ text }], { typed: true }))).toEqual([san]);
  });
  it("bxc3 is the pawn, Bxc3 the bishop", () => {
    const e = at("4k3/8/8/8/8/2n5/1P1B4/4K3 w - - 0 1");
    const typed = (text) => sans(hearUtterance(e, [{ text }], { typed: true }));
    expect(typed("bxc3")).toEqual(["bxc3"]);
    expect(typed("Bxc3")).toEqual(["Bxc3"]);
  });
});

describe("saying which piece", () => {
  it("'knight g to f3' is the g knight, not a move from g2", () => {
    expect(parseUtterance(at(TWO_KNIGHTS), "knight g to f3").matches).toHaveLength(1);
  });
  it("'b takes c3' is the b pawn", () => {
    const e = at("4k3/8/8/8/8/2n5/1P1B4/4K3 w - - 0 1");
    expect(sans(parseUtterance(e, "b takes c3"))).toEqual(["bxc3"]);
    expect(sans(parseUtterance(e, "bishop takes c3"))).toEqual(["Bxc3"]);
  });
});

describe("isWholeMove", () => {
  it("waits for the square", () => {
    expect(isWholeMove(at(), "knight to")).toBe(false);
    expect(isWholeMove(at(), "knight to f3")).toBe(true);
  });
});
