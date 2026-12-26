/* The bots of Regular Chess: each level is one of Tactica's bosses, playing
   somewhere in his own world that the Chess Run never goes. The strength of
   each is the site's own level (utils/difficulties.js), found by name. */
import { DIFFICULTIES } from "../utils/difficulties.js";

/* The levels by position, which is how a saved game remembers its bot. Rank
   Bot is left out: his games feed your rank. */
export const BOTS = DIFFICULTIES.filter((d) => d.id !== "rank");

const WHO = {
  "Dumb Bot": { name: "Pizza Monster", face: "pizza", place: "alley", where: "the dumpster" },
  "1000 Elo": { name: "Polar Bear", face: "bear", place: "cave", where: "the ice cave" },
  "1500 Elo": { name: "Fire Dragon", face: "dragon", place: "hoard", where: "the dragon's treasure" },
  "2000 Elo": { name: "Demon", face: "demon", place: "throne", where: "the throne hall" },
  Engine: { name: "Zlegend2700", face: "zlegend", place: "moon", where: "his moon base" },
};

/** Who a level is: { name, face, place, where, rating }. */
export const botAt = (i) => {
  const level = BOTS[Math.min(BOTS.length - 1, Math.max(0, i))];
  return { ...WHO[level.label], rating: level.label === "Engine" ? "Engine" : String(level.strength) };
};
/** The levels' positions, weakest first: the order they are shown in. */
export const BOT_ORDER = BOTS.map((_, i) => i).sort((a, b) => BOTS[a].strength - BOTS[b].strength);
