import { describe, expect, it } from "vitest";
import { MATE } from "../engine/chessEngine.js";
import { FINDINGS, buildReport, clocksOf, readGame, tacticOf, whySlip } from "./chessReport.js";
import { gameToReview, momentsFor, pickGames } from "./reportGames.js";
import { SET_SIZE, afterPuzzle, ownPuzzles, themedPuzzles, trainingDone } from "./training.js";
import { createEngine } from "../engine/chessEngine.js";
import { parsePgnHeaders, parsePgnMoves, replayForeignPgn } from "./pgn.js";

const game = (over = {}) => ({ id: "g", side: 1, plies: 60, outcome: "loss", how: "resignation", slips: [], made: { end: 0, rest: 30 }, won: false, behind: false, ...over });
const slip = (k, over = {}) => ({ i: 20, k, t: "", loss: 20, end: false, low: false, best: "Nf3", only: false, ...over });

describe("why a move was a mistake", () => {
  const at = (fen, score, ...pv) => ({ fen, score, pv });
  it("sees a piece left to be taken", () => {
    const before = at("4k3/8/8/3r4/8/5N2/8/3K4 w - - 0 1", 0, "d1e2");
    const after = at("4k3/8/8/3r4/3N4/8/8/4K3 b - - 0 1", 500, "d5d4");
    expect(whySlip(before, after)[0]).toBe("hung");
  });
  it("sees a mate allowed, and a mate missed", () => {
    const quiet = "4k3/8/8/8/8/8/8/4K2R w - - 0 1";
    expect(whySlip(at(quiet, 0, "h1h8"), at(quiet, MATE - 2, "h1h8"))[0]).toBe("mated");
    expect(whySlip(at(quiet, MATE - 4, "h1h8"), at(quiet, -100, "h1h7"))[0]).toBe("mate");
  });
  it("names a fork, but not a plain move", () => {
    expect(tacticOf("r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1", "d5c7")).toBe("f");
    expect(tacticOf("4k3/8/8/3N4/8/8/8/4K3 w - - 0 1", "d5c3")).toBe("");
  });
});

describe("reading a game", () => {
  it("counts only the player's own mistakes, and looks closely before it does", async () => {
    const moves = ["e4", "e5", "Qh5", "Ke7", "Qxe5#"];
    const looks = [];
    /* Level until Black's king walks into mate. */
    const search = async (fen, nodes) => {
      looks.push(nodes);
      const ply = (Number(fen.split(" ")[5]) - 1) * 2 + (fen.split(" ")[1] === "b" ? 1 : 0);
      return { lines: [{ score: ply === 4 ? MATE - 2 : 0, pv: ply === 3 ? ["b8c6"] : ply === 4 ? ["h5e5"] : [] }, { score: 0, pv: [] }] };
    };
    const black = await readGame({ id: "x", moves, side: -1, outcome: "loss" }, search);
    expect(black.slips.map((s) => [s.i, s.k, s.best])).toEqual([[3, "mated", "Nc6"]]);
    const white = await readGame({ id: "x", moves, side: 1, outcome: "win" }, search);
    expect(white.slips).toEqual([]);
  });
  it("reads clocks, and knows when a game has none", () => {
    expect(clocksOf("1. e4 e5")).toBeNull();
    const pgn = Array.from({ length: 12 }, (_, i) => `{[%clk 0:0${i < 6 ? 3 : 0}:0${i % 10}.5]}`).join(" ");
    expect(clocksOf(pgn).left[0]).toBe(180.5);
  });
});

describe("the report", () => {
  it("says nothing about what happened only now and then", () => {
    expect(buildReport(Array.from({ length: 30 }, (_, i) => game({ slips: i < 4 ? [slip("hung")] : [] }))).findings).toEqual([]);
    /* Five times, but all in one game. */
    expect(buildReport([game({ slips: Array(5).fill(slip("hung")) }), ...Array(20).fill(game())]).findings).toEqual([]);
  });
  it("puts the costliest first", () => {
    const games = Array.from({ length: 20 }, (_, i) => game({ id: String(i), slips: [slip("walked", { loss: 12 }), slip("hung", { loss: 30 })] }));
    const { findings } = buildReport(games);
    expect(findings.map((f) => f.id)).toEqual(["hung", "walked"]);
    expect(findings[0]).toMatchObject({ n: 20, games: 20 });
  });
  it("counts won games that got away out of the won ones", () => {
    const games = Array.from({ length: 20 }, (_, i) => game({ won: i < 12, outcome: i < 6 ? "loss" : "win" }));
    expect(buildReport(games).findings).toMatchObject([{ id: "thrown", n: 6, of: 12 }]);
  });
  it("blames endgames only when they go worse than the rest", () => {
    const with_ = (made) => Array.from({ length: 10 }, () => game({ made, slips: [slip("other", { end: true }), slip("other")] }));
    expect(buildReport(with_({ end: 10, rest: 30 })).findings.map((f) => f.id)).toEqual(["endgame"]);
    expect(buildReport(with_({ end: 30, rest: 10 })).findings).toEqual([]);
  });
  it("has words and puzzles for every finding", () => {
    for (const f of Object.values(FINDINGS)) expect(f.did && f.fix && f.train).toBeTruthy();
  });
});

const MOVES = "e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5";
const saved = (slips) => ({ key: "lichess:me", site: "lichess", games: [{ ...game({ slips }), moves: MOVES, opponent: "Sam", endedAt: 5, elo: 1500 }], report: { games: 1, findings: [{ id: "hung", n: 9 }] } });

describe("its games", () => {
  it("leaves out games with no side, result or length", () => {
    const ok = { id: 1, pgn: "x", color: 1, outcome: "win", plies: 40 };
    expect(pickGames([ok, { ...ok, color: null }, { ...ok, plies: 4 }, { ...ok, outcome: "abandoned" }], "lichess")).toHaveLength(1);
  });
  it("opens a moment as the game it came from", () => {
    const [m] = momentsFor("hung", saved([slip("hung", { i: 6 })]).games);
    expect(m).toMatchObject({ i: 6, played: "Nxe5" });
    const back = gameToReview(m.game, "lichess", 'M"e]');
    expect(replayForeignPgn(createEngine(), parsePgnMoves(back.pgn)).sans.join(" ")).toBe(MOVES);
    expect(back).toMatchObject({ color: 1, outcome: "loss", opponent: "Sam" });
  });
  it("opens a moment with both ratings, so it's graded like the game itself", () => {
    const [m] = momentsFor("hung", saved([slip("hung", { i: 6 })]).games);
    const headers = (over) => parsePgnHeaders(gameToReview({ ...m.game, ...over }, "lichess", "me").pgn);
    expect(headers({ elo: 880, opponentElo: 910 })).toMatchObject({ WhiteElo: "880", BlackElo: "910" });
    expect(headers({ elo: 880, opponentElo: 910, side: -1 })).toMatchObject({ WhiteElo: "910", BlackElo: "880" });
    expect(headers({ elo: 880, opponentElo: undefined })).toMatchObject({ BlackElo: "880" });
    expect(headers({ elo: null })).not.toHaveProperty("WhiteElo");
  });
});

describe("training", () => {
  it("turns a mistake with one right answer into a puzzle", () => {
    const [p, ...rest] = ownPuzzles(saved([slip("hung", { i: 6, only: true, best: "c3" }), slip("hung", { i: 4, best: "Bb5" })]), []);
    expect(rest).toEqual([]);
    expect(p).toMatchObject({ id: "own:g:6", moves: ["c3"], lead: "c6d4", training: { from: "Sam", played: "Nxe5", kind: "hung", tactic: "" } });
    expect(ownPuzzles(saved([slip("hung", { i: 6, only: true, best: "c3" })]), ["own:g:6"])).toEqual([]);
  });
  it("picks unseen puzzles on the theme, near the level", () => {
    const pool = [["a", 1000, "l"], ["b", 1010, "f"], ["c", 1020, "lw"], ["d", 1000, "l"], ["e", 1900, "l"]].map(([id, rating, themes]) => ({ id, rating, themes, plies: 3 }));
    expect(themedPuzzles(pool, "l", 1000, 2, new Set(["d"])).map((p) => p.id).sort()).toEqual(["a", "c"]);
  });
  it("ends when all are solved, and brings an unsolved one back", () => {
    let t = { day: 7, level: 1000, queue: [{ id: "a", rating: 1000 }, { id: "own:g:6", rating: null }], done: [], solved: [], seen: [] };
    t = afterPuzzle(t, "a", { solved: false });
    expect(t.queue.map((p) => p.id)).toEqual(["own:g:6", "a"]);
    t = afterPuzzle(t, "own:g:6", { solved: true });
    expect(t).toMatchObject({ solved: ["own:g:6"], level: 1000 });
    expect(trainingDone(t, 7)).toBe(false);
    t = afterPuzzle(t, "a", { solved: true, firstTry: false });
    expect(t.level).toBe(960);
    expect(trainingDone(t, 7)).toBe(true);
    expect(trainingDone(t, 8)).toBe(false);
    expect(SET_SIZE).toBe(5);
  });
});
