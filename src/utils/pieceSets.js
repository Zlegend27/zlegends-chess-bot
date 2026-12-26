import { pieceSvgUrl } from "./chessPieceSvg";
import { sweetheartPieceUrl } from "./sweetheartPieceSvg";
import { cburnettPieceSvgUrl } from "./cburnettPieceSvg";

/* Standard is the default set, so it comes with the first page (about 11
   KB): loaded on demand, a first visit drew Classic pieces for a moment and
   then swapped them. Wood (about 22 KB) still loads when chosen; until it
   has, it draws as Classic. App.jsx loads the chosen set at start and every
   set when the Piece Designs picker opens, then redraws. */
const LOADERS = {
  wood: () => import("./woodPieceSvg").then((m) => m.woodPieceSvgUrl),
};
const loaded = {};

/** Loads a set's drawings if it needs loading. Resolves when it's ready. */
export function loadPieceSet(id) {
  if (!LOADERS[id] || loaded[id]) return Promise.resolve();
  return LOADERS[id]().then((svgUrl) => { loaded[id] = svgUrl; }, () => { /* offline: stays Classic */ });
}

const lazySet = (id) => (type, isWhite) => (loaded[id] ?? pieceSvgUrl)(type, isWhite);

/* Chess Tactica's skins as piece sets: its own characters, photographed by
   scripts/tactica-piece-sets.mjs. Each is earned by beating a boss there;
   `skin` is its id in tactica/looks.js, which knows which are earned. */
const NAMES = { 1: "pawn", 2: "knight", 3: "bishop", 4: "rook", 5: "queen", 6: "king" };
const skinSet = (id, label) => ({ id, label, skin: id, svgUrl: (type, isWhite) => `/pieces/${id}/${isWhite ? "w" : "b"}-${NAMES[type]}.webp` });

export const PIECE_SETS = [
  { id: "classic", label: "Classic", svgUrl: pieceSvgUrl },
  { id: "standard", label: "Standard", svgUrl: cburnettPieceSvgUrl },
  { id: "wood", label: "Wood", svgUrl: lazySet("wood") },
  { id: "sweetheart", label: "Sweetheart", svgUrl: sweetheartPieceUrl },
  skinSet("pizza", "Pizza"),
  skinSet("ice", "Ice"),
  skinSet("lava", "Lava"),
  skinSet("demon", "Demon"),
];

export function getPieceSet(id) {
  return PIECE_SETS.find(s => s.id === id) || PIECE_SETS[0];
}
