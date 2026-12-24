import { describe, test, expect } from "vitest";
import { KINDS, clipsFor } from "./attacks";
import { BEATS, attackMs, beatOf, speedAt } from "./timing";

const kinds = KINDS.slice(1);

describe("Tactica attack timing", () => {
  test("every character has a beat, and it ends where its clip does", () => {
    for (const kind of kinds) expect(BEATS[kind].end, kind).toBeCloseTo(clipsFor(kind).attack.duration, 5);
  });

  test("no capture takes longer than about a second, or half that in Puzzle Rush", () => {
    for (const kind of kinds) {
      expect(attackMs(kind, "full"), kind).toBeLessThanOrEqual(1100);
      expect(attackMs(kind, "quick"), kind).toBeLessThanOrEqual(610);
    }
  });

  test("played at its speeds, an attack takes the time its beat says", () => {
    for (const kind of kinds) {
      const beat = beatOf(kind);
      let t = 0, ms = 0;
      while (t < beat.end && ms < 5000) { t += speedAt(beat, t) / 1000; ms += 1; }
      expect(Math.abs(ms - (beat.lead + beat.tail)), kind).toBeLessThan(12);
    }
  });
});
