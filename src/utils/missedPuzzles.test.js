import { expect, test } from "vitest";
import { KEEP, nextMiss, withMiss, withoutMiss } from "./missedPuzzles";

const p = (id) => ({ id, rating: 500, fen: "f", moves: ["e4"], plies: 9 });

test("a missed puzzle is kept once, newest last, up to the limit", () => {
  let list = withMiss(withMiss(withMiss([], p("a")), p("b")), p("a"));
  expect(list.map((x) => x.id)).toEqual(["b", "a"]);
  expect(list[0]).not.toHaveProperty("plies");
  for (let i = 0; i < KEEP + 5; i++) list = withMiss(list, p("n" + i));
  expect(list).toHaveLength(KEEP);
  expect(list.at(-1).id).toBe("n" + (KEEP + 4));
});

test("solving one takes it off, and practice goes round the rest", () => {
  const list = withoutMiss([p("a"), p("b"), p("c")], "b");
  expect(nextMiss(list).id).toBe("a");
  expect(nextMiss(list, "a").id).toBe("c");
  expect(nextMiss(list, "c").id).toBe("a");
  expect(nextMiss([], "c")).toBeNull();
});
