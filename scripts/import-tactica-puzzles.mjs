/* Builds the big puzzle pool shared by Puzzle Rush, Puzzle Rank and Chess
   Tactica from the Lichess puzzle database (database.lichess.org/#puzzles,
   CC0): spread evenly over rating and puzzle length, half for each colour,
   well-liked and well-tested ones only. Unlike the site's small bundled set
   (import-puzzles.mjs), each puzzle keeps the position BEFORE the
   opponent's opening move, so the game can show that move being played.

   Output: public/tactica-puzzles/<bucket><set>.json, one group of files per
   300 rating points, each group dealt into three sets of the same make-up
   ("", "b", "c"). A visit downloads one set (src/tactica/puzzlePool.js), so
   there are three times the puzzles for the same download.
   Each row is [id, rating, fenBefore, "uci uci uci ...", themes], the first
   move being the opponent's; themes is a string of one-letter codes
   (src/utils/puzzleThemes.js).

   Run by hand:
     node scripts/import-tactica-puzzles.mjs <path-to-lichess_db_puzzle.csv.zst> */
import { mkdirSync, writeFileSync, openSync, readSync, closeSync, fstatSync } from "fs";
import zlib from "zlib";
import { createEngine } from "../src/engine/chessEngine.js";
import { BUCKETS, SETS, bucketOf } from "../src/tactica/puzzlePool.js";
import { encodeThemes } from "../src/utils/puzzleThemes.js";

const srcPath = process.argv[2];
if (!srcPath) {
  console.error("Usage: node scripts/import-tactica-puzzles.mjs <path-to-lichess_db_puzzle.csv.zst>");
  process.exit(1);
}

/* Per 100 rating points, per colour: how many puzzles of each length (the
   solver's own moves), over all three sets. Long ones are what boss floors
   use. Under 700 long ones barely exist, so short ones make up the count. */
const QUOTA = { short: 400, mid: 350, long: 250 };
const EASY = 700, EASY_QUOTA = { short: 1100, mid: 350, long: 250 };
const quotaFor = (band) => (band < EASY ? EASY_QUOTA : QUOTA);
const BAND = 100, TOP_BAND = 2700;
const bandOf = (rating) => Math.min(TOP_BAND, Math.floor(rating / BAND) * BAND);
const lengthClass = (solverMoves) => (solverMoves <= 2 ? "short" : solverMoves === 3 ? "mid" : "long");
/* The easiest puzzles are rarer and a little less liked. */
const MIN_PLAYS = 500, MIN_POPULARITY = 88, MIN_POPULARITY_EASY = 80, MAX_DEVIATION = 90;
const MAX_SOLVER_MOVES = 7;

const eng = createEngine();
/** True if every move replays legally with the app's own engine. */
function replays(fenBefore, uciMoves) {
  try {
    eng.loadFen(fenBefore);
    for (const uci of uciMoves) {
      const m = eng.moveFromUci(uci);
      if (!m) return false;
      eng.make(m);
    }
    return true;
  } catch { return false; }
}

const BANDS = Array.from({ length: (TOP_BAND - 400) / BAND + 1 }, (_, i) => 400 + i * BAND);
const store = new Map(BANDS.map((b) => [b, { w: { short: [], mid: [], long: [] }, b: { short: [], mid: [], long: [] } }]));
const full = () => BANDS.every((b) => ["w", "b"].every((c) => Object.keys(QUOTA).every((k) => store.get(b)[c][k].length >= quotaFor(b)[k])));

let seen = 0, kept = 0;
function takeLine(line) {
  if (seen++ === 0) return; // header row
  const [id, fenBefore, moves, ratingStr, deviationStr, popularityStr, playsStr, themes] = line.split(",");
  const rating = Number(ratingStr);
  if (!(rating >= 400) || Number(deviationStr) > MAX_DEVIATION || Number(popularityStr) < (rating < EASY ? MIN_POPULARITY_EASY : MIN_POPULARITY) || Number(playsStr) < MIN_PLAYS) return;
  const uciMoves = moves.split(" ");
  const solverMoves = uciMoves.length / 2;
  if (uciMoves.length < 2 || uciMoves.length % 2 || solverMoves > MAX_SOLVER_MOVES) return;
  /* The solver plays the side that is NOT to move in fenBefore. */
  const colour = fenBefore.split(" ")[1] === "w" ? "b" : "w";
  const kind = lengthClass(solverMoves);
  const list = store.get(bandOf(rating))[colour][kind];
  if (list.length >= quotaFor(bandOf(rating))[kind]) return;
  if (!replays(fenBefore, uciMoves)) return;
  list.push([id, rating, fenBefore, moves, encodeThemes(themes)]);
  kept++;
}

/* The file is many zstd frames in a row, each announced by a small
   "skippable frame" holding the size of the frame after it. Node's stream
   decoder stops at the first of those it meets mid-file, so the frames are
   walked by hand and unpacked one at a time. */
const fd = openSync(srcPath, "r");
const size = fstatSync(fd).size;
const header = Buffer.alloc(12);
let offset = 0, carry = "";
while (offset < size && !full()) {
  readSync(fd, header, 0, 12, offset);
  const magic = header.readUInt32LE(0);
  if (magic < 0x184D2A50 || magic > 0x184D2A5F || header.readUInt32LE(4) !== 4) {
    throw new Error(`Unexpected data at byte ${offset}: this file isn't laid out the way the Lichess dump usually is.`);
  }
  const frameSize = header.readUInt32LE(8);
  const frame = Buffer.alloc(frameSize);
  readSync(fd, frame, 0, frameSize, offset + 12);
  offset += 12 + frameSize;
  const text = carry + zlib.zstdDecompressSync(frame).toString("utf8");
  const lines = text.split(/\r?\n/);
  carry = lines.pop();
  for (const line of lines) if (line) takeLine(line);
}
if (carry && !full()) takeLine(carry);
closeSync(fd);

{
  const dir = new URL("../public/tactica-puzzles/", import.meta.url);
  mkdirSync(dir, { recursive: true });
  console.log(`Scanned ${seen} rows, kept ${kept} puzzles.`);
  for (const bucket of BUCKETS) {
    /* Dealt round the sets list by list, so every set has the same spread. */
    const sets = SETS.map(() => []);
    for (const band of BANDS.filter((b) => bucketOf(b) === bucket)) {
      for (const c of ["w", "b"]) for (const k of Object.keys(QUOTA)) store.get(band)[c][k].forEach((row, i) => sets[i % SETS.length].push(row));
    }
    SETS.forEach((name, i) => writeFileSync(new URL(`${bucket}${name}.json`, dir), JSON.stringify(sets[i])));
    console.log(`  ${bucket}: ${sets.map((l) => l.length).join(" + ")}`);
  }
}
