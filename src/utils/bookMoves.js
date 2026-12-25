/* Which opening moves Game Review calls "book". A move is book while the
   game's position is one a named opening passes through, however the game
   got there, so a different move order still counts. The positions come
   from the same opening list as utils/ecoOpenings.js; the named lines that
   simply lose something (1.e4 e5 2.Nf3 f6) are marked as errors, and book
   ends there. scripts/review-lab/book-positions.mjs builds the file. */

/** A short key for a position: the pieces and whose move it is. */
export function positionKey(fen) {
  const text = fen.split(" ").slice(0, 2).join(" ");
  let a = 0x811c9dc5, b = 0x1000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x85ebca6b) ^ (b >>> 13);
  }
  return (a >>> 0).toString(36).padStart(7, "0") + ((b >>> 0) % 1296).toString(36).padStart(2, "0");
}
export const KEY_LENGTH = 9;

let bookPromise = null;
export function loadBook() {
  if (!bookPromise) {
    bookPromise = import("./bookPositions.json").then((m) => readBook(m.default))
      .catch((e) => { bookPromise = null; throw e; });
  }
  return bookPromise;
}

/** The file keeps its keys run together, which is far smaller than a list. */
export function readBook({ book, errors }) {
  const keys = (text) => new Set(text.match(new RegExp(`.{${KEY_LENGTH}}`, "g")) || []);
  return { book: keys(book), errors: keys(errors) };
}

/** How many of the game's first moves are book. `fens` starts with the
 *  position before move 1. */
export function bookPlyCount(fens, { book, errors }) {
  let last = 0;
  for (let ply = 1; ply < fens.length && ply <= 40; ply++) {
    const key = positionKey(fens[ply]);
    if (errors.has(key)) break;
    if (book.has(key)) last = ply;
  }
  return last;
}

/** The position before move 1 and after each move of a game. */
export function fensOf(eng, sans) {
  const fens = [eng.fen()];
  for (const san of sans) {
    const move = eng.legalMoves().find((m) => eng.sanOf(m) === san);
    if (move) eng.make(move);
    fens.push(eng.fen());
  }
  return fens;
}
