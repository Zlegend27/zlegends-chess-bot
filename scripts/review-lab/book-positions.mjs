/* Builds src/utils/bookPositions.json: every position a named opening
   passes through, minus the ones reached only by a clear mistake.

   Usage: node scripts/review-lab/book-positions.mjs [workers] */
import { readFileSync, writeFileSync } from "node:fs";
import { createEngine, MATE } from "../../src/engine/chessEngine.js";
import { positionKey } from "../../src/utils/bookMoves.js";
import { labelPoints } from "../../src/utils/reviewScoring.js";
import { startEngine } from "./uci.mjs";

const WORKERS = Number(process.argv[2]) || 4;
const NODES = 100000;
/* Points lost that end book. Chess.com keeps sound and slightly dubious
   gambits as book, and drops lines that are plain errors. */
const ERROR_LOSS = 15;
const STRONG = 2200;

const openings = JSON.parse(readFileSync(new URL("../../src/utils/ecoOpenings.json", import.meta.url), "utf8"));
const fenOf = new Map();
const parents = new Map(); // key -> keys of the positions it's reached from
for (const { moves } of openings) {
  const eng = createEngine();
  let from = positionKey(eng.fen());
  fenOf.set(from, eng.fen());
  for (const san of moves) {
    const move = eng.legalMoves().find((m) => eng.sanOf(m) === san);
    if (move === undefined) break;
    eng.make(move);
    const key = positionKey(eng.fen());
    if (!fenOf.has(key)) fenOf.set(key, eng.fen());
    if (!parents.has(key)) parents.set(key, new Set());
    parents.get(key).add(from);
    from = key;
  }
}

const boards = new Map();
for (const [key, fen] of fenOf) {
  const board = fen.split(" ").slice(0, 2).join(" ");
  if (boards.has(board)) throw new Error(`two keys for ${board}`);
  boards.set(board, key);
}

const scores = new Map();
const queue = [...fenOf];
await Promise.all(Array.from({ length: WORKERS }, async () => {
  const engine = startEngine();
  for (let next = queue.pop(); next; next = queue.pop()) scores.set(next[0], await engine.score(next[1], NODES));
  engine.stop();
}));

const points = (score) => labelPoints(Math.abs(score) > MATE - 2000 ? Math.sign(score) * Infinity : score, STRONG);
const book = [];
const errors = [];
for (const [key, from] of parents) {
  const loss = Math.min(...[...from].map((k) => points(scores.get(k)) - points(-scores.get(key))));
  (loss >= ERROR_LOSS ? errors : book).push(key);
}
writeFileSync(new URL("../../src/utils/bookPositions.json", import.meta.url), JSON.stringify({ book: book.sort().join(""), errors: errors.sort().join("") }) + "\n");
console.log(`${book.length} book positions, ${errors.length} errors`);
