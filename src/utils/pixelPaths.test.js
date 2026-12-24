import { describe, it, expect } from "vitest";
import { pixelPaths } from "./pixelPaths";
import { ZPIX, TPIX, ZREDMASK, ZBLINDFOLD } from "../components/PixelAvatar";

/* The pixels a set of paths covers, as rows of letters again. */
function draw(paths, rows) {
  const out = rows.map((r) => Array(r.length).fill("."));
  for (const { ch, d } of paths) {
    for (const [, x, y, w] of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
      for (let i = 0; i < Number(w); i++) out[y][Number(x) + i] = ch;
    }
  }
  return out.map((r) => r.join(""));
}

describe("pixelPaths", () => {
  it("covers exactly the pixels of each sprite", () => {
    for (const rows of [ZPIX, TPIX, ZREDMASK, ZBLINDFOLD]) expect(draw(pixelPaths(rows), rows)).toEqual(rows);
  });
  it("uses one path per colour", () => {
    expect(pixelPaths(["aab", ".a."])).toEqual([{ ch: "a", d: "M0 0h2v1h-2zM1 1h1v1h-1z" }, { ch: "b", d: "M2 0h1v1h-1z" }]);
  });
  it("keeps the overlap apart from the plain drawing", () => {
    const rows = ["a"];
    expect(pixelPaths(rows, 0.5)[0].d).toBe("M0 0h1.5v1.5h-1.5z");
    expect(pixelPaths(rows)[0].d).toBe("M0 0h1v1h-1z");
  });
});
