import { describe, expect, it } from "vitest";
import { twoFingers, TURN_PER_PX } from "./fingers.js";

/* Plays a gesture: each finger goes from where it landed to `to` in `ms`, in
   steps, and what came out is added up. */
function play({ a, b, gap = 40, ms = 180, steps = 12 }) {
  const at = 1000 + gap;
  const g = twoFingers({ id: 1, x: a[0], y: a[1], at: 1000 }, { id: 2, x: b[0], y: b[1], at });
  let turn = 0;
  const pinches = [];
  for (let i = 1; i <= steps; i++) {
    for (const [id, f] of [[1, a], [2, b]]) {
      const [x, y, tx = x, ty = y] = f, k = i / steps;
      const did = g.move(id, x + (tx - x) * k, y + (ty - y) * k, at + ms * k);
      if (did?.turn) turn += did.turn;
      if (did?.pinch) pinches.push(did.pinch);
    }
  }
  return { turn, pinches };
}

describe("two fingers on the board", () => {
  it("fingers coming together go out to the whole board, once, and turn nothing", () => {
    expect(play({ a: [100, 500, 170, 440], b: [300, 300, 230, 360] })).toEqual({ turn: 0, pinches: ["out"] });
  });
  it("fingers going apart go in to a character", () => {
    expect(play({ a: [180, 420, 100, 500], b: [220, 380, 300, 300] })).toEqual({ turn: 0, pinches: ["in"] });
  });
  it("a slow pinch is still a pinch", () => {
    expect(play({ a: [100, 400, 170, 402], b: [300, 400, 230, 398], ms: 1500, steps: 60 })).toEqual({ turn: 0, pinches: ["out"] });
  });
  it("a quick pinch with one finger resting counts", () => {
    expect(play({ a: [100, 500], b: [300, 300, 200, 400] }).pinches).toEqual(["out"]);
    expect(play({ a: [100, 400], b: [300, 400, 200, 400] }).pinches).toEqual(["out"]);
  });
  it("one finger held, a second sliding sideways, turns and never zooms", () => {
    for (const [b, sign] of [[[250, 400, 350, 400], 1], [[250, 300, 150, 300], -1]]) {
      const { turn, pinches } = play({ a: [100, 400], b, gap: 500, ms: 500, steps: 25 });
      expect(pinches).toEqual([]);
      expect(Math.sign(turn)).toBe(sign);
      expect(Math.abs(turn)).toBeGreaterThan(70 * TURN_PER_PX);
      expect(Math.abs(turn)).toBeLessThanOrEqual(100 * TURN_PER_PX + 1e-9);
    }
  });
  it("both fingers sliding together turn as far as one would", () => {
    const { turn, pinches } = play({ a: [100, 400, 200, 402], b: [200, 300, 300, 301], ms: 500, steps: 25 });
    expect(pinches).toEqual([]);
    expect(turn).toBeGreaterThan(70 * TURN_PER_PX);
    expect(turn).toBeLessThan(110 * TURN_PER_PX);
  });
  it("a twist turns the view with the fingers", () => {
    const steps = 40, g = twoFingers({ id: 1, x: 100, y: 400, at: 0 }, { id: 2, x: 300, y: 400, at: 30 });
    let turn = 0;
    for (let i = 1; i <= steps; i++) {
      const t = (i / steps) * 0.8;
      for (const [id, s] of [[1, -1], [2, 1]]) { const did = g.move(id, 200 + s * 100 * Math.cos(t), 400 + s * 100 * Math.sin(t), 30 + i * 15); expect(did?.pinch).toBeUndefined(); turn += did?.turn ?? 0; }
    }
    expect(turn).toBeGreaterThan(0.5);
    expect(turn).toBeLessThan(0.85);
  });
  it("two fingers resting do nothing", () => {
    expect(play({ a: [100, 400, 104, 402], b: [300, 400, 297, 399], ms: 900 })).toEqual({ turn: 0, pinches: [] });
  });
  it("a pinch reported late, in two big steps, is still a pinch", () => {
    expect(play({ a: [100, 650, 180, 560], b: [300, 350, 220, 450], ms: 900, steps: 2 })).toEqual({ turn: 0, pinches: ["out"] });
  });
});
