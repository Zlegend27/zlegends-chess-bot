/* Zlegend2700, who watches over Puzzle Rush. Sculpted in Blender from his own
   drawings (scripts/tactica-bosses/zlegend.py). He floats past the far edge of
   the board on a tall screen and beside it on a wide one, ray guns up, cape
   open, looking at whoever is playing.

   He never touches the pieces. He only reacts:
     react("solved")   he takes the hit: guns down, teeth gritted
     react("combo")    a harder one
     react("wrong")    he laughs, and both ray guns flash
     react("beaten")   a new best: knocked back, and he stays sour
     react("won")      time's up without one: he laughs it off
     react("start")    back to normal */
import * as THREE from "three";
import { bossRig, bossFace, Spring, Spring3 } from "./bossRig.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/* Where he floats (his feet), how big, and how far he leans back to meet the
   camera, which looks down from high above. */
const TALL = { pos: V(0, -5.4, -8.8), scale: 0.84, turn: 0, back: -0.5 };
const WIDE = { pos: V(-10.5, -8.7, -3.4), scale: 0.76, turn: 0.42, back: -0.66 };
/* How his guns and hands stood in the sculpt (zlegend.py: mz, gx, W). */
const GUN = V(0.015, 0.866, -0.5), LENS = V(0.62, 0.38, 0.69);
const ARMS = [["L", 1], ["R", -1]];
/* Hands and gun barrels, on his left; the other side mirrors. */
const POSES = {
  up: { hand: V(3.0, 6.75, 0.55), aim: V(0.12, 1, 0.12) },
  down: { hand: V(3.15, 4.35, 0.95), aim: V(0.55, -0.75, 0.45) },
  laugh: { hand: V(2.75, 7.5, 0.35), aim: V(0.42, 1, 0) },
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
  const flashes = ARMS.map(() => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: "#7cfff1", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    root.add(s);
    return s;
  });

  const lean = new Spring(0, 1.5, 0.5), nod = new Spring(0, 2.2, 0.5), drop = new Spring(0, 1.6, 0.55), gust = new Spring(0, 1.1, 0.45), sway = new Spring3(V(0, 0, 0), 1.5, 0.35);
  const arms = ARMS.map(([side, x]) => ({ side, x, at: new Spring3(POSES.up.hand.clone().setX(POSES.up.hand.x * x), 2.1, 0.55), aim: new Spring3(POSES.up.aim.clone().setX(POSES.up.aim.x * x), 2.4, 0.5) }));
  let t = 0, mood = "up", until = 0, rest = "up", sour = false, fire = 0, shots = 0, placed = null;
  const v = V(0, 0, 0), w = V(0, 0, 0), pole = V(0, 0, 0), aim = V(0, 0, 0), lens = V(0, 0, 0), gun0 = V(0, 0, 0), lens0 = V(0, 0, 0), eye = V(0, 0, 0);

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
      for (const [s, x] of ARMS) {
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
      for (const [i, a] of arms.entries()) {
        a.at.goal.copy(pose.hand); a.at.goal.x *= a.x;
        a.at.goal.y += Math.sin(t * 0.9 - 0.5 - i * 0.6) * 0.12 + ha * 0.18 + lean.x;
        a.aim.goal.copy(pose.aim); a.aim.goal.x = (a.aim.goal.x + Math.sin(t * 0.8 + i * 2) * 0.05) * a.x;
        a.at.step(dt); a.aim.step(dt);
        pole.set(a.x * 0.55, -1, -0.25).applyQuaternion(q);
        rig.arm(["upper" + a.side, "fore" + a.side, "hand" + a.side], root.localToWorld(v.copy(a.at.x)), pole);
        aim.copy(a.aim.x).normalize().applyQuaternion(q);
        lens.set(a.x * 0.7, 0.1, 0.9).applyQuaternion(q);
        rig.lay("hand" + a.side, gun0.copy(GUN).setX(GUN.x * a.x), lens0.copy(LENS).setX(LENS.x * a.x), aim, lens);
        /* The muzzle's flash. */
        const f = flashes[i];
        f.material.opacity = Math.max(0, f.material.opacity - dt * 3.2);
        f.visible = f.material.opacity > 0.01;
        if (f.visible) { rig.point("hand" + a.side, w.set(a.x * 3.25, 9.0, -0.55), v); f.position.copy(root.worldToLocal(v)); f.scale.setScalar(1.2 + (1 - f.material.opacity) * 2.6); }
      }
      if (shots && (fire -= dt) < 0) {
        const f = flashes[shots % 2], a = arms[shots % 2];
        f.material.opacity = 1; f.visible = true;
        a.at.v.y -= 7; a.aim.v.z -= 5;
        shots--; fire = 0.2;
      }
    },
    dispose() { ts.removeSeeThrough?.(root); ts.scene.remove(root); },
  };
}
