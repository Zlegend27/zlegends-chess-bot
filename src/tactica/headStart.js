/* The pictures of the world Tactica is about to open in, sent for while its
   code is still arriving, instead of once the scene is built. */
import { fetchSky, fetchModel } from "./sets/art.js";
import { fetchWorld } from "./sets/baked.js";
import { WORLDS } from "./worlds.js";
import { loadSetting } from "../utils/storage";

/** `start` is the mode opened directly, or null for the front screen, which
 *  shows the furthest world reached. Puzzle Rush has a world of its own. */
export function headStart(start) {
  if (start === "blitz") {
    fetchWorld("space");
    for (const url of ["bosses/zlegend", "worlds/space/crystals", "worlds/space/cat"]) fetchModel(`/tactica/${url}.glb`);
    return;
  }
  const reached = start ? 0 : Number(loadSetting("tacticaRunReached", 0)) || 0;
  const { id } = WORLDS[reached] ?? WORLDS[0];
  fetchSky(id);
  fetchWorld(id);
}
