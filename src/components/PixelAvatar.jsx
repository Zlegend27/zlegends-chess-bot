import { pixelPaths } from "../utils/pixelPaths";

/* ---------------- pixel avatars (original art) ---------------- */
export const ZPAL = { p: "#6c0eff", y: "#b8ea85", t: "#48b2a7", f: "#f5a7db", c: "#7cfff1", s: "#d39a69", g: "#e9ea85", d: "#9cc16e", w: "#edffdf", r: "#ff4c5b", q: "#64d3c7" };
export const ZPIX = [
  "................................",
  ".......pppppppp.................",
  "......pyyyyyyyyppp..............",
  ".......pddyyyyyyyypp............",
  "........pddyyyyyyyyypp..........",
  ".........pyyyyyppyyyyyp.........",
  ".....ppppyyypppwwpppyyyp........",
  "....pyyyyyypcpswwwpcpywp........",
  "....pyyywypcpppsspppcpywp.......",
  "...pppyyypcpwywppywypcpyp..pp...",
  "...pgpyyyppyyyyyyyyyyppyp.pgp...",
  "....pgpyyyyyyypyyyppyyyyppgp....",
  ".....pgpdyyypptpypttpyydpgp.....",
  "......pgpypptttppttttpypgp......",
  "......pgsptppppptttrtppsgp......",
  ".......pgpcppppttttrttpgp.......",
  "........ppcppppttttrttpp........",
  ".........ypccccccccctpy.........",
  "..........ypqccccccqpy..........",
  ".........ppyppppppppypp.........",
  ".........pypppsffspppyp.........",
  "..........ppppfssfpppp..........",
  ".........pffpffsfgfpffp.........",
  "........psspfffsffffpssp........",
  "........pccppffsfffppccp........",
  ".........pppppppppppppp.........",
  ".........ptpppppppppptp.........",
  ".........ptpppppppppptp.........",
  "..........ppsspttpsspp..........",
  "...........pffppppffp...........",
  "...........pssp..pssp...........",
  "............pp....pp............",
];
/* The Chess Tactica pawn: the white wooden pawn with its big eyes, sword
   raised and shield up, in the chess set's colours. */
export const TPAL = { o: "#2a1406", w: "#FDF3E7", s: "#DECDBC", e: "#ffffff", k: "#0c0806", m: "#c9cdd3", n: "#f4f6f8", h: "#5b3a1e", r: "#3b2414", b: "#a8733d", y: "#c9a14a", f: "#1d4a2c" };
export const TPIX = [
  "....................o...",
  "........oooooo.....ono..",
  "........owwwso.....omo..",
  ".......owwwwwso....omo..",
  "......owkkwwkkso...omo..",
  "......oweewweeso...omo..",
  "......owekwwekso...omo..",
  "......owwwwwwwso...omo..",
  ".......owwwwwso....omo..",
  "........oooooo.....omo..",
  ".........owwo.....ohhho.",
  ".ooooo.owwwwwso....oho..",
  "orrrrro.owwwsoooooooooo.",
  "orbbbro.owwwswwwwwwwwwo.",
  "orbybroowwwwwsooooooooo.",
  "orbybrowwwwwwwso........",
  "orbbbrowwwwwwwwso.......",
  ".orrrowwwwwwwwwso.......",
  "..ooosssssssssssso......",
  "...owwwwwwwwwwwwwso.....",
  "...offffffffffffffo.....",
  "...oooooooooooooooo.....",
];
export const JPAL = { o: "#150C24", p: "#8B2FC9", c: "#3EE7F5", s: "#F5D93E", w: "#E9B8FF" };
export const JPIX = [
  ".........so.",
  ".........so.",
  ".oooooooooo.",
  ".oppppppppo.",
  ".oppppppppo.",
  ".occcccccco.",
  ".occcccccco.",
  ".oppppppppo.",
  ".opwppppppo.",
  ".oppppppppo.",
  ".oppppppppo.",
  ".oooooooooo.",
];

/* ---------------- pixel book icon (Openings library button) ---------------- */
export const BPAL = { o: "#8B2FC9", w: "#F4EFFF", t: "#3EE7F5" };
export const BPIX = [
  "oooooo.oooooo",
  "owwwww.wwwwwo",
  "owtwww.wtwwwo",
  "owwwww.wwwwwo",
  "owtwww.wtwwwo",
  "owwwww.wwwwwo",
  "owtwww.wtwwwo",
  "owwwww.wwwwwo",
  "oooooo.oooooo",
];

/* ---------------- pixel ship icon (Home nav button) ----------------
 * Stylized pixel-art take on the "Zlegend's Retrograde" ship art --
 * gradient hull (blue nose -> violet -> magenta tail), a pink ring
 * crossing the middle, a small teal planet by the nose, and a dark
 * cockpit-window strip. Same rows/palette convention as ZPIX above. */
export const SPAL = {
  n: "#150C24", l: "#8FD9E8", b: "#8B93E8", v: "#6B4FC9", m: "#B06FE0",
  r: "#FF6FD8", t: "#7FE8C8", d: "#2E8F73", k: "#1B1030", c: "#9CF0FF",
};
export const SPIX = [
  ".................ntt",
  "...............nlldt",
  "............nlllllln",
  ".........nbbbbbbbbn",
  "......nbbbbbbbrbbbn",
  "....nvvvvvvrvvvvvn",
  "...nvvvvvrvvvvvvn",
  "..nvvvkckcvvvvvn",
  "..nvvvckckvvvvn",
  ".nmmrmmmmmmmmn",
  ".nmmmmmmmmmmn",
  "..nmnmnmmmn",
];

/* ---------------- pixel star icon (Puzzles button) ---------------- */
export const PPAL = { o: "#F5D93E" };
export const PPIX = [
  ".....o.....",
  ".....o.....",
  "....ooo....",
  "..o.ooo.o..",
  ".o..ooo..o.",
  "oo.ooooo.oo",
  ".o..ooo..o.",
  "..o.ooo.o..",
  "....ooo....",
  ".....o.....",
  ".....o.....",
];

export default function PixelAvatar({ rows, pal, size, className }) {
  const cols = Math.max(0, ...rows.map((row) => row.length));
  return (
    <svg viewBox={`0 0 ${cols} ${rows.length}`} width={size} height={size} className={className} style={{ imageRendering: "pixelated", shapeRendering: "crispEdges" }} aria-hidden="true">
      {pixelPaths(rows).map(({ ch, d }) => <path key={ch} d={d} fill={pal[ch]} />)}
    </svg>
  );
}

/* Zlegend2700's own sprite (ZPIX), cropped to his hooded face, with a dark
   blindfold over his eyes knotted at the side: the Blind Chess Trainer's
   button on Learn. Made from ZPIX so it always matches him. */
export const ZBLINDFOLD_PAL = { ...ZPAL, B: "#1d1033", L: "#4a3a78" };
export const ZBLINDFOLD = (() => {
  const rows = ZPIX.map((r) => [...r]);
  for (let x = 8; x <= 23; x++) {
    if (rows[14][x] !== ".") rows[14][x] = "L";
    if (rows[15][x] !== ".") rows[15][x] = "B";
    if (rows[16][x] !== ".") rows[16][x] = "B";
  }
  for (const [y, x] of [[15, 24], [16, 25], [17, 25], [17, 26], [18, 26]]) rows[y][x] = "B";
  return rows.slice(3, 23).map((r) => r.slice(6, 26).join(""));
})();

/* No-Look Chess's icon on Play: the same face with a plain red cloth
   mask tied over his eyes. Our own mask, on purpose: no horns, no emblem,
   nothing taken from anyone's character. */
export const ZREDMASK_PAL = { ...ZPAL, L: "#E23A4E", B: "#B01029", D: "#6E0A1C" };
export const ZREDMASK = (() => {
  const rows = ZPIX.map((r) => [...r]);
  for (let x = 8; x <= 23; x++) {
    for (const [y, c] of [[13, "L"], [14, "B"], [15, "B"], [16, "B"], [17, "D"]]) if (rows[y][x] !== ".") rows[y][x] = c;
  }
  for (const [y, x] of [[14, 24], [15, 24], [15, 25], [16, 25], [16, 26], [17, 26], [17, 27], [18, 25], [19, 26]]) rows[y][x] = "B";
  return rows.slice(3, 24).map((r) => r.slice(6, 28).join(""));
})();

/* The site's Zlegend2700 with a small yellow laser gun in his right
   hand: Home's board button, and the end of a heartbreak replay. */
export const ZGUN_PAL = { ...ZPAL, Y: "#F5D93E", Z: "#B8901A", W: "#FFFFFF" };
export const ZGUN = (() => {
  const rows = ZPIX.map((r) => [...r]);
  const put = (y, x, c) => { rows[y][x] = c; };
  for (let x = 23; x <= 28; x++) put(21, x, "p");
  put(22, 22, "p"); for (let x = 23; x <= 27; x++) put(22, x, "Y"); put(22, 28, "W");
  put(23, 22, "p"); put(23, 23, "Y"); put(23, 24, "Z"); for (let x = 25; x <= 28; x++) put(23, x, "p");
  put(24, 23, "p"); put(24, 24, "p");
  return rows.map((r) => r.join(""));
})();
