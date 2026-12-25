/* Skins: how your own six characters look, and what your board is made of.
   Beating a world's boss earns that world's pair, for good. They are looks
   only: nothing about play changes, and every side keeps its coloured rings.

   Nothing new is saved for the earning itself. A world's memory wakes when
   its boss falls (memories.js), and is already kept on the device and the
   account, so a skin is earned exactly when that memory is: players who beat
   a boss before skins existed have theirs already. Only what is worn is
   saved here. Pieces and board are chosen apart. */
import { loadSetting, saveSetting } from "../utils/storage.js";
import { noteTacticaChange } from "./accountSync.js";
import { MEMORIES, openMemories } from "./memories.js";
import { loadStory } from "./story.js";
import { WORLDS } from "./worlds.js";

/** In the order they are earned. `world` is whose boss gives it. */
export const SKINS = [
  { id: "wood", name: "Wood", world: null },
  { id: "pizza", name: "Pizza", world: 0 },
  { id: "ice", name: "Ice", world: 1 },
  { id: "lava", name: "Lava", world: 2 },
  { id: "demon", name: "Demon", world: 3 },
];
const KEY = "tacticaLooks";
const known = (id) => (SKINS.some((s) => s.id === id) ? id : "wood");

/** The skin a world's boss gives. */
export const skinOfWorld = (world) => SKINS.find((s) => s.world === world) ?? null;
/** What still has to be done for a skin, for the picker. */
export const howToEarn = (skin) => `Beat ${WORLDS[skin.world].boss.replace(/^The/, "the")}`;

/** Ids of the skins earned so far. */
export function earnedSkins(open = openMemories({ reached: Number(loadSetting("tacticaRunReached", 0)) || 0, beaten: loadStory().beaten })) {
  return SKINS.filter((s) => s.world == null || MEMORIES.some((m) => m.world === s.world && open.includes(m.id))).map((s) => s.id);
}

/** What is worn: { pieces, board }, each a skin's id. */
export function loadLooks() {
  const saved = loadSetting(KEY, null);
  return { pieces: known(saved?.pieces), board: known(saved?.board) };
}
export function saveLooks(looks) {
  saveSetting(KEY, looks);
  noteTacticaChange();
  return looks;
}

/** Puts what is worn on a scene. */
export function wearLooks(scene, looks = loadLooks()) {
  scene.setSkin(looks.pieces);
  scene.setBoard(looks.board);
}
