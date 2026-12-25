import { describe, test, expect } from "vitest";
import { createEngine } from "../engine/chessEngine";
import { bookPlyCount, fensOf, readBook } from "./bookMoves";
import data from "./bookPositions.json";

const book = readBook(data);
const plies = (line) => bookPlyCount(fensOf(createEngine(), line.split(" ")), book);

describe("book moves", () => {
  test("a main line is book, and the first strange move ends it", () => {
    expect(plies("e4 e5 Nf3 Nc6 Bb5 a6")).toBe(6);
    expect(plies("e4 e5 Nf3 Nc6 Bb5 a6 Rg1")).toBe(6);
  });

  test("another move order into the same opening still counts", () => {
    expect(plies("Nf3 d5 d4 Nf6 c4 e6")).toBe(plies("d4 d5 c4 e6 Nf3 Nf6"));
  });

  test("a named line that just loses something isn't book", () => {
    expect(plies("e4 e5 Nf3 f6")).toBe(3);
  });
});
