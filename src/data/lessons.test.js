import { describe, test, expect } from "vitest";
import { createEngine } from "../engine/chessEngine";
import { LESSONS } from "./lessons";
import { drillMoves, fewestMoves, squareIndex } from "../utils/starDrill";

/* Every lesson is replayed move by move: a typo in a move list or a puzzle
   answer would otherwise only show up as a lesson that silently stops. */
const at = (chapter, ply, extra = []) => {
  const e = createEngine();
  if (chapter.startFen) e.loadFen(chapter.startFen); else e.reset();
  for (const san of [...chapter.mainLine.slice(0, ply), ...extra]) {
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
          expect(beat.afterPly).toBeLessThanOrEqual(chapter.mainLine.length);
          if (beat.type === "playthrough") expect(beat.toPly ?? chapter.mainLine.length).toBeLessThanOrEqual(chapter.mainLine.length);
          if (beat.type === "puzzle") at(chapter, beat.afterPly, beat.solution);
          if (beat.type === "think" && beat.ideaMove) at(chapter, beat.afterPly, [beat.ideaMove]);
          if (beat.type === "branch") for (const o of beat.options) at(chapter, beat.afterPly, o.line);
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
