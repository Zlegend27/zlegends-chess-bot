import { describe, it, expect } from "vitest";
import { askReferee, nextStep, readAnswer, turnBegan } from "./referee.js";

const MATE = ["f3", "e5", "g4", "Qh4#"];
const at = (moves, rest = {}) => ({ both: true, moves, w: 1000, b: 1000, age: 0, offer: null, winner: null, reason: null, ...rest });

describe("nextStep: what the database hears next", () => {
  it("records my move, with its time and the ending it makes", () => {
    expect(nextStep({ state: at(["f3", "e5"]), moves: ["f3", "e5", "g4"], myColor: 1, spent: { 2: 1234.6 } }))
      .toEqual({ fn: "pvp_move", args: { ply: 2, san: "g4", spent: 1235, ending: null } });
    expect(nextStep({ state: at(MATE.slice(0, 3)), moves: MATE, myColor: -1, over: { reason: "Checkmate", winner: -1 } }).args)
      .toMatchObject({ ply: 3, ending: "Checkmate" });
  });
  it("records my move before what I pressed after it", () => {
    expect(nextStep({ state: at([]), moves: ["f3"], myColor: 1, intent: "draw" }).fn).toBe("pvp_move");
    expect(nextStep({ state: at(["f3"]), moves: ["f3"], myColor: 1, intent: "draw" })).toMatchObject({ intent: "draw", args: { act: "draw", ply: 1 } });
  });
  it("owns up to a checkmate, and waits for a move of theirs that is missing", () => {
    expect(nextStep({ state: at(MATE.slice(0, 3)), moves: MATE, myColor: 1, over: { reason: "Checkmate", winner: -1 } }).args.act).toBe("mated");
    expect(nextStep({ state: at(["f3"]), moves: ["f3", "e5"], myColor: 1 }).args.act).toBe("look");
  });
});

describe("readAnswer: what the database says about my board", () => {
  it("brings the moves I missed", () => {
    expect(readAnswer(at(["f3", "e5"]), { moves: ["f3"], myColor: 1 })).toEqual({ adopt: ["f3", "e5"] });
    expect(readAnswer(at(["f3", "e5"]), { moves: ["f3", "e5", "g4"], myColor: 1 })).toEqual({});
    expect(readAnswer(at(["f3"]), { moves: ["d4"], myColor: 1 })).toEqual({ adopt: ["f3"] });
  });
  it("takes a real result", () => {
    expect(readAnswer(at(MATE, { winner: -1, reason: "Checkmate" }), { moves: MATE, myColor: 1 })).toEqual({ result: { winner: -1, reason: "Checkmate" }, dispute: false });
    expect(readAnswer(at(["f3"], { winner: 1, reason: "Opponent left" }), { moves: ["f3"], myColor: -1 }).dispute).toBeFalsy();
  });
  it("takes a checkmate they owned up to before my last move was recorded", () => {
    expect(readAnswer(at(MATE.slice(0, 3), { winner: -1, reason: "Checkmate" }), { moves: MATE, myColor: -1 })).toEqual({ result: { winner: -1, reason: "Checkmate" } });
  });
  it("disputes a checkmate that isn't, and a move that can't be played", () => {
    expect(readAnswer(at(["f3", "e5"], { winner: -1, reason: "Checkmate" }), { moves: ["f3", "e5"], myColor: 1 }).dispute).toBe(true);
    expect(readAnswer(at(["f3", "Qh4#"]), { moves: ["f3"], myColor: 1 }).dispute).toBe(true);
    expect(readAnswer(at(["f3", "Qh4#"], { winner: -1, reason: "Checkmate" }), { moves: ["f3"], myColor: 1 }).dispute).toBe(true);
  });
});

describe("askReferee", () => {
  const client = (answer) => ({ rpc: () => answer });
  it("tells a database without the file from one that can't be reached", async () => {
    expect(await askReferee(client(Promise.resolve({ error: { code: "PGRST202" } })), "x", {})).toEqual({ missing: true });
    expect(await askReferee(client(Promise.resolve({ error: { code: "", message: "Failed to fetch" } })), "x", {})).toEqual({ down: true });
    expect(await askReferee(client(Promise.reject(new Error("no"))), "x", {})).toEqual({ down: true });
    expect(await askReferee(client(Promise.resolve({ data: null })), "x", {})).toEqual({ state: null });
  });
});

describe("turnBegan", () => {
  it("keeps my own clock unless the database's is further off than the slack", () => {
    expect(turnBegan(1000, 9500, 2000, 10_000)).toBe(1000);
    expect(turnBegan(9000, 9000, 2000, 10_000)).toBe(1000);
    expect(turnBegan(1000, null, 2000, 10_000)).toBe(1000);
  });
  it("lets my clock wait for their move to be shown, but not for long", () => {
    expect(turnBegan(null, 1500, 2000, 10_000)).toBe(null);
    expect(turnBegan(null, 6000, 2000, 10_000)).toBe(4000);
  });
});
