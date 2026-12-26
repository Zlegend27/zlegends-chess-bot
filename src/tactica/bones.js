/* Sends every character's pose to the graphics card before a frame is drawn,
   instead of one at a time while it is. three.js uploads a character's bones
   the moment it is drawn, and a phone's graphics chip has to stop, put the
   half-drawn picture away and fetch it back for each one: some thirty times
   a frame, and twice that when shadows are drawn. Sent first, it never stops. */
import { Skeleton } from "three";

const pose = Skeleton.prototype.update;
/* Everyone drawn in the last frame, and those sent early for this one. */
let drawn = new Set(), sent = new Set();

/* Called by three.js for each character in a frame. One already sent needs
   nothing; one that wasn't in the last frame is posed as usual. */
Skeleton.prototype.update = function update() {
  drawn.add(this);
  if (!sent.has(this)) pose.call(this);
};

/** Draws a frame (`draw`) with everyone's pose sent first. The scene's
 *  matrices must be up to date. */
export function withBonesSent(renderer, draw) {
  for (const skeleton of drawn) {
    if (!skeleton.boneTexture) continue; // let go since
    pose.call(skeleton);
    renderer.initTexture(skeleton.boneTexture);
    sent.add(skeleton);
  }
  drawn = new Set();
  try { draw(); } finally { sent = new Set(); }
}
