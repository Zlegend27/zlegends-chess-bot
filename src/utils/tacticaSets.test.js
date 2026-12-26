import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { PIECE_SETS } from "./pieceSets.js";
import { BOARD_COLORS } from "./boardColors.js";
import { SKINS } from "../tactica/looks.js";
import { BOARDS } from "../tactica/pieces/skins.js";

/* Every skin a Tactica boss gives is also a piece set and a board here. */
describe("Tactica's skins on the regular boards", () => {
  for (const skin of SKINS.filter((s) => s.world != null)) {
    it(`${skin.name} has a piece set with all twelve pictures`, () => {
      const set = PIECE_SETS.find((s) => s.skin === skin.id);
      expect(set.label).toBe(skin.name);
      for (let type = 1; type <= 6; type++) for (const white of [true, false]) {
        expect(existsSync(new URL(`../../public${set.svgUrl(type, white)}`, import.meta.url)), set.svgUrl(type, white)).toBe(true);
      }
    });
    it(`${skin.name} has a board in Tactica's colours`, () => {
      const { label, light, dark } = BOARD_COLORS.find((b) => b.skin === skin.id);
      expect({ label, light, dark }).toEqual({ label: skin.name, light: BOARDS[skin.id].light, dark: BOARDS[skin.id].dark });
    });
  }
  it("locks nothing else", () => {
    const ids = SKINS.map((s) => s.id);
    for (const x of [...PIECE_SETS, ...BOARD_COLORS]) if (x.skin) expect(ids).toContain(x.skin);
  });
});
