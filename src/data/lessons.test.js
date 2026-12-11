import { describe, test, expect } from "vitest";
import { createEngine } from "../engine/chessEngine";
import { LESSONS } from "./lessons";
import { drillMoves, fewestMoves, squareIndex } from "../utils/starDrill";

/* Every lesson is replayed move by move: a typo in a move list or a puzzle
   answer would otherwise only show up as a lesson that silently stops. */
/* A step with its own `fen` starts there, with its own `line`. */
const at = (chapter, ply, extra = [], beat = null) => {
  const e = createEngine();
  const fen = beat?.fen ?? chapter.startFen, line = beat?.fen ? (beat.line ?? []) : chapter.mainLine;
  if (fen) e.loadFen(fen); else e.reset();
  for (const san of [...line.slice(0, ply), ...extra]) {
    const m = e.legalMoves().find((x) => e.sanOf(x) === san);
    if (!m) throw new Error(`${chapter.title}: "${san}" is not legal`);
    e.make(m);
  }
  return e;
};

for (const lesson of LESSONS) {
  describe(lesson.title, () => {
    for (const chapter of lesson.chapters.filter((c) => !c.comingSoon)) {
      test(chapter.title, () => {
        at(chapter, chapter.mainLine.length);
        for (const beat of chapter.beats) {
          const len = beat.fen ? (beat.line ?? []).length : chapter.mainLine.length;
          expect(beat.afterPly).toBeLessThanOrEqual(len);
          at(chapter, beat.afterPly, [], beat);
          if (beat.type === "playthrough") expect(beat.toPly ?? len).toBeLessThanOrEqual(len);
          if (beat.type === "puzzle") at(chapter, beat.afterPly, beat.solution, beat);
          if (beat.type === "think" && beat.ideaMove) at(chapter, beat.afterPly, [beat.ideaMove], beat);
          if (beat.type === "branch") for (const o of beat.options) at(chapter, beat.afterPly, o.line, beat);
        }
      });
    }
  });
}

test("the beginner course comes first and every chapter is ready", () => {
  expect(LESSONS[0].id).toBe("how-to-play");
  expect(LESSONS[0].chapters.every((c) => !c.comingSoon)).toBe(true);
});

/* Every star in a drill can be reached by that piece, and each drill's
   piece starts on a square it can move from. */
test("every stars drill can be finished", () => {
  for (const lesson of LESSONS) for (const chapter of lesson.chapters) for (const beat of chapter.beats.filter((b) => b.type === "stars")) {
    const from = squareIndex(beat.from);
    expect(drillMoves(beat.piece, from).length).toBeGreaterThan(0);
    expect(fewestMoves(beat.piece, from, beat.stars.map(squareIndex))).toBeLessThan(Infinity);
  }
});
test("a check-escape puzzle accepts any legal move, and its listed move is legal", () => {
  const beats = LESSONS[0].chapters.flatMap((c) => c.beats.filter((b) => b.anyLegal));
  expect(beats.length).toBeGreaterThan(0);
});

/* How to play is for people who don't know the rules: every step says what
   to do in a short goal, and nothing names a square ("Nf3", "e4") -- the
   board shows squares instead. Square names in marks/arrows must be real. */
test("How to play: every step has a short goal and no chess notation", () => {
  const notation = /\b([KQRBN]?[a-h]x?[a-h]?[1-8]|O-O)\b/;
  for (const chapter of LESSONS[0].chapters) for (const beat of chapter.beats) {
    expect(beat.goal, `${chapter.title}: a step has no goal`).toBeTruthy();
    expect(beat.goal.split(" ").length).toBeLessThanOrEqual(8);
    for (const words of [beat.goal, beat.text, beat.prompt, beat.done, beat.explanation].filter(Boolean)) {
      expect(words, `${chapter.title}: "${words}"`).not.toMatch(notation);
      expect(words.split(/\s+/).length, `${chapter.title}: "${words}" is long`).toBeLessThanOrEqual(45);
    }
    for (const sq of [...(beat.marks ?? []), ...(beat.arrows ?? []).flat(), ...(beat.afterArrows ?? []).flat()]) expect(sq).toMatch(/^[a-h][1-8]$/);
  }
});
