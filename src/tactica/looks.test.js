import { describe, it, expect } from "vitest";
import { SKINS, earnedSkins, howToEarn, skinOfWorld } from "./looks.js";
import { openMemories, MEMORIES } from "./memories.js";
import { WORLDS } from "./worlds.js";
import { mergeProgress } from "./accountSync.js";

const open = (over) => openMemories({ woken: [], ...over });

describe("earning skins", () => {
  it("starts with wood only", () => expect(earnedSkins(open({}))).toEqual(["wood"]));
  it("gives one for every world with a boss", () => {
    WORLDS.forEach((w, i) => expect(skinOfWorld(i), w.id).toBeTruthy());
    expect(howToEarn(SKINS[1])).toBe("Beat the pizza monster");
  });
  it("gives a world's skin the moment its boss falls", () => {
    const woken = [MEMORIES.find((m) => m.world === 0).id];
    expect(earnedSkins(open({ woken }))).toEqual(["wood", "pizza"]);
  });
  it("counts bosses beaten before there were skins", () => {
    expect(earnedSkins(open({ reached: 2 }))).toEqual(["wood", "pizza", "ice"]);
    expect(earnedSkins(open({ reached: 3, beaten: true }))).toHaveLength(SKINS.length);
  });
  it("isn't given by a bond's memory", () => {
    expect(earnedSkins(open({ levels: { pawn: 5, king: 5 } }))).toEqual(["wood"]);
  });
});

it("keeps the skins worn on the newer side of an account", () => {
  const side = (at, looks) => ({ story: {}, bonds: {}, reached: 0, runBest: 0, blitzBest: 0, looks, at });
  const old = side(1, { pieces: "ice", board: "ice" }), now = side(2, { pieces: "lava", board: "wood" });
  expect(mergeProgress(old, now).looks).toEqual({ pieces: "lava", board: "wood" });
  expect(mergeProgress(now, old).looks).toEqual({ pieces: "lava", board: "wood" });
  expect(mergeProgress(side(1), side(2)).looks).toEqual({ pieces: "wood", board: "wood" });
});
