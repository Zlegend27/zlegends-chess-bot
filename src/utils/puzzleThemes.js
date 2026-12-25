/* The puzzle themes worth telling a player about, out of Lichess's many tags
   (scripts/import-tactica-puzzles.mjs stores them as one-letter codes to
   keep the files small). In order of how much each says about the puzzle:
   the first one a puzzle has is the one shown. */
const THEMES = [
  ["mateIn1", "a", "Mate in 1"],
  ["smotheredMate", "b", "Smothered mate"],
  ["backRankMate", "c", "Back rank mate"],
  ["mateIn2", "d", "Mate in 2"],
  ["mateIn3", "e", "Mate in 3"],
  ["fork", "f", "Forks"],
  ["pin", "g", "Pins"],
  ["skewer", "h", "Skewers"],
  ["doubleCheck", "i", "Double check"],
  ["discoveredAttack", "j", "Discovered attacks"],
  ["trappedPiece", "k", "Trapped pieces"],
  ["hangingPiece", "l", "Free pieces"],
  ["deflection", "m", "Deflections"],
  ["attraction", "n", "Luring a piece"],
  ["capturingDefender", "o", "Taking the defender"],
  ["intermezzo", "p", "In-between moves"],
  ["sacrifice", "q", "Sacrifices"],
  ["promotion", "r", "Promoting a pawn"],
  ["advancedPawn", "s", "Advanced pawns"],
  ["defensiveMove", "t", "Defending"],
  ["quietMove", "u", "Quiet moves"],
  ["exposedKing", "v", "Exposed king"],
  ["endgame", "w", "Endgames"],
];

/** Lichess's space-separated tags as our codes, most telling first. */
export function encodeThemes(tags) {
  const has = new Set((tags || "").split(" "));
  return THEMES.filter(([tag]) => has.has(tag)).map(([, code]) => code).join("");
}

/** The code of a puzzle's main theme ("" if it has none we name). Takes a
 *  puzzle from the big pool (codes) or the bundled set (Lichess's tags). */
export function mainTheme(puzzle) {
  const t = puzzle?.themes;
  return (Array.isArray(t) ? encodeThemes(t.join(" ")) : t || "")[0] || "";
}

const NAMES = new Map(THEMES.map(([, code, name]) => [code, name]));
/** What a theme's code is called, for players. */
export const themeName = (code) => NAMES.get(code) || "";
