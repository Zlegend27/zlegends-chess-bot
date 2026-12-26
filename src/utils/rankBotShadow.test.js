import { describe, test, expect } from "vitest";
import { MATE_EVAL } from "./reviewScoring";
import {
  eloFor, expectedReplyLoss, isClosing, isLeadLost, isSwindling, isTrusted, learnFromMove, levelsFor, mistakeFor, newGameState, rankSwindles, swindleOptions,
  nextPace, optionsFor, phaseFor, pickOpening, plainMoves, barFor, rankOptions, stepFor, countShowTurn, humanMoves, humanPull, isNewGame,
  lostLeadMove, noteTurn, showLead, soundOptions, steerValue, targetFor, thinkTimeFor,
} from "./rankBotShadow";

const line = (uci, score, material = 0) => ({ uci, score, material });
const safe = () => false;
const full = (cost) => new Array(40).fill(cost);

describe("reading the player", () => {
  test("a move that lets the lead grow counts as a mistake of that size", () => {
    const state = { ...newGameState(), expected: 100, expectedPly: 20 };
    learnFromMove(state, 180, 22);
    expect(state.recent).toEqual([80]);
  });

  test("a takeback measures nothing", () => {
    const state = { ...newGameState(), expected: 100, expectedPly: 20 };
    learnFromMove(state, 500, 20);
    expect(state.recent).toEqual([]);
  });

  test("huge blunders count only up to a limit", () => {
    const state = { ...newGameState(), expected: 0, expectedPly: 20 };
    learnFromMove(state, 2000, 22);
    expect(state.recent).toEqual([300]);
  });

  test("moves in a decided game aren't counted", () => {
    const state = { ...newGameState(), expected: 500, expectedPly: 20 };
    learnFromMove(state, 700, 22);
    expect(state.recent).toEqual([]);
  });

  test("one blunder doesn't read as a collapse in skill", () => {
    expect(mistakeFor([...full(20).slice(1), 300])).toBeCloseTo(20, 6);
  });

  test("early on, the estimate leans on the starting guess", () => {
    expect(mistakeFor([])).toBeCloseTo(38, 6);
    expect(mistakeFor([0])).toBeLessThan(38);
  });

  test("the memory carries across games, and stays short", () => {
    const state = { ...newGameState({ recent: new Array(80).fill(10) }), expected: 0, expectedPly: 20 };
    learnFromMove(state, 50, 22);
    expect(state.recent).toHaveLength(80);
    expect(state.recent[79]).toBe(50);
    expect(newGameState({ recent: [5], peakElo: 1500 })).toMatchObject({ recent: [5], peakElo: 1500 });
  });

  test("the best level they've shown sticks, once it can be trusted", () => {
    const state = { ...newGameState({ recent: full(21) }), expected: 0, expectedPly: 20 };
    learnFromMove(state, 21, 22);
    expect(state.peakElo).toBeGreaterThan(2000);
    const few = { ...newGameState(), expected: 0, expectedPly: 20 };
    learnFromMove(few, 0, 22);
    expect(few.peakElo).toBe(0);
  });

  test("predictions aim above the estimate", () => {
    const levels = levelsFor({ recent: full(40), peakElo: 1500 });
    expect(levels.elo).toBeLessThan(1000);
    expect(levels.potential).toBe(1700);
    expect(levels.botElo).toBeGreaterThan(levels.potential);
  });

  test("bigger mistakes mean a lower rating, and the ends are held", () => {
    expect(eloFor(90)).toBe(470);
    expect(eloFor(10)).toBe(2735);
    expect(eloFor(45)).toBeLessThan(eloFor(30));
    expect(eloFor(38.5)).toBe(985);
  });

  test("one step is about one typical mistake, within limits", () => {
    expect(stepFor(40)).toBe(60);
    expect(stepFor(1)).toBe(25);
    expect(stepFor(400)).toBe(200);
  });

  test("the estimate is trusted only after enough moves", () => {
    expect(isTrusted({ recent: new Array(20).fill(10) })).toBe(false);
    expect(isTrusted({ recent: full(10) })).toBe(true);
  });

  test("the bot closes late, or once few pieces are left", () => {
    expect(isClosing(70, 66, 12)).toBe(true);
    expect(isClosing(40, 66, 6)).toBe(true);
    expect(isClosing(40, 66, 12)).toBe(false);
  });

  test("the closing move always falls in the same range", () => {
    expect(newGameState({}, () => 0).closePly).toBe(76);
    expect(newGameState({}, () => 0.999).closePly).toBe(99);
  });
});

describe("pace", () => {
  test("a slow search backs off, down to a limit", () => {
    expect(nextPace(1, 4000)).toBeCloseTo(0.7, 6);
    expect(nextPace(0.3, 4000)).toBe(0.3);
  });

  test("a quick search recovers, up to the full search", () => {
    expect(nextPace(0.5, 500)).toBeCloseTo(0.6, 6);
    expect(nextPace(1, 500)).toBe(1);
  });

  test("in between, it holds", () => {
    expect(nextPace(0.5, 2000)).toBe(0.5);
  });
});

describe("the lead", () => {
  test("it's lost when behind a step in position, or behind in material", () => {
    expect(isLeadLost(line("a", 40), 60)).toBe(true);
    expect(isLeadLost(line("a", 300, -1), 60)).toBe(true);
    expect(isLeadLost(line("a", 60, 0), 60)).toBe(false);
  });
});

describe("choosing what to consider", () => {
  test("with the lead lost, only the engine's move", () => {
    const lines = [line("a", 20), line("b", 18), line("c", -40)];
    expect(optionsFor(lines, 60, safe).map((l) => l.uci)).toEqual(["a"]);
    expect(optionsFor([line("a", 300, -1), line("b", 290, 2)], 60, safe).map((l) => l.uci)).toEqual(["a"]);
  });

  test("every other option keeps him a step ahead", () => {
    const lines = [line("a", 90), line("b", 70), line("c", 50)];
    expect(optionsFor(lines, 60, safe).map((l) => l.uci)).toEqual(["a", "b"]);
  });

  test("no option leaves him behind in material", () => {
    const lines = [line("a", 200, 1), line("b", 190, -1), line("c", 180, 0)];
    expect(optionsFor(lines, 60, safe).map((l) => l.uci)).not.toContain("b");
  });

  test("far ahead, the lead comes down but not all at once", () => {
    const lines = [line("a", 500), line("b", 420), line("c", 330), line("d", 200), line("e", 50)];
    expect(optionsFor(lines, 60, safe).map((l) => l.uci)).toEqual(["c"]);
  });

  test("in the opening, about level is enough, and every sound move near the best is an option", () => {
    const lines = [line("a", 30), line("b", 10), line("c", -5), line("d", -60)];
    /* Outside the opening, +30 is short of a step, so only the best move. */
    expect(optionsFor(lines, 60, safe).map((l) => l.uci)).toEqual(["a"]);
    expect(optionsFor(lines, 60, safe, "opening").map((l) => l.uci)).toEqual(["a", "b", "c"]);
    expect(isLeadLost(line("a", 30), 60)).toBe(true);
    expect(isLeadLost(line("a", 30), 60, "opening")).toBe(false);
  });

  test("in the opening he still plays the best move when worse or down material", () => {
    expect(optionsFor([line("a", -90), line("b", -95)], 60, safe, "opening").map((l) => l.uci)).toEqual(["a"]);
    expect(optionsFor([line("a", 40, -1), line("b", 35)], 60, safe, "opening").map((l) => l.uci)).toEqual(["a"]);
  });

  test("a mate is always played", () => {
    expect(optionsFor([line("a", MATE_EVAL), line("b", 300)], 60, safe)).toHaveLength(1);
  });

  test("moves that hang a piece are left out, unless it's the best move", () => {
    const lines = [line("a", 200), line("b", 150), line("c", 140)];
    expect(optionsFor(lines, 60, (u) => u === "c").map((l) => l.uci)).not.toContain("c");
    expect(optionsFor([line("a", 90)], 60, () => true).map((l) => l.uci)).toEqual(["a"]);
  });
});

describe("ranking the options", () => {
  const options = [line("a", 120), line("b", 100)];

  test("without Maia, the lowest option first", () => {
    expect(rankOptions(options, 60, null).map((o) => o.uci)).toEqual(["b", "a"]);
  });

  test("the most human option comes first", () => {
    expect(rankOptions(options, 60, { a: 0.7, b: 0.1 })[0].uci).toBe("a");
  });

  test("a good trap can beat a slightly more human move", () => {
    expect(rankOptions(options, 60, { a: 0.5, b: 0.4 }, { b: 200 })[0].uci).toBe("b");
  });

  test("expected loss weighs each reply by its chance", () => {
    const lines = [line("x", 100), line("y", 0)];
    expect(expectedReplyLoss({ x: 0.5, y: 0.25, z: 0.25 }, lines)).toBeCloseTo(50, 6);
  });
});

describe("the show (design 5)", () => {
  const game = (extra = {}) => ({ ...newGameState({}, () => 0), ...extra });

  test("it starts around move 9, and ends once the player has had their turns ahead", () => {
    const state = game();
    expect(phaseFor(10, state, 12)).toBe("opening");
    expect(phaseFor(16, state, 12)).toBe("show");
    expect(phaseFor(40, { ...state, showTurns: 0 }, 12)).toBe("middle");
  });

  test("he closes out on time, a little later if the show hasn't worked, and always in an endgame", () => {
    const state = game();
    expect(phaseFor(80, { ...state, showTurns: 0 }, 12)).toBe("closing");
    expect(phaseFor(80, state, 12)).toBe("show");
    expect(phaseFor(96, state, 12)).toBe("closing");
    expect(phaseFor(40, state, 6)).toBe("closing");
  });

  test("weaker players are given a bigger lead, between 2 and 3 pawns", () => {
    expect(showLead(25)).toBe(200);
    expect(showLead(60)).toBe(240);
    expect(showLead(200)).toBe(300);
  });

  test("only turns with the player clearly ahead count toward the end of the show", () => {
    const state = game({ showTurns: 4 });
    countShowTurn(state, -100, 60);
    expect(state).toMatchObject({ showTurns: 4, showTries: 1 });
    countShowTurn(state, -300, 60);
    expect(state).toMatchObject({ showTurns: 3, showTries: 1 });
  });

  test("he may fall a little past the lead, not far past it", () => {
    expect(isLeadLost(line("a", -270, -4), 60, "show")).toBe(false);
    expect(isLeadLost(line("a", -300), 60, "show")).toBe(true);
    expect(barFor(60, "middle")).toBe(60);
  });

  test("in the show, a human mistake that lands near the lead beats a safe move", () => {
    const target = targetFor(60, "show");
    const safeMove = steerValue(line("a", 300), 300, target, 1, humanPull(0));
    const mistake = steerValue(line("b", -300), 300, target, 0.2, humanPull(0));
    expect(mistake).toBeGreaterThan(safeMove);
  });

  test("a gift the player won't find is worth less", () => {
    const value = (reply) => steerValue(line("a", -300), 300, -360, 0.5, 0.5, reply);
    expect(value(400)).toBeLessThan(value(0));
  });

  test("the longer it isn't working, the rarer the mistake he settles for", () => {
    expect(humanPull(0)).toBeGreaterThan(humanPull(4));
    expect(humanPull(8)).toBe(humanPull(50));
  });

  test("only moves people play are considered, and always at least one", () => {
    expect(humanMoves({ a: 0.6, b: 0.39, c: 0.01 })).toEqual(["a", "b"]);
    expect(humanMoves({ a: 0.02, b: 0.01 })).toEqual(["a"]);
  });

  test("when he needs good moves, only ones close to the best will do", () => {
    const lines = [line("a", -300, -3), line("b", -315, -3), line("c", -320, -5), line("d", -400, -3)];
    expect(soundOptions(lines).map((l) => l.uci)).toEqual(["a", "b"]);
    expect(soundOptions([line("a", MATE_EVAL), line("b", MATE_EVAL)])).toHaveLength(1);
  });
});

describe("not giving it all away (design 6)", () => {
  test("once the player has the lead, he holds the game there", () => {
    expect(barFor(60, "show", -100)).toBeCloseTo(-276, 6);
    expect(barFor(60, "show", -200)).toBeCloseTo(-240, 6);
    expect(barFor(60, "show", -900)).toBeCloseTo(-276, 6);
  });

  test("behind after the show, he looks for traps", () => {
    expect(isSwindling(-200, "middle")).toBe(true);
    expect(isSwindling(-200, "closing")).toBe(true);
    expect(isSwindling(-200, "show")).toBe(false);
    expect(isSwindling(0, "middle")).toBe(false);
  });

  test("a trap can cost a little, never a piece for free", () => {
    const lines = [line("a", -300), line("b", -340), line("c", -350), line("d", -500)];
    expect(swindleOptions(lines, (u) => u === "c").map((l) => l.uci)).toEqual(["a", "b"]);
    expect(swindleOptions(lines, () => true).map((l) => l.uci)).toEqual(["a"]);
  });

  test("the best trap is the one that leaves him best off after the reply", () => {
    const lines = [line("a", -300), line("b", -340)];
    expect(rankSwindles(lines, { a: 20, b: 150 })[0].uci).toBe("b");
    expect(rankSwindles(lines, { a: 20, b: 40 })[0].uci).toBe("a");
  });
});

describe("playing like a person (design 7)", () => {
  const free = (uci, points) => (u) => (u === uci ? points : 0);
  const uci = (moves) => moves.map((l) => l.uci);

  test("a free queen is taken, however big the lead and however few would see it", () => {
    const lines = [line("mate", MATE_EVAL), line("queen", 900), line("quiet", 100)];
    expect(uci(plainMoves(lines, free("queen", 9), { mate: 0.02, queen: 0.05, quiet: 0.5 }))).toEqual(["queen"]);
    expect(uci(plainMoves(lines.slice(1), free("queen", 9), null))).toEqual(["queen"]);
  });

  test("a free knight can be missed, but only if most people would miss it", () => {
    const lines = [line("knight", 300), line("quiet", 20)];
    expect(plainMoves(lines, free("knight", 3), { knight: 0.05, quiet: 0.3 })).toEqual([]);
    expect(uci(plainMoves(lines, free("knight", 3), { knight: 0.3, quiet: 0.3 }))).toEqual(["knight"]);
  });

  test("he leaves a poisoned piece alone", () => {
    expect(plainMoves([line("quiet", 50), line("queen", -400)], free("queen", 9), { quiet: 0.4, queen: 0.4 })).toEqual([]);
  });

  test("he plays the move nearly everyone would, unless it's a real mistake", () => {
    const chances = { a: 0.1, b: 0.7 };
    expect(uci(plainMoves([line("a", 60), line("b", 0)], () => 0, chances))).toEqual(["b"]);
    expect(plainMoves([line("a", 60), line("b", -200)], () => 0, chances)).toEqual([]);
    expect(plainMoves([line("a", 60), line("b", 0)], () => 0, chances, { slack: 45 })).toEqual([]);
  });

  test("a big lead comes down with small mistakes, never all at once", () => {
    expect(targetFor(60, "show", 600)).toBe(50);
    expect(targetFor(60, "show", 0)).toBe(-240);
    expect(barFor(60, "show", 600)).toBe(50);
    expect(barFor(60, "middle", 600)).toBe(380);
    expect(barFor(60, "middle", 100)).toBe(60);
  });

  test("rare moves don't count as human when one move is far more popular", () => {
    expect(humanMoves({ a: 0.7, b: 0.08, c: 0.12 })).toEqual(["a", "c"]);
  });

  test("an attack beats an equally human quiet move", () => {
    const value = (attack) => steerValue(line("a", 100), 120, 60, 0.6, 0.5, 0, attack);
    expect(value(1)).toBeGreaterThan(value(0));
  });

  test("openings vary, leaning to the popular moves", () => {
    const options = [line("a", 30), line("b", 25)];
    expect(pickOpening(options, { a: 0.6, b: 0.2 }, () => 0.5).uci).toBe("a");
    expect(pickOpening(options, { a: 0.6, b: 0.2 }, () => 0.9).uci).toBe("b");
  });
});

describe("one game to the next", () => {
  test("a takeback isn't a new game, so it doesn't earn another show", () => {
    expect(isNewGame({ lastPly: 40 }, 36)).toBe(false);
    expect(isNewGame({ lastPly: 40 }, 1)).toBe(true);
    expect(isNewGame({ lastPly: 80 }, 30)).toBe(true);
    expect(isNewGame({ lastPly: 40 }, 42)).toBe(false);
  });
});

describe("turning points", () => {
  test("he remarks once when the player is winning, and once when he's back", () => {
    const state = newGameState();
    expect(noteTurn(state, 50, 60, 20)).toBe(null);
    expect(lostLeadMove(state)).toBe(null);
    expect(noteTurn(state, -300, 60, 30)).toBe("ahead");
    expect(noteTurn(state, -350, 60, 32)).toBe(null);
    expect(noteTurn(state, 0, 60, 40)).toBe(null);
    expect(noteTurn(state, 90, 60, 42)).toBe("turned");
    expect(noteTurn(state, 200, 60, 44)).toBe(null);
    expect(lostLeadMove(state)).toBe(17);
  });
});

describe("thinking time", () => {
  const time = (over) => thinkTimeFor({ ply: 40, options: 5, topChance: 0.3, swing: 0, ...over }, () => 0.8);
  test("the obvious comes quickly, a real choice takes longer", () => {
    expect(time({ topChance: 0.9 })).toBeLessThan(time({}));
    expect(time({ options: 1 })).toBeLessThan(time({}));
    expect(time({ topChance: null })).toBeGreaterThan(900);
  });
  test("he stops to look when the game has just turned, but never for long", () => {
    expect(time({ swing: 300 })).toBeGreaterThan(time({}));
    expect(thinkTimeFor({ ply: 40, options: 9, topChance: 0, swing: 900 }, () => 1)).toBeLessThanOrEqual(3500);
  });
});
