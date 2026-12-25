/* Racing a friend's Puzzle Rush: a finished run fits in its own link
   (/rush?by=Sam&race=...), so the friend gets the same puzzles in the same
   order and watches the score climb as it did, without either of them being
   online together and with nothing saved on a server.

   The link holds the puzzles and when each was answered, plus the name the
   player picked for leaderboards, if any. Anyone can edit a link, so reading
   one checks everything and gives null (a normal Rush) for anything odd.

   The code: a version, the puzzle set (puzzlePool.js) and the clock, one
   character each, then eight characters a puzzle: its id (5), which file it
   is in and whether it was solved (1), and the time since the one before in
   tenths of a second (2). */
import { cleanName } from "./cleanName";
import { RUSH_DURATIONS } from "./rushDurations";
import { BUCKETS, SETS, bucketOf } from "../tactica/puzzlePool";

const VERSION = "1";
const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
const HEAD = 3, ROW = 8, MAX_ROWS = 200, MAX_TENTHS = 64 * 64 - 1;
const NAMELESS = "Your friend";

/** The address of a finished run, or null if it can't be raced. `log`:
 *  [{ puzzle, ok, at }], `at` in seconds from the start; `set`: the run's
 *  puzzle set. */
export function racePath({ log, set, seconds, name }) {
  const s = SETS.indexOf(set), d = RUSH_DURATIONS.findIndex((x) => x.seconds === seconds);
  if (s < 0 || d < 0 || !log.length || log.length > MAX_ROWS) return null;
  let code = VERSION + DIGITS[s] + DIGITS[d], last = 0;
  for (const { puzzle, ok, at } of log) {
    if (!/^[A-Za-z0-9]{5}$/.test(puzzle.id)) return null;
    const gap = Math.min(MAX_TENTHS, Math.max(0, Math.round(at * 10) - last));
    last += gap;
    code += puzzle.id + DIGITS[BUCKETS.indexOf(bucketOf(puzzle.rating)) * 2 + (ok ? 1 : 0)] + DIGITS[gap >> 6] + DIGITS[gap & 63];
  }
  const by = (name || "").trim();
  return "/rush?" + new URLSearchParams({ ...(by ? { by } : null), race: code });
}

/** The race in an address: { name, set, seconds, rows, solved }, each row
 *  { id, bucket, ok, at }. Null if there isn't one, or it isn't a run that
 *  could have happened. */
export function readRace(search) {
  const params = new URLSearchParams(search);
  const code = params.get("race") ?? "";
  if (code[0] !== VERSION || (code.length - HEAD) % ROW || code.length < HEAD + ROW || code.length > HEAD + ROW * MAX_ROWS) return null;
  const set = SETS[DIGITS.indexOf(code[1])], clock = RUSH_DURATIONS[DIGITS.indexOf(code[2])];
  if (set == null || !clock) return null;
  const rows = [];
  let tenths = 0;
  for (let i = HEAD; i < code.length; i += ROW) {
    const id = code.slice(i, i + 5), [how, hi, lo] = [...code.slice(i + 5, i + ROW)].map((c) => DIGITS.indexOf(c));
    if (!/^[A-Za-z0-9]{5}$/.test(id) || how < 0 || hi < 0 || lo < 0 || how >= BUCKETS.length * 2) return null;
    tenths += hi * 64 + lo;
    rows.push({ id, bucket: BUCKETS[how >> 1], ok: how % 2 === 1, at: tenths / 10 });
  }
  const solved = rows.filter((r) => r.ok).length;
  if (new Set(rows.map((r) => r.id)).size !== rows.length || rows.length - solved > 3 || !solved) return null;
  /* A second's grace: the clock is checked a few times a second. */
  if (clock.seconds != null && tenths / 10 > clock.seconds + 1) return null;
  const name = (params.get("by") ?? "").trim().slice(0, 24);
  return { name: cleanName(name) || NAMELESS, set, seconds: clock.seconds, rows, solved };
}

/** An address's search part without a race in it. */
export function withoutRace(search) {
  const params = new URLSearchParams(search);
  if (!params.has("race")) return search;
  params.delete("race");
  params.delete("by");
  const left = params.toString();
  return left ? "?" + left : "";
}

/** The friend's score `seconds` into the race. */
export const raceScoreAt = (race, seconds) => race.rows.filter((r) => r.ok && r.at <= seconds).length;

/** How the race ended, for the results' heading. */
export function raceResult(race, solved) {
  if (solved === race.solved) return `A tie with ${race.name}`;
  return solved > race.solved ? `You beat ${race.name}!` : `${race.name} wins`;
}
