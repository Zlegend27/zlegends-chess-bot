/* Board square color themes -- squares are plain CSS-colored divs (no
   images), so each theme is just a light/dark hex pair applied via the
   --boardLight/--boardDark custom properties on .root, rather than
   swapping in the whole board SVGs these were sourced from. */
export const BOARD_COLORS = [
  { id: "default", label: "Classic", light: "#C9C2E8", dark: "#4A2A7A" },
  { id: "standard", label: "Standard", light: "#EEEED2", dark: "#769656" },
  /* Her own palette (see the --sh-* comment in tokens.css) -- dark squares
     reuse --sh-red exactly rather than inventing a new value. Light square
     is a step brighter than --sh-text so it still reads as a light square
     next to that dark red, not just "less red." */
  { id: "sweetheart", label: "Sweetheart", light: "#FDE2ED", dark: "#C23B4E" },
  { id: "blue", label: "Blue", light: "#ffffff", dark: "#96dbff" },
  { id: "green", label: "Green", light: "#fff2d4", dark: "#8cc936" },
  /* Chess Tactica's boards, in its own colours (BOARDS in
     tactica/pieces/skins.js; a test keeps them the same). Each is earned
     with the piece set of the same name: `skin` is its id in looks.js. */
  { id: "pizza", label: "Pizza", light: "#f4d58c", dark: "#94351d", skin: "pizza" },
  { id: "ice", label: "Ice", light: "#e3eef4", dark: "#4f7d99", skin: "ice" },
  { id: "lava", label: "Lava", light: "#b3a69c", dark: "#5c4840", skin: "lava" },
  { id: "demon", label: "Demon", light: "#c3b2cc", dark: "#553063", skin: "demon" },
];

export function getBoardColor(id) {
  return BOARD_COLORS.find(c => c.id === id) || BOARD_COLORS[0];
}
