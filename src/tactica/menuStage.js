/* The front screen's picture: your own six characters lined up on the board,
   facing you, in the world your run has reached. The camera drifts a little
   from side to side, and now and then one of them glances at a neighbour or
   gives a small hop. */
import { TacticaScene } from "./scene";
import { wearLooks } from "./looks";
import { dressTrashBin } from "./sets/trashBin";
import { artSettled } from "./sets/art";
import { litAsBin } from "./sets/lights";

/* The world to show, by the furthest world reached. Only the bin comes with
   the menu; the others load when they are the one to show. */
const WORLD = [
  async () => dressTrashBin,
  () => import("./sets/icyLake").then((m) => m.dressIcyLake),
  () => import("./sets/volcano").then((m) => m.dressVolcano),
  () => import("./sets/demonRealm").then((m) => m.dressDemonRealm),
];
export const loadWorld = (reached) => (WORLD[reached] ?? WORLD[0])().catch(() => dressTrashBin);

/* Who stands where, in board units from the middle: the four tall ones at
   the back, with the pawn and the rook in front of the gaps. `sq` only tells
   them apart. */
const LINE_UP = [
  { sq: 27, type: 5, x: -0.44, z: -0.1 },
  { sq: 28, type: 6, x: 0.44, z: -0.1 },
  { sq: 34, type: 3, x: -1.27, z: -0.3 },
  { sq: 37, type: 2, x: 1.27, z: -0.3 },
  { sq: 19, type: 1, x: -0.88, z: 0.85 },
  { sq: 21, type: 4, x: 0.88, z: 0.85 },
];
const WIDTH = 3.55, HEIGHT = 2.35, MIDDLE = 0.82;
const DRIFT = 0.11, DRIFT_SPEED = 0.22;
/* The most pixels drawn: a big sharp monitor would otherwise draw five times
   what a phone does. */
const MAX_PIXELS = 4.2e6;

/** `lineUp` and `size` (how much room it needs, in board units, and the height
 *  of its middle) stand another cast there instead: the 1v1 lobby's two
 *  champions (duelStage.js). `glances` off and they keep facing their way;
 *  `onCast(entries)` hears when they have stepped in. */
export function menuStage(host, dressWorld, { sweetheart, onLost, lineUp = LINE_UP, size = { width: WIDTH, height: HEIGHT, middle: MIDDLE }, glances = true, onCast = null }) {
  const scene = new TacticaScene(host, {
    onLost,
    later: true,
    flipped: false,
    colors: {
      background: sweetheart ? "#FFF2F6" : "#060507",
      highlight: "#3EE7F5", target: "#F5D93E", attack: "#F05348", select: "#3EE7F5",
    },
  });
  wearLooks(scene);
  const world = dressWorld(scene);
  if (dressWorld !== dressTrashBin) scene.next = litAsBin(scene.scene);
  scene.everyFrame.push((dt) => world.update(dt));

  let live = true, distance = 8, eye = 1.75, t = 0, next = 2.5, cleared = 0;
  const still = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const cast = [];

  const aim = () => {
    const a = still ? 0.05 : Math.sin(t * DRIFT_SPEED + 0.4) * DRIFT;
    for (const p of [scene.camPos, scene.goalPos]) p.set(Math.sin(a) * distance, eye, Math.cos(a) * distance);
    for (const p of [scene.camLook, scene.goalLook]) p.set(0, eye, 0);
  };

  /** Puts the line-up in the middle of `free` ({ left, top, right, bottom }
   *  in page pixels inside the view): the part the menu leaves open. */
  const frame = (free) => {
    const w = host.parentElement.clientWidth, h = host.parentElement.clientHeight;
    if (!w || !h || !live) return;
    const wide = free.left > 0;
    scene.fov = wide ? 40 : 54;
    eye = wide ? 1.45 : 1.75;
    const ratio = Math.min(window.devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / (w * h)));
    if (ratio < scene.renderer.getPixelRatio()) scene.renderer.setPixelRatio(ratio);
    const k = Math.min((free.right - free.left) / size.width, (free.bottom - free.top) / size.height); // pixels a unit
    distance = Math.min(9.2, h / (2 * Math.tan((scene.fov * Math.PI) / 360) * k) + 0.4);
    const unit = h / (2 * Math.tan((scene.fov * Math.PI) / 360) * distance);
    /* The view is shifted, not tilted, so the characters stay upright. */
    const x = (free.left + free.right) / 2, y = (free.top + free.bottom) / 2;
    scene.camera.setViewOffset(w, h, w / 2 - x, h / 2 - y + (eye - size.middle) * unit, w, h);
    scene.resize();
    aim();
  };

  /* Things standing between the camera and the characters (a candle, a
     sword in the ground) are taken out of the picture. Some arrive late. */
  const clearFront = () => {
    for (const group of scene.scene.children) for (const o of group.children) {
      const { x, z } = o.position;
      if (z > 3.5 && Math.abs(x) < 4.5 && !o.isLight) o.visible = false;
    }
  };

  scene.everyFrame.push((dt) => {
    t += dt;
    if (t < 15 && t > cleared) { cleared = t + 0.4; clearFront(); }
    if (!still) {
      aim();
      next -= dt;
      if (next < 0 && cast.length) {
        next = 1.6 + Math.random() * 2.2;
        const c = cast[(Math.random() * cast.length) | 0];
        if (!glances || Math.random() < 0.35) c.hop = 0;
        else { const other = cast[(Math.random() * cast.length) | 0]; c.goal = Math.max(-0.75, Math.min(0.75, (other.x - c.x) * 0.55)); c.hold = 1.4 + Math.random(); }
      }
    }
    for (const c of cast) {
      if (c.hold > 0 && (c.hold -= dt) <= 0) c.goal = c.home;
      c.entry.holder.rotation.y += (c.goal - c.entry.holder.rotation.y) * (1 - Math.exp(-dt * 6));
      if (c.hop < 1) { c.hop = Math.min(1, c.hop + dt / 0.42); c.entry.group.position.y = Math.sin(c.hop * Math.PI) * 0.16; }
    }
  });

  artSettled(2000).then(() => {
    if (!live) return;
    scene.setPieces(lineUp.map(({ sq, type, white = true }) => ({ sq, type, white })));
    for (const { sq, x, z, turn } of lineUp) {
      const entry = scene.pieces.get(sq), home = turn ?? -x * 0.16;
      entry.group.position.set(x, 0, z);
      entry.holder.rotation.y = home;
      cast.push({ entry, x, home, goal: home, hold: 0, hop: 1 });
    }
    onCast?.(cast);
    /* The loading screen lifts at the first picture, with them in it. */
    scene.open({ quick: true });
  });

  return { scene, world, frame, dispose() { live = false; world.dispose?.(); scene.dispose(); } };
}
