import { describe, expect, it } from "vitest";
import { pickSharpness, sharpnessSteps } from "./sharpness.js";

/* A phone whose frames cost `cpu` ms and `perMillion` ms for every million pixels. */
const phone = (cpu, perMillion, w = 440, h = 900) => (r) => cpu + (perMillion * w * h * r * r) / 1e6;

describe("how sharply the 3D is drawn", () => {
  it("offers a sharp phone its own pixels, and never less than 1.5", () => {
    expect(sharpnessSteps(3, 440, 900)).toEqual([3, 2.5, 2, 1.5]);
    expect(sharpnessSteps(2, 390, 800)).toEqual([2, 1.5]);
    expect(sharpnessSteps(1, 1280, 720)).toEqual([1]);
  });
  it("keeps a big screen within memory", () => {
    expect(sharpnessSteps(3, 1400, 900)[0]).toBe(2);
  });
  it("draws at full sharpness on a phone that can", () => {
    expect(pickSharpness(sharpnessSteps(3, 440, 900), phone(2, 1))).toBe(3);
  });
  it("settles in between on a middling one", () => {
    expect(pickSharpness(sharpnessSteps(3, 440, 900), phone(2, 2))).toBe(2.5);
    expect(pickSharpness(sharpnessSteps(3, 440, 900), phone(2, 3))).toBe(2);
  });
  it("tries only one step on a slow one, and stops at 1.5", () => {
    let tries = 0;
    const cost = phone(4, 20);
    expect(pickSharpness(sharpnessSteps(3, 440, 900), (r) => { tries++; return cost(r); })).toBe(1.5);
    expect(tries).toBe(1);
  });
});
