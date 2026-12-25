/* ================================================================
   Blind Chess: working out what a player SAID from what the browser
   HEARD.

   The browser's speech recognition is made for everyday sentences, so
   "knight f3" often comes back as "night of three" and "d5" as "the
   five". It also offers several guesses for each phrase. This file reads
   every guess, first with the exact parser (blindChess.js), then by
   sound, comparing against the moves that are legal right now.

   The rule that keeps a mishearing off the board: a move only counts as
   sure when it was said clearly, or when one legal move is far closer
   in sound than any other. Everything else comes back as a short
   question ("Did you mean knight to f3 or knight to a3?").
   ================================================================ */

import { parseUtterance, normalize, legalMoveInfos, sqName, matchMoves, extractSquares } from "./blindChess";
import { WP, WN, WB, WR, WQ, WK } from "../engine/chessEngine";

/* A guess below this is garbled audio. Browsers that don't score their
   guesses report 0 (Chrome on Android), which means "no score". */
const CONFIDENCE_FLOOR = 0.6;
const POSSIBLE = 0.42;   // quieter than this isn't worth asking about
const SURE = 0.8;        // clear enough to play without asking
const CLOSE = 0.72;      // others this near the best one are asked about too

/* What each word can stand for, and how likely (0 to 1). */
const PIECES = {
  pawn: [[WP, 1]], pawns: [[WP, 1]], pond: [[WP, 0.9]], palm: [[WP, 0.9]], prawn: [[WP, 0.9]], porn: [[WP, 0.9]],
  pon: [[WP, 0.9]], pong: [[WP, 0.8]], pun: [[WP, 0.7]], pan: [[WP, 0.7]], upon: [[WP, 0.8]], spawn: [[WP, 0.9]], paul: [[WP, 0.7]],
  knight: [[WN, 1]], knights: [[WN, 1]], night: [[WN, 1]], nights: [[WN, 1]], nite: [[WN, 1]], horse: [[WN, 1]],
  nine: [[WN, 0.8]], 9: [[WN, 0.8]], light: [[WN, 0.8]], might: [[WN, 0.8]], nate: [[WN, 0.8]], nigh: [[WN, 0.8]], tonight: [[WN, 0.8]],
  bishop: [[WB, 1]], bishops: [[WB, 1]], ship: [[WB, 0.7]], shop: [[WB, 0.7]], british: [[WB, 0.7]], fisher: [[WB, 0.6]], bischoff: [[WB, 0.8]],
  rook: [[WR, 1]], rooks: [[WR, 1]], rock: [[WR, 0.9]], brook: [[WR, 0.9]], ruck: [[WR, 0.9]], look: [[WR, 0.8]], book: [[WR, 0.7]],
  crook: [[WR, 0.8]], rookie: [[WR, 0.8]], route: [[WR, 0.7]], roof: [[WR, 0.7]], luke: [[WR, 0.8]], work: [[WR, 0.6]], brooke: [[WR, 0.9]],
  queen: [[WQ, 1]], queens: [[WQ, 1]], quinn: [[WQ, 0.9]], quin: [[WQ, 0.9]], clean: [[WQ, 0.8]], green: [[WQ, 0.7]], keen: [[WQ, 0.8]],
  king: [[WK, 1]], kings: [[WK, 1]], kink: [[WK, 0.9]], kin: [[WK, 0.8]], kim: [[WK, 0.7]],
};
const FILES = {
  a: { a: 1, h: 0.5 }, b: { b: 1, d: 0.6, e: 0.5, c: 0.45, g: 0.45 }, c: { c: 1, e: 0.5, d: 0.5, b: 0.45, g: 0.45 },
  d: { d: 1, b: 0.6, e: 0.6, g: 0.45, c: 0.5 }, e: { e: 1, d: 0.6, b: 0.5, c: 0.5, g: 0.45 }, f: { f: 1 },
  g: { g: 1, d: 0.5, e: 0.45, b: 0.45, c: 0.45 }, h: { h: 1, a: 0.5 },
  alpha: { a: 1 }, alfa: { a: 1 }, bravo: { b: 1 }, charlie: { c: 1 }, delta: { d: 1 }, echo: { e: 1 }, foxtrot: { f: 1 }, golf: { g: 1 }, hotel: { h: 1 },
  8: { a: 0.8, h: 0.5 }, hey: { a: 0.8, h: 0.4 }, ay: { a: 0.9 }, eh: { a: 0.8 }, hay: { a: 0.8 }, ace: { a: 0.8 }, at: { a: 0.6, f: 0.6 }, day: { d: 0.6, a: 0.6 },
  bee: { b: 1, d: 0.5 }, be: { b: 1, d: 0.5 }, p: { b: 0.8, d: 0.5, e: 0.45 }, pee: { b: 0.8, d: 0.5 }, v: { b: 0.8, d: 0.55, e: 0.5 }, we: { b: 0.7, e: 0.6 }, me: { b: 0.6, e: 0.6 },
  see: { c: 1 }, sea: { c: 1 }, cee: { c: 1 }, she: { c: 0.8 }, z: { c: 0.8 }, sees: { c: 0.8 }, seat: { c: 0.8 }, si: { c: 0.9 },
  dee: { d: 1 }, the: { d: 0.8, e: 0.6, b: 0.5 }, thee: { d: 0.8, e: 0.55 }, t: { d: 0.8, e: 0.5, g: 0.45 }, tea: { d: 0.8 }, tee: { d: 0.8 }, they: { d: 0.7, a: 0.45 }, de: { d: 0.9 },
  he: { e: 0.8, d: 0.45 }, ee: { e: 1 }, ye: { e: 0.8 }, y: { e: 0.6 }, eat: { e: 0.8 }, easy: { e: 0.7 },
  ef: { f: 1 }, eff: { f: 1 }, of: { f: 0.95 }, off: { f: 0.95 }, if: { f: 0.9 }, s: { f: 0.85 }, x: { f: 0.6 }, half: { f: 0.85 }, have: { f: 0.8 }, after: { f: 0.6 }, as: { f: 0.6 }, us: { f: 0.6 },
  gee: { g: 1 }, j: { g: 0.85 }, jee: { g: 0.9 }, ji: { g: 0.9 }, jeep: { g: 0.8 }, key: { g: 0.6 },
  aitch: { h: 1 }, age: { h: 0.9 }, each: { h: 0.85 }, h8: { h: 1 }, itch: { h: 0.8 }, hs: { h: 0.8 },
};
const RANKS = {
  1: { 1: 1 }, one: { 1: 1 }, won: { 1: 1 }, want: { 1: 0.7 }, juan: { 1: 0.8 }, wan: { 1: 0.8 },
  2: { 2: 1 }, two: { 2: 1 }, too: { 2: 1 }, to: { 2: 0.9 }, do: { 2: 0.6 }, tube: { 2: 0.6 }, true: { 2: 0.6 },
  3: { 3: 1 }, three: { 3: 1 }, tree: { 3: 1 }, free: { 3: 1 }, threes: { 3: 0.9 }, trees: { 3: 0.8 }, street: { 3: 0.7 }, through: { 3: 0.6, 2: 0.6 },
  4: { 4: 1 }, four: { 4: 1 }, for: { 4: 1 }, fore: { 4: 1 }, fourth: { 4: 0.9 }, forth: { 4: 0.9 }, ford: { 4: 0.8 }, far: { 4: 0.6 }, door: { 4: 0.6 }, 40: { 4: 0.7 },
  5: { 5: 1 }, five: { 5: 1 }, fives: { 5: 0.9 }, fife: { 5: 1 }, ive: { 5: 0.8 }, hive: { 5: 0.8 }, find: { 5: 0.7 }, fine: { 5: 0.7 }, 9: { 5: 0.6 }, nine: { 5: 0.6 },
  6: { 6: 1 }, six: { 6: 1 }, sex: { 6: 0.9 }, sick: { 6: 0.9 }, sicks: { 6: 1 }, sixth: { 6: 0.9 }, sics: { 6: 0.9 },
  7: { 7: 1 }, seven: { 7: 1 }, sevens: { 7: 0.9 }, heaven: { 7: 0.8 }, eleven: { 7: 0.6 },
  8: { 8: 1 }, eight: { 8: 1 }, ate: { 8: 1 }, hate: { 8: 0.8 }, eighth: { 8: 0.9 }, height: { 8: 0.6 },
};
const TAKES = new Set(["takes", "take", "taking", "took", "captures", "capture", "capturing", "x", "tax", "text", "takeson", "steaks", "stakes", "tape", "tapes"]);
/* One heard word that is really a letter and a number. */
const GLUED = {
  before: "b four", beefore: "b four", beaver: "b four", effort: "f four", afford: "f four", therefore: "d four",
  basics: "b six", defy: "d five", decks: "d six", seafood: "c four", eighties: "a three",
};

/** Heard text as loose words: "2d7" and "nightf3" come apart, "before"
 *  becomes "b four". */
function looseTokens(text) {
  const out = [];
  for (const raw of normalize(text).split(" ")) {
    if (!raw) continue;
    if (GLUED[raw]) { out.push(...GLUED[raw].split(" ")); continue; }
    if (PIECES[raw] || FILES[raw] || RANKS[raw] || !/\d/.test(raw)) { out.push(raw); continue; }
    for (const part of raw.match(/[a-z]+|\d/g) || []) {
      const glued = /^(.*[a-z])([a-h])$/.exec(part);
      if (!PIECES[part] && !FILES[part] && glued && PIECES[glued[1]]) out.push(glued[1], glued[2]);
      else out.push(part);
    }
  }
  return out;
}

/** What the words could mean: a weight for each piece and square. */
function readLoosely(text) {
  const tokens = looseTokens(text);
  const pieces = new Map();
  const squares = new Map();
  const ranks = new Map();
  let capture = false;
  let victim = null;
  const put = (map, key, w) => { if (w > (map.get(key) || 0)) map.set(key, w); };
  tokens.forEach((t, i) => {
    /* The piece comes before the square: "queen", not the 9 in "e9". */
    if (PIECES[t] && !pieces.size && (i === 0 || !FILES[tokens[i - 1]] || PIECES[t][0][1] === 1)) {
      for (const [p, w] of PIECES[t]) put(pieces, p, w);
      return;
    }
    if (TAKES.has(t)) capture = true;
    else if (capture && PIECES[t]?.[0][1] === 1) victim = PIECES[t][0][0]; // "queen takes knight"
    const next = RANKS[tokens[i + 1]];
    if (FILES[t] && next) {
      for (const [f, fw] of Object.entries(FILES[t])) {
        for (const [r, rw] of Object.entries(next)) put(squares, f + r, fw * rw);
      }
    }
    if (RANKS[t] && i > 0 && t !== "to" && t !== "for") for (const [r, w] of Object.entries(RANKS[t])) put(ranks, Number(r), w);
  });
  return { pieces, squares, ranks, capture, victim };
}

/** Every legal move with how much it sounds like what was heard. */
function soundScores(infos, guesses) {
  const best = new Map();
  guesses.forEach((text, gi) => {
    const heard = readLoosely(text);
    for (const m of infos) {
      const square = heard.squares.get(sqName(m.to64)) || 0;
      if (!square) continue;
      let piece;
      if (heard.pieces.size) piece = heard.pieces.get(m.piece) || 0;
      else piece = m.piece === WP ? 0.95 : 0.55;
      const score = square * piece * (heard.capture && !m.capture ? 0.6 : 1) * 0.96 ** gi;
      if (score > (best.get(m) || 0)) best.set(m, score);
    }
  });
  return [...best].map(([m, score]) => ({ m, score })).sort((a, b) => b.score - a.score);
}

const asMatch = (engine, m) => ({ move: m.move, san: engine.sanOf(m.move), from64: m.from64, to64: m.to64, piece: m.piece, promo: m.promo });
/* Four promotions are one move until the piece is chosen. */
const sameTrip = (a, b) => a.from64 === b.from64 && a.to64 === b.to64;

/** A move typed the way it's written: Nf3, exd5, O-O, e8=Q. */
export function writtenMove(engine, rawText) {
  const strip = (s) => s.replace(/[+#!?=]/g, "").replace(/0/g, "O");
  const text = strip(String(rawText || "").trim());
  if (!text || /\s/.test(text)) return null;
  const all = engine.legalMoves().map((move) => ({ move, san: engine.sanOf(move) }));
  let hit = all.filter((x) => strip(x.san) === text);
  if (!hit.length) hit = all.filter((x) => strip(x.san).toLowerCase() === text.toLowerCase());
  if (hit.length !== 1) return null;
  const info = legalMoveInfos(engine).find((m) => m.move === hit[0].move);
  return info ? asMatch(engine, info) : null;
}

const plays = (p) => p && (p.kind === "promotion" || (p.kind === "move" && p.matches.length > 0));

/** True once the words so far already name exactly one legal move, so the
 *  microphone doesn't have to wait for more. */
export function isWholeMove(engine, text) {
  const p = parseUtterance(engine, text);
  return p.kind === "move" && p.matches.length === 1;
}

/**
 * The best reading of what was heard.
 *   guesses: [{ text, confidence }], the browser's best guess first.
 *   typed:   true for typed text, which is read exactly as written.
 * Returns a parseUtterance() result, with `sure: false` when the player
 * should be asked first, or one of:
 *   { kind: "choose", matches }          1 to 3 moves it could have been
 *   { kind: "where", piece, capture }    a piece, but no square heard
 *   { kind: "stuck", piece }             a piece with no legal moves
 */
export function hearUtterance(engine, guesses, { typed = false } = {}) {
  const list = guesses.filter((g) => g?.text?.trim());
  if (!list.length) return { kind: "unknown", text: "" };
  for (const g of typed ? list : []) {
    const written = writtenMove(engine, g.text);
    if (written) return { kind: "move", matches: [written], spec: {}, text: g.text, sure: true };
  }
  const read = list.map((g) => parseUtterance(engine, g.text));
  const top = read[0];
  if (typed) return { ...top, sure: true };
  if (top.kind === "command" || top.kind === "question") return { ...top, sure: true };

  const confidence = list[0].confidence;
  const clear = !confidence || confidence >= CONFIDENCE_FLOOR;
  /* A square with no piece name. If a word that sounds like a piece came
     first ("light f3"), it's that piece; otherwise it's a pawn move, the
     way chess notation has it, when there is one. */
  if (top.kind === "move" && top.matches.length && !top.spec.piece && !top.spec.castle && !top.spec.from) {
    const said = [...readLoosely(list[0].text).pieces.keys()];
    const that = top.matches.filter((m) => said.includes(m.piece));
    const pawns = top.matches.filter((m) => m.piece === WP);
    if (that.length) top.matches = that;
    else if (said.length) return { kind: "choose", matches: top.matches.slice(0, 3), text: top.text };
    else if (pawns.length) top.matches = pawns;
  }
  if (plays(top)) {
    if (clear || top.kind === "promotion" || top.matches.length > 1) return { ...top, sure: true };
    /* A shaky guess: when another guess was a different legal move, offer
       both instead of asking about just one. */
    const other = read.slice(1).find((p) => p.kind === "move" && p.matches.length === 1 && p.matches[0].move !== top.matches[0].move);
    return { kind: "choose", matches: other ? [top.matches[0], other.matches[0]] : [top.matches[0]], text: top.text };
  }

  /* A square that was heard clearly but isn't possible might be the
     player's own mistake, so nothing gets played in its place unasked. */
  const saidSquare = extractSquares(normalize(list[0].text)).length > 0;
  if (!saidSquare) {
    const better = read.slice(1).find((p) => plays(p) || p.kind === "command" || p.kind === "question");
    if (better) return { ...better, sure: true };
  }

  const infos = legalMoveInfos(engine).filter((m, i, arr) => arr.findIndex((x) => sameTrip(x, m)) === i);
  const scored = soundScores(infos, list.map((g) => g.text)).filter((x) => x.score >= POSSIBLE);
  if (scored.length) {
    const near = scored.filter((x) => x.score >= scored[0].score * CLOSE);
    if (near.length <= 3) {
      const matches = near.map((x) => asMatch(engine, x.m));
      if (near.length === 1 && !saidSquare && scored[0].score >= SURE) {
        const all = matchMoves(engine, { castle: null, piece: near[0].m.piece, from: sqName(near[0].m.from64), to: sqName(near[0].m.to64), fromFile: null, capture: false, promo: null });
        return { kind: all.length > 1 ? "promotion" : "move", matches: all, spec: {}, text: top.text, sure: true };
      }
      return { kind: "choose", matches, text: top.text };
    }
  }
  if (saidSquare) return { ...top, sure: true };

  /* Just the piece came through ("knight … three"): ask for the rest
     rather than for the whole move again. */
  const heard = readLoosely(list[0].text);
  const piece = [...heard.pieces].sort((a, b) => b[1] - a[1])[0];
  if (piece && piece[1] >= 0.8) {
    if (piece[1] === 1 && !infos.some((m) => m.piece === piece[0])) return { kind: "stuck", piece: piece[0], text: top.text };
    const takes = infos.filter((m) => m.piece === piece[0] && (!heard.capture || m.capture));
    const named = heard.victim ? takes.filter((m) => m.capturedPiece === heard.victim) : [];
    if (named.length === 1 && !named[0].promo) return { kind: "move", matches: [asMatch(engine, named[0])], spec: {}, text: top.text, sure: true };
    const mine = named.length ? named : takes;
    const onRank = mine.filter((m) => heard.ranks.has(((m.to64 / 8) | 0) + 1));
    const few = onRank.length ? onRank : mine.length === 1 || heard.capture ? mine : [];
    if (few.length && few.length <= 3) return { kind: "choose", matches: few.map((m) => asMatch(engine, m)), text: top.text };
    if (mine.length) return { kind: "where", piece: piece[0], capture: heard.capture, text: top.text };
  }
  return top.kind === "move" ? { ...top, sure: true } : { kind: "unknown", text: top.text };
}
