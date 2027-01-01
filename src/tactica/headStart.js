/* The pictures of the world Tactica is about to open in, sent for while its
   code is still arriving, instead of once the scene is built. */
import { fetchSky, fetchModel } from "./sets/art.js";
import { fetchWorld } from "./sets/baked.js";
import { WORLDS } from "./worlds.js";
import { loadSetting } from "../utils/storage";

const RUSH_MODELS = ["bosses/zlegend", "worlds/space/crystals", "worlds/space/cat"];

/** Downloads what Puzzle Rush Tactica opens with, one file after another,
 *  so it is on the device by the time it's tapped. Only the files: nothing is
 *  unpacked, so a visitor who never opens it loses no memory to it. */
export async function fetchAhead() {
  const files = ["pieces.glb", ...RUSH_MODELS.map((m) => `${m}.glb`), ...["far.webp", "near.webp", "back.webp", "ground.glb"].map((f) => `worlds/space/${f}`), "weapons.glb"];
  for (const f of files) {
    const res = await fetch(`/tactica/${f}`, { priority: "low" });
    await res.arrayBuffer();
  }
}

/** `start` is the mode opened directly, or null for the front screen, which
 *  shows the furthest world reached. Puzzle Rush has a world of its own. */
export function headStart(start) {
  if (start === "blitz") {
    fetchWorld("space");
    for (const url of RUSH_MODELS) fetchModel(`/tactica/${url}.glb`);
    return;
  }
  const reached = start ? 0 : Number(loadSetting("tacticaRunReached", 0)) || 0;
  const { id } = WORLDS[reached] ?? WORLDS[0];
  fetchSky(id);
  fetchWorld(id);
}
