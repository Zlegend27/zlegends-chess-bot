/* Zlegend2700, who watches over Puzzle Rush. Sculpted in Blender from his own
   drawings (scripts/tactica-bosses/zlegend.py). He floats past the far edge of
   the board on a tall screen and beside it on a wide one, his one ray gun drawn,
   the other fist on his hip, cape open, looking at whoever is playing.

   He never touches the pieces. He only reacts:
     react("solved")   he takes the hit: gun down, teeth gritted
     react("combo")    a harder one
     react("wrong")    he laughs, and his ray gun flashes
     react("beaten")   a new best: knocked back, and he stays sour
     react("won")      time's up without one: he laughs it off
     react("start")    back to normal */
import * as THREE from "three";
import { bossRig, bossFace, Spring, Spring3 } from "./bossRig.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/* Where he floats (his feet), how big, and how far he leans back to meet the
   camera, which looks down from high above. `reach` and `tip` move his gun
   hand and its aim, to keep the barrel clear of the rock beside him. */
const TALL = { pos: V(0, -5.4, -8.8), scale: 0.84, turn: 0, back: -0.5, reach: V(0, 0, 0), tip: V(0, 0, 0) };
const WIDE = { pos: V(-10.5, -8.7, -3.4), scale: 0.76, turn: 0.42, back: -0.66, reach: V(-0.7, 0.9, 0.8), tip: V(0, 0.05, 0.3) };
/* How the gun stood in the sculpt: its barrel, its side and its muzzle
   (build.py prints them: zlegend.py's mz, gx). */
const BARREL = V(0.614, 0.578, -0.538), SIDE = V(0.783, -0.532, 0.322), MUZZLE = V(4.815, 8.669, -0.49);
const SIDES = [["L", 1], ["R", -1]];
/* The gun hand (his left), where the barrel points, and the empty hand. */
const POSES = {
  up: { gun: V(2.75, 5.45, 1.5), aim: V(0.85, 0.12, 0.5), free: V(-1.12, 4.0, 0.6) },
  down: { gun: V(2.75, 4.5, 1.2), aim: V(0.6, -0.55, 0.55), free: V(-2.7, 4.3, 0.7) },
  laugh: { gun: V(2.85, 6.1, 1.3), aim: V(0.85, 0.3, 0.45), free: V(-1.12, 4.0, 0.6) },
};

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d"), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(0.3, "rgba(255,255,255,0.5)"); grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function buildZlegend(ts) {
  const root = new THREE.Group();
  ts.scene.add(root);
  const rig = bossRig(ts, "zlegend", root, { rim: "#ff8cf4", rimStrength: 0.5, glow: 1.3, fill: 0.14 });
  const face = bossFace(rig, { most: 0.5 });
  ts.addSeeThrough?.(root);

  const dot = glowTexture();
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: "#7cfff1", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  root.add(flash);

  const lean = new Spring(0, 1.5, 0.5), nod = new Spring(0, 2.2, 0.5), drop = new Spring(0, 1.6, 0.55), gust = new Spring(0, 1.1, 0.45), sway = new Spring3(V(0, 0, 0), 1.5, 0.35);
  const gun = new Spring3(POSES.up.gun, 2.1, 0.55), barrel = new Spring3(POSES.up.aim, 2.4, 0.5), free = new Spring3(POSES.up.free, 1.9, 0.6);
  let t = 0, mood = "up", until = 0, rest = "up", sour = false, fire = 0, shots = 0, placed = null;
  const v = V(0, 0, 0), pole = V(0, 0, 0), aim = V(0, 0, 0), side = V(0, 0, 0), eye = V(0, 0, 0);

  const go = (name, seconds) => { mood = name; until = t + seconds; };

  return {
    root,
    react(kind) {
      if (kind === "start") { rest = "up"; sour = false; go("up", 0); }
      if (kind === "solved") { go("down", 0.75); drop.v -= 1.6; lean.v -= 1.4; gust.v += 2; face.blink(); }
      if (kind === "combo") { go("down", 1.3); drop.v -= 3.2; lean.v -= 3; gust.v += 4.5; face.blink(); }
      if (kind === "wrong") { go("laugh", 1.5); lean.v -= 1; gust.v += 1.5; shots = 2; fire = 0.22; }
      if (kind === "beaten") { rest = "down"; sour = true; go("down", 1); drop.v -= 4; lean.v -= 4; gust.v += 6; }
      if (kind === "won") { rest = "up"; go("laugh", 2.4); gust.v += 2; shots = 2; fire = 0.3; }
      ts.wake?.();
    },
    update(dt) {
      t += dt;
      if (t > until) mood = rest;
      const at = (ts.camera.aspect ?? 0.5) > 1 ? WIDE : TALL;
      if (placed !== at) { placed = at; root.scale.setScalar(at.scale); root.rotation.set(at.back, at.turn, 0, "YXZ"); }
      const laughing = mood === "laugh", down = mood === "down";
      lean.goal = down ? 0.10 : laughing ? -0.16 : 0; nod.goal = down ? 0.16 : laughing ? -0.22 : 0; gust.goal = 0; drop.goal = down ? -0.25 : 0;
      for (const s of [lean, nod, drop, gust]) s.step(dt);
      face.wide.goal = laughing ? 0.8 : down ? -0.7 : 0;
      /* Hanging in the air: a slow rise and fall. */
      const bob = Math.sin(t * 0.9), slow = Math.sin(t * 0.43), ha = laughing ? Math.abs(Math.sin(t * 13)) : 0;
      root.position.copy(at.pos);
      root.position.y += (bob * 0.16 + drop.x) * 1.0;
      if (!rig.ready) return;

      rig.begin();
      rig.turn("hips", 0.02 + lean.x * 0.6, slow * 0.05, slow * 0.02);
      rig.turn("spine", lean.x * 0.7 + bob * 0.012, -slow * 0.03, -slow * 0.02);
      rig.turn("chest", lean.x * 0.7 - bob * 0.02 - ha * 0.05, slow * 0.04, 0);
      for (const [s, x] of SIDES) {
        /* Nothing under his feet: the legs trail, one a little after the other. */
        const k = Math.sin(t * 0.9 - 0.8 - (x > 0 ? 0 : 0.7));
        rig.turn("thigh" + s, 0.05 + k * 0.05 - lean.x * 0.5, 0, x * -0.03);
        rig.turn("shin" + s, 0.14 - k * 0.06, 0, 0);
        rig.turn("paul" + s, 0, 0, x * ((down ? -0.10 : 0.06) + ha * 0.10 + bob * 0.015));
      }
      rig.viewer(eye, slow * 1.2, 0.85);
      face.look.goal.copy(eye);
      rig.look("head", face.look.x, 0.7, 0.6);
      rig.turn("head", nod.x - ha * 0.07, 0, slow * 0.05 + (laughing ? 0.08 : 0));
      rig.size("head", 1.3);
      /* One mouth at a time, each put back on his face from where it was
         sculpted (zlegend.py: APART). */
      rig.shift("grin", -3, 0, -5);
      rig.shift("grit", 3, 0, -5);
      rig.size("grin", down || sour ? 0.001 : 1 + ha * 0.10);
      rig.size("grit", down || sour ? 1 : 0.001);
      face.update(dt, t);
      /* Hair and cape come after him. */
      sway.goal.set(-lean.v * 0.10 + bob * 0.03, 0, slow * 0.05);
      sway.step(dt);
      rig.turn("hair0", sway.x.x * 0.6, 0, sway.x.z * 0.6 + Math.sin(t * 1.7) * 0.02);
      rig.turn("hair1", sway.x.x + Math.sin(t * 1.9 - 0.8) * 0.05, 0, sway.x.z + Math.sin(t * 1.7 - 0.9) * 0.06);
      rig.turn("fringe", sway.x.x * 0.3 + Math.sin(t * 1.6 - 0.5) * 0.02, 0, 0);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
        const wave = Math.sin(t * 1.5 - j * 1.0 + i * 0.9) * (0.045 + j * 0.05);
        rig.turn(`cape${i}${j}`, wave + gust.x * (0.10 + j * 0.05) - 0.05, 0, (i - 2) * 0.025 * (1 + gust.x));
      }

      root.updateWorldMatrix(true, false);
      const pose = POSES[mood], q = root.quaternion;
      gun.goal.copy(pose.gun).add(at.reach); gun.goal.y += Math.sin(t * 0.9 - 0.5) * 0.10 + ha * 0.18 + lean.x;
      barrel.goal.copy(pose.aim).add(at.tip); barrel.goal.y += Math.sin(t * 0.8) * 0.05;
      free.goal.copy(pose.free);
      for (const s of [gun, barrel, free]) s.step(dt);
      pole.set(0.6, -1, -0.25).applyQuaternion(q);
      rig.arm(["upperL", "foreL", "handL"], root.localToWorld(v.copy(gun.x)), pole);
      /* Held upright, like a pistol: its side is square to the barrel and to up. */
      aim.copy(barrel.x).normalize();
      side.set(-aim.z, 0, aim.x).applyQuaternion(q);
      rig.lay("handL", BARREL, SIDE, aim.applyQuaternion(q), side);
      /* The empty hand, elbow out. */
      pole.set(-1, -0.1, -0.35).applyQuaternion(q);
      rig.arm(["upperR", "foreR", "handR"], root.localToWorld(v.copy(free.x)), pole);
      if (shots && (fire -= dt) < 0) {
        flash.material.opacity = 1;
        gun.v.z -= 5; barrel.v.y += 6;
        shots--; fire = 0.28;
      }
      /* The muzzle's flash. */
      flash.material.opacity = Math.max(0, flash.material.opacity - dt * 3.2);
      flash.visible = flash.material.opacity > 0.01;
      if (flash.visible) { rig.point("handL", MUZZLE, v); flash.position.copy(root.worldToLocal(v)); flash.scale.setScalar(1.2 + (1 - flash.material.opacity) * 2.6); }
    },
    dispose() { ts.removeSeeThrough?.(root); ts.scene.remove(root); },
  };
}
