import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { BOTS, BOT_ORDER, botAt } from "./bots.js";
import { PLACES } from "./sets/places.js";
import { MEMORIES } from "./memories.js";

describe("the bots of Regular Chess", () => {
  it("keeps every level where saved games expect it", () => {
    expect(BOTS.map((b) => b.label)).toEqual(["1000 Elo", "1500 Elo", "2000 Elo", "Engine", "Dumb Bot"]);
  });
  it("goes from the pizza monster up to Zlegend2700", () => {
    expect(BOT_ORDER.map((i) => botAt(i).name)).toEqual(["Pizza Monster", "Polar Bear", "Fire Dragon", "Demon", "Zlegend2700"]);
    expect(BOT_ORDER.map((i) => botAt(i).rating)).toEqual(["400", "1000", "1500", "2000", "Engine"]);
  });
  it("gives every bot a face and a place of its own", () => {
    expect(new Set(BOT_ORDER.map((i) => botAt(i).place)).size).toBe(BOTS.length);
    for (const i of BOT_ORDER) expect(existsSync(`public/tactica/portraits/bot-${botAt(i).face}.webp`)).toBe(true);
  });
  it("has every place's pictures", () => {
    for (const id of [...BOT_ORDER.map((i) => botAt(i).place), ...MEMORIES.map((m) => m.place)]) {
      expect(PLACES[id]).toBeTruthy();
      for (const f of ["far.webp", "back.webp", "near.webp", "ground.glb"]) expect(existsSync(`public/tactica/worlds/${id}/${f}`)).toBe(true);
      expect(existsSync(`public/tactica/worlds/${id}/mid.webp`)).toBe(!!PLACES[id].mid);
    }
  });
});
