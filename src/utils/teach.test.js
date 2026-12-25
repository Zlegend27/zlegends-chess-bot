import { describe, expect, it } from "vitest";
import { TACTICS, coachText, goalText, nextMoveOf, solvedText, spotText } from "./teach.js";
import { encodeThemes, themeName } from "./puzzleThemes.js";
import { PUZZLES } from "./puzzles.js";
import { trainingNote } from "./training.js";

const fork = { id: "x", fen: "r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1", moves: ["Nc7+", "Kd7", "Nxa8"], themes: "f" };
const at = (over) => coachText({ puzzle: fork, moves: [], solved: false, solutionShown: false, why: null, hints: 0, ...over });

describe("what Zlegend2700 says in training", () => {
  it("has a goal, a hint and a reason for every tactic", () => {
    const all = "mateIn1 smotheredMate backRankMate mateIn2 mateIn3 fork pin skewer doubleCheck discoveredAttack trappedPiece hangingPiece deflection attraction capturingDefender intermezzo sacrifice promotion advancedPawn defensiveMove quietMove exposedKing endgame";
    for (const code of encodeThemes(all)) {
      expect(themeName(code)).toBeTruthy();
      expect(TACTICS[code].goal && TACTICS[code].spot && TACTICS[code].why, code).toBeTruthy();
    }
  });
  it("names the tactic, then hints, then shows the piece, never the move", () => {
    expect(at()).toBe(TACTICS.f.goal);
    expect(at({ hints: 1 })).toBe(TACTICS.f.spot);
    expect(at({ hints: 2 })).toBe("It's this knight. Where does it go?");
    expect(nextMoveOf(fork, ["Nc7+"])).toBeNull();
  });
  it("explains a wrong move before anything else, and the solution move by move", () => {
    expect(at({ hints: 2, why: "Black answers Kd8 and holds on. There was much more to win." })).toBe("They answer Kd8 and hold on. There was much more to win.");
    expect(at({ solutionShown: true, moves: ["Nc7+"] })).toBe("Your knight goes to c7, check.");
    expect(at({ solutionShown: true, moves: ["Nc7+", "Kd7"] })).toBe("Their king goes to d7.");
  });
  it("says what the tactic hit and what it won", () => {
    expect(at({ solved: true, moves: fork.moves })).toBe("That's the fork: your knight hits the king and the rook at once. They can't save both. That wins a rook.");
  });
  it("doesn't count a trade as a win, or a piece about to be taken back", () => {
    const trade = { fen: "3rk3/8/8/3n4/8/8/8/3RK3 w - - 0 1", moves: ["Rxd5"], themes: "" };
    expect(solvedText(trade, trade.moves)).toBe("");
    const back = { before: "3qk3/8/8/3N4/8/8/8/3RK3 b - - 0 1", lead: "d8d5", fen: "4k3/8/8/3q4/8/8/8/3RK3 w - - 0 2", moves: ["Rxd5"], themes: "" };
    expect(solvedText(back, back.moves)).toBe("That wins 6 pawns' worth.");
  });
  it("goes back to what they played in their own game", () => {
    const own = { fen: fork.fen, moves: ["Nc7+"], training: { from: "Sam", played: "Nf4", kind: "missed", tactic: "f" } };
    expect(goalText(own)).toBe("This is from your game with Sam. You played Nf4. Find something better.");
    expect(spotText(own)).toBe(TACTICS.f.spot);
    expect(solvedText(own, own.moves, { missed: "Black answers Kd7. That's checkmate." })).toBe("That's the fork: your knight hits the king and the rook at once. They can't save both. In the game you played Nf4. They answer Kd7. That's checkmate.");
    /* Training saved before the played move was kept with it. */
    expect(goalText({ ...own, training: { from: "Sam" } })).toBe("This is from your game with Sam. Find the best move.");
  });
  it("has something to say about every bundled puzzle", () => {
    for (const p of PUZZLES.slice(0, 200)) expect(goalText(p) + spotText(p) + solvedText(p, p.moves)).not.toMatch(/undefined|NaN/);
  });
});

describe("the card on Learn", () => {
  it("says what's waiting", () => {
    const t = { finding: { id: "hung" }, solved: 0, of: 0, done: false, misses: 3 };
    expect(trainingNote(t)).toBe("Five puzzles for keeping your pieces safe.");
    expect(trainingNote({ ...t, solved: 2, of: 5 })).toBe("2 of 5 solved today.");
    expect(trainingNote({ ...t, solved: 5, of: 5, done: true })).toBe("3 puzzles to get back.");
    expect(trainingNote({ ...t, finding: null, misses: 0 })).toBe("Puzzles picked from your own games.");
  });
});
