/* The icy lake's boss: a polar bear with the lake's ice grown through his
   back. He is there from the lake's first floor, prowling on all fours far
   off across the ice; in the second half he comes closer; on the last floor
   he rears up over the back of the board's floe, and commands the enemy's
   pieces with one huge paw.

   Same controls as the pizza monster, so the run treats them alike:
     update(dt), setRise(0 far | 1 closer | 2 at the board), reach(point),
     carry(arm, point, ms), rest(), slam(point), roar(), melt() (beaten: the
     ice gives way under him and he goes into the water). */
import * as THREE from "three";
import { play as playSound } from "../sound.js";
import { wrapBoss, commandPath, COMMAND_HEIGHT } from "./bossFx.js";
import { bossRig, bossFace, Spring, Spring3 } from "./bossRig.js";

const ease = (t) => t * t * (3 - 2 * t);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/* Where he stands at each stage, and whether he is up on his hind legs. */
const SPOTS = [
  { pos: new THREE.Vector3(-9, -0.55, -34), scale: 1.6, rear: 0, turn: 0.5 },
  { pos: new THREE.Vector3(5, -0.55, -19), scale: 1.6, rear: 0, turn: -0.3 },
  /* Up out of the water at the back of our floe, leaning over the board. */
  { pos: new THREE.Vector3(0, -5.0, -9.4), scale: 1.28, rear: 1, turn: 0 },
];
const SIDES = [{ s: "L", x: 1 }, { s: "R", x: -1 }];
/* How far his body tips forward on all fours. */
const DOWN = 1.32;

/* A soft round puff, for his breath. */
let puffTex = null;
function puff() {
  if (puffTex) return puffTex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d"), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,0.9)"); grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  puffTex = new THREE.CanvasTexture(c);
  return puffTex;
}

export function buildPolarBear(ts) {
  const root = new THREE.Group();
  /* In a holder only the hit effects move (bossFx.js). */
  const fx = wrapBoss(ts, root);
  const rig = bossRig(ts, "bear", root, { rim: "#8fd0ff", rimStrength: 0.7, glow: 1.4, fill: 0.2 });
  const face = bossFace(rig, { jaw: 0.5, shut: -0.34 });
  ts.addSeeThrough?.(root);

  /* His breath, steaming in the cold. */
  const breathMat = new THREE.SpriteMaterial({ map: puff(), color: "#e8f0f6", transparent: true, depthWrite: false, opacity: 0 });
  const breaths = Array.from({ length: 6 }, () => { const sp = new THREE.Sprite(breathMat.clone()); sp.visible = false; ts.scene.add(sp); return { sp, life: 0, v: new THREE.Vector3() }; });

  const v = () => new THREE.Vector3();
  const arms = SIDES.map(({ s, x }) => ({ s, x, at: new Spring3(v(), 1.8, 0.66), goal: null, names: ["upper" + s, "fore" + s, "paw" + s] }));
  let t = 0, stage = 0, sinking = 0, gait = 0, stride = 0, placed = false;
  const rear = new Spring(0, 0.55, 0.8), lean = new Spring3(v(), 1.4, 0.6), lunge = new Spring3(v(), 1.8, 0.75), anger = new Spring(0.45, 0.8, 1), curl = new Spring(0, 3, 0.6);
  let nextBreath = 1, nextGrowl = 4;
  const at = SPOTS[0].pos.clone(), heading = v(), a1 = v(), a2 = v(), pole = v(), off = v(), mouth = v(), ahead = v();
  let walk = null;
  root.position.copy(at);
  root.rotation.y = SPOTS[0].turn;
  root.scale.setScalar(SPOTS[0].scale);

  /* A puff of breath from his nose; a big cloud when he roars. */
  const breathe = (big = false) => {
    const b = breaths.find((x) => x.life <= 0) ?? breaths[0];
    rig.point("head", a1.set(0, 6.05, 2.75), mouth);
    rig.point("head", a1.set(0, 5.6, 4.2), ahead);
    b.sp.position.copy(mouth);
    b.v.subVectors(ahead, mouth).multiplyScalar(big ? 1.2 : 0.45);
    b.life = 1;
    b.big = big;
    b.sp.visible = root.visible;
  };
  const place = () => {
    const spot = SPOTS[stage];
    walk = { pos: at.clone(), scale: root.scale.x, turn: root.rotation.y, k: 0, ms: stage === 2 ? 1500 : at.distanceTo(spot.pos) * 180 + 600 };
  };

  const pose = (dt) => {
    rig.begin();
    const up = rear.x, d = 1 - up, L = lean.x, breath = Math.sin(t * 1.4), sway = Math.sin(t * 0.75);
    /* On all fours his hips tip forward and his head comes back up. */
    rig.shift("hips", 0, d * 0.35 + Math.abs(Math.sin(gait)) * 0.14 * stride + breath * 0.03, -d * 1.2);
    rig.turn("hips", d * DOWN + up * (0.05 + L.z * 0.35), L.x * 0.2 + Math.sin(gait) * 0.05 * stride, -L.x * 0.15 + sway * 0.03 * up);
    rig.turn("spine", up * (0.10 + L.z * 0.4) - d * 0.06 + breath * 0.012, L.x * 0.3 - Math.sin(gait) * 0.06 * stride, -L.x * 0.12 - sway * 0.03 * up);
    rig.turn("chest", up * (0.12 + L.z * 0.35) + breath * 0.022 - face.open.x * 0.08 * up, L.x * 0.3 + Math.sin(t * 0.6) * 0.03, sway * 0.02);
    /* His head hangs low and swings when he is angry. */
    rig.turn("neck", -d * 0.62 + up * (0.05 - face.open.x * 0.12) + lean.v.z * -0.03, 0, 0);
    rig.look("head", face.look.x, 0.85, 0.95);
    rig.turn("head", -face.open.x * 0.16 + d * 0.1, 0, Math.sin(t * 0.63) * 0.05 + lean.v.x * 0.02);
    for (const { s, x } of SIDES) rig.turn("ear" + s, -anger.x * 0.45 + face.open.x * -0.2, 0, x * (-0.12 * anger.x + Math.max(0, Math.sin(t * 1.1 + x * 2) - 0.96) * 8 * 0.35));
    face.update(0, t);
    root.updateWorldMatrix(true, false);
    const size = root.scale.x;
    /* Legs: under him when standing; swinging in a walk when down. */
    for (const { s, x } of SIDES) {
      const ph = Math.sin(gait + (x > 0 ? 0 : Math.PI)) * stride;
      rig.turn("thigh" + s, -d * DOWN - ph * 0.45 * d - up * 0.05, 0, 0);
      rig.turn("shin" + s, Math.max(0, Math.cos(gait + (x > 0 ? 0 : Math.PI))) * 0.6 * stride * d, 0, 0);
    }
    for (const a of arms) {
      const g = a.at.goal;
      if (a.goal) g.copy(a.goal);
      else {
        /* Standing: paws up and ready, out in front. Down: on the ice. */
        a1.set(a.x * 2.55, 3.15 + Math.sin(t * 1.4 + a.x) * 0.10, 2.0 + Math.sin(t * 0.9 + a.x * 2) * 0.12);
        const ph = gait + (a.x > 0 ? Math.PI / 2 : -Math.PI / 2);
        a2.set(a.x * 1.35, 0.55 + Math.max(0, Math.cos(ph)) * 0.75 * stride, 2.55 + Math.sin(ph) * 0.95 * stride);
        root.localToWorld(g.copy(a2).lerp(a1, up));
      }
      if (!placed) { a.at.x.copy(g); a.at.v.set(0, 0, 0); }
      /* Walking, the paws keep to the ground rather than trailing after. */
      if (!a.goal && up < 0.4) { a.at.x.copy(g); a.at.v.set(0, 0, 0); } else a.at.step(dt);
      pole.set(a.x * (0.9 * up + 0.1), -0.55 * up, -0.35 - d).applyQuaternion(root.quaternion);
      rig.arm(a.names, a.at.x, pole, a.goal ? 2.6 : 1.1);
      const strike = a.goal ? curl.x : 0;
      rig.turn("paw" + a.s, up * (-0.25 + strike * 0.9) - a.at.v.y * 0.012 / size, 0, 0);
      rig.turn("claw" + a.s, up * (0.15 + strike * 0.35) + Math.sin(t * 1.7 + a.x) * 0.05, 0, 0);
    }
    placed = true;
  };

  return {
    update(dt) {
      t += dt;
      const spot = SPOTS[stage];
      let walking = false;
      if (walk) {
        walk.k = Math.min(1, walk.k + (dt * 1000) / walk.ms);
        const k = ease(walk.k);
        at.lerpVectors(walk.pos, spot.pos, k);
        root.scale.setScalar(walk.scale + (spot.scale - walk.scale) * k);
        heading.subVectors(spot.pos, walk.pos);
        /* He turns into his walk, and out of it at the end. */
        const way = Math.atan2(heading.x, heading.z), into = ease(Math.min(1, walk.k / 0.2)), outOf = ease(Math.max(0, (walk.k - 0.75) / 0.25));
        root.rotation.y = walk.turn + (way - walk.turn) * into + (spot.turn - way) * outOf;
        walking = walk.k < 0.95;
        if (walk.k >= 1) walk = null;
      }
      /* Far off he never quite stands still: he paces on the spot he holds. */
      const pace = !walking && stage < 2 ? Math.max(0, Math.sin(t * 0.4)) * 0.5 : 0;
      stride += ((walking ? 1 : pace) - stride) * Math.min(1, dt * 4);
      gait += dt * (walking ? 6.5 : 3.4) * (stride > 0.02 ? 1 : 0);
      rear.goal = spot.rear; rear.step(dt);
      anger.goal = Math.max(anger.goal - dt * 0.2, [0.45, 0.75, 1][stage]); anger.step(dt);
      curl.step(dt);
      const busy = arms.find((a) => a.goal);
      if (busy) { lean.goal.set(busy.x * 0.4, 0, 0.35); face.look.goal.copy(busy.goal); }
      else { lean.goal.set(Math.sin(t * 0.33) * 0.12, 0, 0); rig.viewer(face.look.goal, Math.sin(t * (0.35 + anger.x * 0.3)) * (stage === 2 ? 3 : 8), stage === 2 ? 0.6 : 0.2); }
      lean.step(dt); lunge.step(dt);
      face.look.step(dt); face.open.step(dt); face.wide.step(dt);
      root.position.copy(at).add(lunge.x);
      if (sinking) { root.position.y -= sinking * 7; root.rotation.z = Math.sin(sinking * 9) * 0.05; }
      if (rig.ready && root.visible) pose(dt);
      /* Breath in the cold, and a low growl. */
      nextBreath -= dt;
      if (nextBreath < 0 && root.visible) { breathe(); nextBreath = 1.6 - anger.x * 0.6; }
      for (const b of breaths) {
        if (b.life <= 0) { b.sp.visible = false; continue; }
        b.life -= dt / (b.big ? 1.6 : 1.1);
        b.sp.position.addScaledVector(b.v, dt);
        b.sp.position.y += dt * 0.25;
        const k = 1 - b.life, sc = root.scale.x * (b.big ? 0.8 + k * 3.2 : 0.35 + k * 1.3);
        b.sp.scale.set(sc, sc, 1);
        b.sp.material.opacity = Math.sin(Math.min(1, b.life) * Math.PI) * (b.big ? 0.5 : 0.3);
      }
      nextGrowl -= dt;
      if (nextGrowl < 0 && stage > 0 && root.visible && !sinking) { face.open.v += 2.5; playSound("rumble", { volume: 0.22 + anger.x * 0.1, rate: 0.55 }); nextGrowl = 6 + Math.random() * 5; }
      ts.wake?.();
    },
    setRise(level) {
      if (level === stage) return;
      stage = level;
      sinking = 0;
      root.rotation.z = 0;
      face.wide.goal = 0;
      root.visible = true;
      place();
      ts.wake?.();
    },
    get risen() { return stage === 2; },
    /** The paw comes over the board to a point just above it. */
    async reach(point, { small = false } = {}) {
      const a = arms.find((b) => (point.x < 0) === (b.x < 0));
      a.at.rate = 2.5; a.at.damp = 0.7;
      /* High over the piece, commanding it (he doesn't touch it). */
      const over = point.clone().setY(point.y + COMMAND_HEIGHT);
      a.goal = small ? over.lerp(root.getWorldPosition(v()).setY(over.y), 0.55) : over;
      lunge.goal.set(a.x * 0.2, 0, small ? 0.2 : 0.9);
      playSound("cloth2", { volume: 0.5, rate: 0.6 });
      await wait(360);
      return a;
    },
    carry(a, point, ms, opts = {}) {
      /* He never touches the pieces: the paw sweeps toward the square, with
         an angry shake, and the piece obeys; an attack ends in a jab. */
      const path = commandPath(a.goal?.clone() ?? a.at.x.clone(), point, root.getWorldPosition(v()), opts);
      a.at.rate = 4;
      curl.goal = opts.attack ? 0.8 : 0.3;
      playSound("swish", { volume: opts.small ? 0.35 : 0.55, rate: 0.8 });
      if (opts.attack) playSound("punch", { volume: 0.7, delay: (ms * 0.8) / 1000 });
      return new Promise((resolve) => ts.tween(ms, (k) => { a.goal = path(k).clone(); }, resolve));
    },
    /** A good move lands on him: he's knocked back (bossFx.js). */
    hurt(power = 1) {
      lean.v.z -= 7 * power; lean.v.x += (Math.random() - 0.5) * 6 * power;
      face.open.v += 9 * power; face.wide.v -= 12 * power; face.blink();
      for (const a of arms) a.at.v.add(off.set(a.x * 5, 5, -5).multiplyScalar(power));
      return fx.hurt(power);
    },
    /** The winning blow, before he falls. */
    defeat() { return fx.defeat(); },

    rest() { for (const a of arms) { a.goal = null; a.at.rate = 1.5; a.at.damp = 0.65; } curl.goal = 0; lunge.goal.set(0, 0, 0); lunge.rate = 1.3; },
    /** The paw comes down on the board at `point`. Resolves at the blow. */
    async slam(point) {
      const a = arms.find((b) => (point.x < 0) === (b.x < 0));
      /* Up and back first, claws open; then his whole weight behind it. */
      face.open.goal = 1; face.wide.goal = 0.5; curl.goal = -0.8;
      a.at.rate = 2.4; a.at.damp = 0.75;
      a.goal = root.localToWorld(new THREE.Vector3(a.x * 2.7, 7.6, 1.2));
      lean.v.z -= 5;
      breathe(true);
      playSound("ooh", { volume: 0.3 });
      await wait(450);
      a.at.rate = 9; a.at.damp = 0.85; curl.goal = 1; curl.rate = 6;
      a.goal = point.clone().setY(0.45);
      lunge.rate = 3.2; lunge.goal.set((point.x - at.x) * 0.3, -0.2, Math.max(1.2, Math.min(3.6, point.z + 5)));
      lean.v.z += 9;
      await wait(120);
      playSound("punchHeavy", { volume: 1 });
      playSound("crack", { volume: 0.9 });
      ts.shake = 0.22;
      ts.tween(520, (k) => { ts.shake = 0.22 * (1 - k); }, () => { ts.shake = 0; });
      await wait(260);
      face.open.goal = 0.15; face.wide.goal = 0; curl.rate = 3;
      this.rest();
    },
    /** A roar that carries across the whole lake. */
    async roar() {
      lean.v.z -= 3; face.open.goal = 0; face.wide.goal = -0.4;
      await wait(200);
      face.open.goal = 1.15; face.wide.goal = 0.8; anger.goal = 1.4;
      lean.v.z += 6;
      breathe(true);
      setTimeout(() => breathe(true), 350);
      playSound("rumble", { volume: 1 });
      playSound("whoom", { volume: 0.8 });
      ts.shake = 0.1;
      if (stage === 2) for (const a of arms) { a.at.rate = 1.8; a.at.damp = 0.5; a.goal = root.localToWorld(new THREE.Vector3(a.x * 3.6, 6.1, 1.6)); }
      curl.goal = -0.6;
      await wait(1100);
      ts.tween(400, (k) => { ts.shake = 0.1 * (1 - k); }, () => { ts.shake = 0; });
      face.open.goal = 0.15; face.wide.goal = 0;
      this.rest();
      await wait(300);
    },
    /** Beaten: the ice cracks under him and he drops into the lake. */
    async melt() {
      face.open.goal = 0.8; face.wide.goal = 1;
      playSound("crack", { volume: 1 });
      playSound("crunch", { volume: 0.8, delay: 0.3 });
      /* His arms fly up as the ice goes from under him. */
      for (const a of arms) { a.at.rate = 1.6; a.at.damp = 0.5; a.goal = root.localToWorld(new THREE.Vector3(a.x * 3.2, 8.4, 1.4)); }
      await new Promise((resolve) => ts.tween(1600, (k) => { sinking = ease(k); }, resolve));
      root.visible = false;
      this.rest();
      await wait(400);
    },
    dispose() { fx.dispose(); rig.dispose(); for (const b of breaths) ts.scene.remove(b.sp); ts.removeSeeThrough?.(root); },
  };
}
