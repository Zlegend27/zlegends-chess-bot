/* The mark and colour for each move grade in a game review. */
export const GRADE_TAG = { brilliant: "!!", great: "!", best: "★", excellent: "✓", good: "•", book: "≡", forced: "→", inaccuracy: "?!", miss: "✗", mistake: "?", blunder: "??" };
/* What each grade means, in a line (the report's key). */
export const GRADE_MEANING = {
  brilliant: "Gives up material, and it works",
  great: "The only move that holds, or one that turns the game",
  best: "The engine's top choice",
  excellent: "Almost as good as the best",
  good: "Fine, but there was better",
  book: "Known opening theory",
  forced: "The only legal move",
  inaccuracy: "Gives away a little",
  miss: "Didn't punish the opponent's slip",
  mistake: "Gives away a lot",
  blunder: "Throws away the game or a lot of material",
};
export const GRADE_COLOR = { brilliant: "#3EE7F5", great: "#4EA8DE", best: "#6FCF97", excellent: "#8FD9A8", good: "#C9C2E8", book: "#9D8FC4", forced: "#9D8FC4", inaccuracy: "#F5D93E", miss: "#FF8A5C", mistake: "#F0A548", blunder: "#F05348" };
/* A grade's colour as text. The bright set is made for dark panels, so the
   light theme mixes in dark ink to stay readable on cream. */
export const gradeInk = (grade, light) => (light ? `color-mix(in srgb, ${GRADE_COLOR[grade]} 50%, #3A0A24)` : GRADE_COLOR[grade]);
