/* The skins' materials (which skins there are, and how they are earned, is in
   looks.js). A skin is a picture drawn here in place of the wood grain and a
   few numbers (onePiece.js), so it costs no download, no new shapes and no new
   shaders. Each comes light for White and dark for Black, so the sides stay as
   easy to tell apart as they are in wood. */
import * as THREE from "three";
import { rng, woodTexture, makeMats } from "./pawn.js";
import { pieceMaterial, skinNumbers, PieceMaterial } from "./onePiece.js";

const S = 512;
/* The shades the modelled wood is painted with (carved.js), taken out again
   so a skin's own colours come through true. */
const TINT = { white: [0.896, 0.584, 0.275], black: [2.5, 1.45, 1.05] };
const linear = (c) => new THREE.Color(c).toArray();

/* ---- Painting. Every mark is drawn again past each edge, so the picture
   repeats without a seam. ---- */
function picture(base, seed, paint) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const g = cv.getContext("2d"), r = rng(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  g.lineCap = g.lineJoin = "round";
  const wrap = (x, y, reach, draw) => {
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      if (x + dx < -reach || x + dx > S + reach || y + dy < -reach || y + dy > S + reach) continue;
      g.save(); g.translate(x + dx, y + dy); draw(); g.restore();
    }
  };
  paint({ g, r, wrap });
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
/** Soft clouds of colour. */
function clouds({ g, r, wrap }, colours, { count = 60, from = 18, to = 90, strength = 0.22 } = {}) {
  for (let i = 0; i < count; i++) {
    const R = from + r() * (to - from), c = colours[(r() * colours.length) | 0], a = strength * (0.5 + r()), flat = 0.6 + r() * 0.8;
    wrap(r() * S, r() * S, R * 1.5, () => {
      const f = g.createRadialGradient(0, 0, 0, 0, 0, R);
      f.addColorStop(0, c); f.addColorStop(1, c + "00");
      g.globalAlpha = Math.min(1, a); g.scale(1, flat); g.fillStyle = f; g.fillRect(-R, -R, R * 2, R * 2);
    });
  }
}
/** Fine speckle. */
function specks({ g, r }, colours, count, size = 1.6, alpha = 0.4) {
  for (let i = 0; i < count; i++) {
    g.globalAlpha = alpha * (0.4 + r() * 0.6);
    g.fillStyle = colours[(r() * colours.length) | 0];
    g.fillRect(r() * S, r() * S, 0.6 + r() * size, 0.6 + r() * size);
  }
}
/** Cracks: the edges between scattered plates. `strokes` are drawn one over
 *  the other, [width, colour, strength], widest first. */
function cracks({ g, r }, plates, strokes, { gaps = 0 } = {}) {
  /* One point in each cell of a grid, and the lines between neighbours'
     meeting corners: plates of about one size, that wrap. */
  const n = plates, cell = S / n, at = [];
  for (let i = 0; i < n * n; i++) at.push([(r() - 0.5) * 0.85, (r() - 0.5) * 0.85]);
  const corner = (x, y) => { const p = at[((y % n + n) % n) * n + ((x % n + n) % n)]; return [(x + 0.5 + p[0]) * cell, (y + 0.5 + p[1]) * cell]; };
  const lines = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (const [dx, dy] of [[1, 0], [0, 1]]) {
    if (r() < gaps) continue;
    const a = corner(x, y), b = corner(x + dx, y + dy), mids = [];
    for (let k = 1; k < 5; k++) mids.push([a[0] + (b[0] - a[0]) * k / 5 + (r() - 0.5) * cell * 0.24, a[1] + (b[1] - a[1]) * k / 5 + (r() - 0.5) * cell * 0.24]);
    lines.push({ pts: [a, ...mids, b], w: 0.55 + r() * 0.75 });
  }
  for (const [width, colour, strength] of strokes) {
    g.globalAlpha = strength; g.strokeStyle = colour;
    for (const { pts, w } of lines) for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      if (!pts.some(([x, y]) => x + ox > -20 && x + ox < S + 20 && y + oy > -20 && y + oy < S + 20)) continue;
      g.lineWidth = width * w;
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x + ox, y + oy) : g.moveTo(x + ox, y + oy)));
      g.stroke();
    }
  }
}
/** Slices of pepperoni, kept apart from each other. */
function pepperoni({ g, r, wrap }, count, size, { face, rim, fat }) {
  const put = [];
  for (let tries = 0; put.length < count && tries < 400; tries++) {
    const x = r() * S, y = r() * S, R = size * (0.8 + r() * 0.4);
    const near = put.some((p) => { const dx = Math.abs(p.x - x), dy = Math.abs(p.y - y); return Math.hypot(Math.min(dx, S - dx), Math.min(dy, S - dy)) < p.R + R + 14; });
    if (near) continue;
    put.push({ x, y, R });
    const dots = Array.from({ length: 9 }, () => { const a = r() * 6.28, d = Math.sqrt(r()) * R * 0.78; return [Math.cos(a) * d, Math.sin(a) * d, R * (0.05 + r() * 0.08)]; });
    wrap(x, y, R + 6, () => {
      g.globalAlpha = 0.35; g.fillStyle = "#3a1206"; g.beginPath(); g.arc(2, 4, R + 2, 0, 7); g.fill();
      g.globalAlpha = 1; g.fillStyle = rim; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
      g.fillStyle = face; g.beginPath(); g.arc(-1, -1, R * 0.86, 0, 7); g.fill();
      g.globalAlpha = 0.75; g.fillStyle = fat;
      for (const [dx, dy, s] of dots) { g.beginPath(); g.arc(dx, dy, s, 0, 7); g.fill(); }
    });
  }
}

/* ---- The skins. `chips` is what a captured character breaks into, its last
   colour the ring's; `inside` is what the bishop's cut shows. ---- */
const PIECES = {
  pizza: {
    white: {
      paint: () => picture("#f3cf7e", 3, (p) => {
        clouds(p, ["#fff0bd", "#e6a549", "#c9772c"], { count: 80, strength: 0.34 });
        specks(p, ["#a85a20", "#fff3cf"], 900);
        pepperoni(p, 11, 34, { face: "#b23a22", rim: "#7e2213", fat: "#e08a5a" });
        specks(p, ["#3f6b2a", "#568437"], 70, 7, 0.9);
      }),
      look: { metal: linear("#d98a3e"), finish: [0.5, 0.4] },
      chips: ["#f3cf7e", "#c9772c", "#b23a22", "#ffe7ac", "#2563dc"], inside: "#fbe9bd",
    },
    black: {
      /* The sauce side: dark, with melted cheese run over it. */
      paint: () => picture("#4d130b", 4, (p) => {
        clouds(p, ["#7a2413", "#260805", "#38100a"], { count: 80, strength: 0.45 });
        cracks(p, 4, [[30, "#7a3d12", 0.8], [22, "#c98a35", 1], [9, "#e8b862", 0.6]], { gaps: 0.66 });
        specks(p, ["#2d4a1e", "#45682c"], 80, 7, 0.9);
      }),
      look: { metal: linear("#b9b2a8"), finish: [0.5, 0.4] },
      chips: ["#4d130b", "#7a2413", "#c98a35", "#260805", "#d3242f"], inside: "#c98a35",
    },
  },
  ice: {
    white: {
      paint: () => picture("#b9d8e8", 5, (p) => {
        clouds(p, ["#ffffff", "#8fbdd8", "#dff1fa"], { count: 70, strength: 0.4 });
        cracks(p, 5, [[7, "#ffffff", 0.35], [1.6, "#7fa9c2", 0.8], [0.8, "#ffffff", 0.9]], { gaps: 0.25 });
        specks(p, ["#ffffff"], 900, 1.6, 0.8);
      }),
      look: { metal: linear("#dfe8f0"), finish: [0.16, 1] },
      chips: ["#cfe3ee", "#ffffff", "#a9cbdf", "#e9f6fc", "#2563dc"], inside: "#f2fafe",
    },
    black: {
      paint: () => picture("#172730", 6, (p) => {
        clouds(p, ["#284450", "#0b1419", "#1d333d"], { count: 70, strength: 0.45 });
        cracks(p, 5, [[6, "#4c7384", 0.25], [1.4, "#9cc3d2", 0.7]], { gaps: 0.25 });
        specks(p, ["#a9cbd8"], 350, 1.4, 0.5);
      }),
      look: { metal: linear("#c3ccd6"), finish: [0.16, 1] },
      chips: ["#172730", "#284450", "#5f8797", "#0b1419", "#d3242f"], inside: "#4c7384",
    },
  },
  lava: {
    white: {
      paint: () => picture("#b9ada3", 7, (p) => {
        clouds(p, ["#d9d0c7", "#8f837b", "#c9beb4"], { count: 70, strength: 0.4 });
        specks(p, ["#6b615b", "#e9e2da"], 1500);
        cracks(p, 5, [[13, "#4a3a33", 0.45], [6.5, "#d9480f", 1], [2.8, "#ffb02e", 1]], { gaps: 0.12 });
      }),
      look: { metal: linear("#c98b4a"), glow: [1.5, 0.42, 0.05], finish: [0.72, 0.1] },
      chips: ["#b9ada3", "#8f837b", "#ff7a1c", "#d9d0c7", "#2563dc"], inside: "#ff9a3a",
    },
    black: {
      paint: () => picture("#1d1715", 8, (p) => {
        clouds(p, ["#332a27", "#0c0909", "#28201d"], { count: 70, strength: 0.5 });
        specks(p, ["#4a3f3a", "#080606"], 1500);
        cracks(p, 4, [[11, "#080505", 0.7], [5, "#b8330a", 1], [2, "#ff8a1e", 1]], { gaps: 0.4 });
      }),
      look: { metal: linear("#a9a29c"), glow: [1.1, 0.24, 0.03], finish: [0.72, 0.1] },
      chips: ["#1d1715", "#332a27", "#ff5a14", "#0c0909", "#d3242f"], inside: "#d9480f",
    },
  },
  demon: {
    white: {
      paint: () => picture("#dccfb8", 9, (p) => {
        clouds(p, ["#f1e8d6", "#b49f82", "#cdbda2"], { count: 70, strength: 0.36 });
        specks(p, ["#8a775d", "#fff8ea"], 1300);
        cracks(p, 4, [[11, "#5a4450", 0.4], [5, "#7a1fd0", 1], [2, "#d58bff", 1]], { gaps: 0.42 });
      }),
      look: { metal: linear("#8d8299"), glow: [0.62, 0.12, 1.35], finish: [0.5, 0.3] },
      chips: ["#dccfb8", "#b49f82", "#a24dff", "#f1e8d6", "#2563dc"], inside: "#c07bff",
    },
    black: {
      paint: () => picture("#19131f", 10, (p) => {
        clouds(p, ["#2e2338", "#09070c", "#231a2b"], { count: 70, strength: 0.5 });
        specks(p, ["#4a3d57", "#060408"], 1100);
        cracks(p, 4, [[10, "#060308", 0.7], [4.5, "#5c12a8", 1], [1.7, "#b45cff", 1]], { gaps: 0.42 });
      }),
      look: { metal: linear("#8b7f99"), glow: [0.42, 0.07, 1.0], finish: [0.3, 0.7] },
      chips: ["#19131f", "#2e2338", "#8a35e0", "#09070c", "#d3242f"], inside: "#7a1fd0",
    },
  },
};

const made = new Map();
/** The one material of a side's characters in a skin: plain wood for "wood"
 *  (and for a skin there isn't). */
export function skinMaterial(id, colour) {
  const skin = PIECES[id]?.[colour];
  if (!skin) return pieceMaterial(makeMats(colour).wood.map);
  const key = id + colour;
  if (!made.has(key)) {
    const m = new PieceMaterial({ map: skin.paint() });
    m.skin = skinNumbers({ ...skin.look, wood: TINT[colour].map((v) => 1 / v) });
    made.set(key, m);
  }
  return made.get(key);
}
/** What a side in a skin breaks into, for hitFx.wear; undefined for wood. */
export const skinPieces = (id, colour) => PIECES[id]?.[colour];

/* ---- The boards. Quieter than the pieces, and never glowing: the marks for
   the picked character and its squares have to stand out on them. ---- */
export const BOARDS = {
  wood: { light: "#EED6B0", dark: "#8A5229", frame: "#5C3317" },
  pizza: { light: "#f4d58c", dark: "#94351d", frame: "#a8652c" },
  ice: { light: "#e3eef4", dark: "#4f7d99", frame: "#2a4456" },
  lava: { light: "#b3a69c", dark: "#5c4840", frame: "#1c1513" },
  demon: { light: "#c3b2cc", dark: "#553063", frame: "#1d1026" },
};
const BOARD_PAINT = {
  pizza: {
    light: (c) => picture(c, 21, (p) => { clouds(p, ["#fff0bd", "#e0a04a"], { count: 60, strength: 0.3 }); specks(p, ["#b9702c"], 500); }),
    dark: (c) => picture(c, 22, (p) => { clouds(p, ["#b1492a", "#6d2312"], { count: 60, strength: 0.32 }); specks(p, ["#4f7a33", "#e0a04a"], 90, 6, 0.7); }),
    frame: (c) => picture(c, 23, (p) => { clouds(p, ["#d08a42", "#6d3a17"], { count: 90, strength: 0.4 }); specks(p, ["#4a240d"], 900); }),
    finish: [0.6, 0.6, 0.75],
  },
  ice: {
    light: (c) => picture(c, 24, (p) => { clouds(p, ["#ffffff", "#c5dae6"], { count: 60, strength: 0.4 }); specks(p, ["#ffffff"], 700); }),
    dark: (c) => picture(c, 25, (p) => { clouds(p, ["#6b9ab5", "#386078"], { count: 60, strength: 0.4 }); cracks(p, 4, [[5, "#a9cbdd", 0.18], [1.4, "#cfe6f2", 0.6]], { gaps: 0.35 }); }),
    frame: (c) => picture(c, 26, (p) => { clouds(p, ["#3d6177", "#182a37"], { count: 80, strength: 0.4 }); specks(p, ["#cfe6f2"], 500); }),
    finish: [0.62, 0.55, 0.5],
  },
  lava: {
    light: (c) => picture(c, 27, (p) => { clouds(p, ["#c4b9b0", "#857971"], { count: 60, strength: 0.4 }); specks(p, ["#6b615b", "#d9d0c7"], 1200); }),
    dark: (c) => picture(c, 28, (p) => { clouds(p, ["#735c52", "#43342e"], { count: 60, strength: 0.4 }); cracks(p, 4, [[8, "#1d1412", 0.6], [2.6, "#c2410c", 0.85], [1, "#f59a35", 0.85]], { gaps: 0.35 }); }),
    frame: (c) => picture(c, 29, (p) => { clouds(p, ["#332724", "#0d0909"], { count: 80, strength: 0.5 }); specks(p, ["#c2410c", "#5a4841"], 500); }),
    finish: [0.8, 0.75, 0.7],
  },
  demon: {
    light: (c) => picture(c, 30, (p) => { clouds(p, ["#dccfe2", "#9a86a6"], { count: 60, strength: 0.4 }); cracks(p, 3, [[1.6, "#7a6488", 0.5]], { gaps: 0.55 }); specks(p, ["#7a6488"], 700); }),
    dark: (c) => picture(c, 31, (p) => { clouds(p, ["#6d4380", "#371d43"], { count: 60, strength: 0.4 }); cracks(p, 3, [[1.8, "#a875c4", 0.45]], { gaps: 0.5 }); }),
    frame: (c) => picture(c, 32, (p) => { clouds(p, ["#38214a", "#0d0713"], { count: 80, strength: 0.5 }); specks(p, ["#8a4fc0"], 400); }),
    finish: [0.66, 0.62, 0.55],
  },
};
const boards = new Map();
/** A board's three materials: { light, dark, frame }. */
export function boardMaterials(id) {
  const name = BOARDS[id] ? id : "wood";
  if (!boards.has(name)) {
    const paint = BOARD_PAINT[name], finish = paint?.finish ?? [0.6, 0.6, 0.55];
    boards.set(name, Object.fromEntries(["light", "dark", "frame"].map((part, i) => {
      const base = BOARDS[name][part];
      const map = paint ? paint[part](base) : woodTexture({ base, shade: base, grain: "#3b2210" }, { seed: [5, 9, 3][i], lines: 30 });
      map.repeat.set(0.5, 0.5);
      return [part, new THREE.MeshStandardMaterial({ map, roughness: finish[i] })];
    })));
  }
  return boards.get(name);
}
