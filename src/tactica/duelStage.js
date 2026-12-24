/* The 1v1 lobby's picture: your king and a rival's, face to face on the
   board in the bin. Until there is a rival his place holds a dark shape with
   only the eyes showing; while you look for one, the shape keeps changing;
   when one is found the real king drops in. */
import * as THREE from "three";
import { menuStage } from "./menuStage";
import { dressTrashBin } from "./sets/trashBin";
import { play as playSound } from "./sound";

const APART = 0.66, TURN = 0.72;
const SHAPES = [6, 5, 4, 2, 3, 1];
const CAST = [
  { sq: 27, type: 6, x: -APART, z: 0.2, turn: TURN },
  ...SHAPES.map((type, i) => ({ sq: 28 + i, type, white: false, x: APART, z: 0.2, turn: -TURN })),
];
const SHAPE_MS = 620, DROP_MS = 380, DROP_FROM = 3.2;
/* One for every shape, kept (never disposed: see scene.setMarks). */
const shade = new THREE.MeshStandardMaterial({ color: "#120a08", roughness: 0.55, metalness: 0.1 });

export function duelStage(canvas, { sweetheart, onLost }) {
  let rivals = [], state = "empty", at = 0, timer = null;
  const still = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const darken = (entry, on) => entry.model.traverse((o) => {
    if (!o.isMesh || o.userData.eyeball) return;
    o.userData.lit ??= o.material;
    o.material = on ? shade : o.userData.lit;
  });
  const show = (i) => { at = i; rivals.forEach((c, k) => { c.entry.group.visible = k === i; }); };
  const apply = () => {
    clearInterval(timer);
    if (!rivals.length) return;
    rivals.forEach((c) => darken(c.entry, state !== "found"));
    show(0);
    if (state === "searching" && !still) {
      timer = setInterval(() => { show((at + 1) % rivals.length); rivals[at].hop = 0; }, SHAPE_MS);
    }
    if (state === "found" && !still) {
      const { group } = rivals[0].entry, spot = group.position.clone();
      stage.scene.tween(DROP_MS, (t) => { group.position.y = DROP_FROM * (1 - t * t); }, () => {
        group.position.copy(spot).setY(0);
        playSound("landHeavy", { volume: 0.9 });
        stage.scene.sparks(spot, "#ff7a5c");
        stage.scene.kick = 0.12;
      });
    }
  };
  const stage = menuStage(canvas, dressTrashBin, {
    sweetheart, onLost, lineUp: CAST, size: { width: 2.45, height: 1.95, middle: 0.76 }, glances: false,
    onCast: (cast) => { rivals = cast.slice(1); apply(); },
  });
  return {
    ...stage,
    /** "empty", "searching" or "found". */
    setRival(next) { if (next === state) return; state = next; apply(); },
    dispose() { clearInterval(timer); stage.dispose(); },
  };
}
