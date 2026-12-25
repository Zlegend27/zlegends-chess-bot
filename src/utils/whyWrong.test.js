import { expect, test } from "vitest";
import { MATE } from "../engine/chessEngine";
import { rightText, whyText } from "./whyWrong";

/* White has just left the queen on d4 to Black's knight. */
const HANGING = "4k3/8/2n5/8/3Q4/8/8/4K3 b - - 0 1";

test("says what the answer wins", () => {
  expect(whyText({ after: HANGING, san: "Qd4", pv: ["c6d4"], score: 700 })).toBe("Black answers Nxd4 and comes out a queen ahead.");
});

test("says when the answer is checkmate, now or soon", () => {
  const backRank = "3r2k1/8/8/8/8/8/5PPP/6K1 b - - 0 1";
  expect(whyText({ after: backRank, san: "h3", pv: ["d8d1"], score: MATE - 2 })).toBe("Black answers Rd1#. That's checkmate.");
  expect(whyText({ after: backRank, san: "h3", pv: ["d8d2"], score: MATE - 6 })).toContain("forces checkmate in 3");
});

test("is honest when the move wasn't bad, only not the best", () => {
  const quiet = "4k3/8/8/8/3Q4/8/8/4K3 b - - 0 1";
  expect(whyText({ after: quiet, san: "Qd4", pv: ["e8e7"], score: -900 })).toBe("Qd4 is still good for you, but there was something much stronger.");
  expect(whyText({ after: quiet, san: "Qd4", pv: ["e8e7"], score: 0 })).toContain("much more to win");
  expect(whyText({ after: quiet, san: "Qd4", pv: [], score: 0 })).toBe("");
});

test("says what the right move gets, even after their best answer", () => {
  const fen = "4k3/8/2n5/8/3Q4/8/8/4K3 b - - 0 1";
  expect(rightText({ fen, uci: "c6d4", san: "Nxd4", pv: ["e1d2"], score: 700 })).toBe("Even after their best answer, Kd2, you come out a queen ahead.");
  expect(rightText({ fen, uci: "e8e7", san: "Ke7", pv: ["d4e4"], score: -20 })).toBe("Ke7 leaves you about equal.");
  expect(rightText({ fen, uci: "e8e7", san: "Ke7", pv: ["d4e4"], score: MATE - 5 })).toBe("Ke7 forces checkmate.");
});
