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

export const PIECE_SETS = [
  { id: "classic", label: "Classic", svgUrl: pieceSvgUrl },
  { id: "standard", label: "Standard", svgUrl: cburnettPieceSvgUrl },
  { id: "wood", label: "Wood", svgUrl: lazySet("wood") },
  { id: "sweetheart", label: "Sweetheart", svgUrl: sweetheartPieceUrl },
];

export function getPieceSet(id) {
  return PIECE_SETS.find(s => s.id === id) || PIECE_SETS[0];
}
