/* The last boss: the demon. Red-skinned and armoured in black iron with
   embers in its cracks, a ram's horns, and four arms: a greatsword, a great
   axe, a spear, and an open hand that holds lightning. Far off at first,
   lit only when the lightning strikes; nearer in the realm's second half;
   on the last floor he stands over the board. His open hand moves the
   enemy's pieces; a wrong move brings one of his weapons down, with
   lightning. Beaten, he burns away from the edges in and blows off as ash.

   Same controls as the other bosses: update(dt), setRise(0|1|2), reach,
   carry, rest, slam, roar, melt, finish(points). `zap(from, to)` comes from
   the realm, so his lightning and the sky's share one look. */
import * as THREE from "three";
import { play as playSound } from "../sound.js";
import { wrapBoss, commandPath, COMMAND_HEIGHT } from "./bossFx.js";
import { bossRig, bossFace, Spring, Spring3 } from "./bossRig.js";

const ease = (t) => t * t * (3 - 2 * t);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SPOTS = [
  { pos: new THREE.Vector3(-12, -11, -58), scale: 2.6 },
  { pos: new THREE.Vector3(7, -6, -30), scale: 2.0 },
  { pos: new THREE.Vector3(0, -3.6, -10.2), scale: 1.2 },
];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
/* His arms: the bones, the shoulder's side, where the hand idles (his own
   space), which way its weapon stood in the sculpt (build: demon.py AX), how
   it stands at rest, and how far the weapon's edge is from the hand. */
const ARMS = [
  { name: "sword", bones: ["upperR", "foreR", "handR"], x: -1, home: V(-3.0, 3.5, 1.7), axis0: V(0.10, 0.72, 0.70), axis: V(-0.28, 1, 0.30), face0: V(1, 0, -0.25), len: 3.3, sound: "slice" },
  { name: "axe", bones: ["upperL", "foreL", "handL"], x: 1, home: V(3.0, 3.7, 1.6), axis0: V(-0.05, 0.72, 0.70), axis: V(0.26, 1, 0.22), face0: V(1, 0, 0.2), len: 2.7, sound: "chop" },
  { name: "spear", bones: ["lupperR", "lforeR", "lhandR"], x: -1, home: V(-2.1, 2.5, 1.9), axis0: V(0.05, 0.86, 0.50), axis: V(-0.10, 1, 0.12), face0: V(1, 0, 0), len: 4.2, sound: "metal" },
  { name: "hand", bones: ["lupperL", "lforeL", "lhandL"], x: 1, home: V(2.0, 2.75, 2.1), len: 0 },
];

/* A soft round glow. */
function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d"), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(0.35, "rgba(255,255,255,0.45)"); grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function buildDemon(ts, zap) {
  const root = new THREE.Group();
  root.position.copy(SPOTS[0].pos);
  root.scale.setScalar(SPOTS[0].scale);
  /* In a holder only the hit effects move (bossFx.js). */
  const fx = wrapBoss(ts, root);
  const rig = bossRig(ts, "demon", root, { rim: "#c79bff", rimStrength: 0.9, glow: 2.2, fill: 0.2 });
  const face = bossFace(rig, { jaw: 0.6, shut: -0.05 });
  ts.addSeeThrough?.(root);

  /* The storm in his open hand. */
  const dot = glowTexture();
  const glow = (color, size, opacity) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.setScalar(size); return s; };
  const orb = new THREE.Group(), halo = glow("#58b8ff", 1.5, 0.75), core = glow("#e8f8ff", 0.62, 1);
  orb.add(halo, core);
  const forks = Array.from({ length: 3 }, () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6 * 3), 3));
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: "#bfe8ff", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    l.frustumCulled = false;
    orb.add(l);
    return l;
  });
  root.add(orb);
  let forkIn = 0;
  const fork = () => {
    for (const l of forks) {
      const p = l.geometry.attributes.position, d = V(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(0.5 + Math.random() * 0.35);
      for (let i = 0; i < 6; i++) { const k = i / 5, j = i && i < 5 ? 0.16 : 0; p.setXYZ(i, d.x * k + (Math.random() - 0.5) * j, d.y * k + (Math.random() - 0.5) * j, d.z * k + (Math.random() - 0.5) * j); }
      p.needsUpdate = true;
    }
  };
  /* Ash, for his end. */
  const ASH = 90, ashPos = new Float32Array(ASH * 3).fill(-999), ashV = Array.from({ length: ASH }, () => V(0, 0, 0));
  const ashGeo = new THREE.BufferGeometry();
  ashGeo.setAttribute("position", new THREE.BufferAttribute(ashPos, 3));
  const ash = new THREE.Points(ashGeo, new THREE.PointsMaterial({ map: dot, size: 0.42, color: "#ff7a30", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  ash.frustumCulled = false;
  ash.visible = false;
  ts.scene.add(ash);

  const arms = ARMS.map((a) => ({ ...a, at: new Spring3(V(0, 0, 0), 1.7, 0.68), goal: null, aim: new Spring3(a.axis?.clone().normalize() ?? V(0, 1, 0), 2.2, 0.6), aimGoal: null }));
  const armBy = (name) => arms.find((a) => a.name === name);
  let t = 0, stage = 0, move = null, placed = false, burning = 0;
  const rage = new Spring(0, 1.6, 0.7), lean = new Spring3(V(0, 0, 0), 1.2, 0.6), lunge = new Spring3(V(0, 0, 0), 1.5, 0.75), storm = new Spring(1, 3, 0.4), sway = new Spring3(V(0, 0, 0), 1.6, 0.45);
  const at = root.position.clone(), a1 = V(0, 0, 0), pole = V(0, 0, 0), aim = V(0, 0, 0), side = V(0, 0, 0), palm = V(0, 0, 0), up = V(0, 1, 0);
  /* The far end of a weapon, in the world. */
  const tip = (a) => a.at.x.clone().addScaledVector(a.axis0 ? a.aim.x.clone().applyQuaternion(root.quaternion).normalize() : up, a.len * root.scale.x);

  const pose = (dt) => {
    rig.begin();
    const breath = Math.sin(t * 1.1), slow = Math.sin(t * 0.47), L = lean.x, R = rage.x;
    /* Weight shifting from foot to foot, the chest filling, the shoulders after it. */
    rig.shift("hips", slow * 0.07, breath * 0.03 - R * 0.05, 0);
    rig.turn("hips", 0.03 + L.z * 0.25, L.x * 0.2 + slow * 0.03, -slow * 0.025);
    rig.turn("spine", 0.05 + L.z * 0.4 + breath * 0.012 - R * 0.05, L.x * 0.4 - slow * 0.03, slow * 0.03 - L.x * 0.08);
    rig.turn("chest", 0.05 + L.z * 0.35 - breath * 0.025 - face.open.x * 0.10, L.x * 0.5 - slow * 0.03, slow * 0.015);
    for (const [s, x] of [["L", 1], ["R", -1]]) { rig.turn("thigh" + s, -L.z * 0.25, 0, x * 0.10 + slow * 0.02); rig.turn("shin" + s, L.z * 0.1, 0, -x * 0.04); }
    rig.turn("neck", -0.05 + lean.v.z * -0.02, 0, 0);
    rig.look("head", face.look.x, 0.8, 0.8);
    rig.turn("head", 0.10 * R - face.open.x * 0.2, 0, slow * 0.05 + lean.v.x * 0.02);
    rig.size("head", 1.24);
    /* The war-cloth swings behind his hips. */
    sway.goal.set(-lean.v.x * 0.10 + slow * 0.05, 0, -lunge.v.z * 0.12 + Math.sin(t * 1.3) * 0.05);
    sway.step(dt);
    rig.turn("tab0", sway.x.z, 0, sway.x.x); rig.turn("tab1", sway.x.z * 1.4 + Math.sin(t * 1.3 - 0.9) * 0.06, 0, sway.x.x * 1.3);
    face.update(0, t);
    root.updateWorldMatrix(true, false);
    for (const [i, a] of arms.entries()) {
      if (a.goal) a.at.goal.copy(a.goal);
      else root.localToWorld(a.at.goal.copy(a.home).add(a1.set(Math.sin(t * 0.8 + i * 1.9) * 0.10, Math.sin(t * 1.1 + i * 1.3) * 0.13 + R * 0.2, Math.sin(t * 0.6 + i) * 0.08 + L.z * 0.6)));
      if (!placed) { a.at.x.copy(a.at.goal); a.at.v.set(0, 0, 0); }
      a.at.step(dt);
      pole.set(a.x * 1.0, -0.45, -0.55).applyQuaternion(root.quaternion);
      rig.arm(a.bones, a.at.x, pole, a.goal ? 2.0 : 1.08);
      if (a.axis0) {
        /* The weapon swings about the hand on its own spring, so it lags the
           arm on the way up and whips through on the way down. */
        a.aim.goal.copy(a.aimGoal ?? aim.copy(a.axis).add(a1.set(Math.sin(t * 0.9 + i) * 0.05, 0, Math.sin(t * 0.7 + i * 2) * 0.06))).normalize();
        a.aim.step(dt);
        aim.copy(a.aim.x).applyQuaternion(root.quaternion);
        side.copy(a.face0).applyQuaternion(root.quaternion);
        rig.lay(a.bones[2], a.axis0, a.face0, aim, side);
      } else {
        /* Palm up under the storm; turned over the board when it commands. */
        const over = a.goal ? 1 : 0;
        aim.set(0.1, 0.1 - over * 0.25, 1).applyQuaternion(root.quaternion);
        side.set(0, 1, 0).applyQuaternion(root.quaternion);
        rig.lay("lhandL", V(0.45, -0.85, 0.75), V(0, 0.7, 0.7), aim, side, 0.75);
      }
    }
    rig.point("lhandL", palm.set(2.42, 2.38, 1.95), a1);
    orb.position.copy(root.worldToLocal(a1.addScaledVector(up, 0.42 * root.scale.x)));
    placed = true;
  };

  return {
    update(dt) {
      t += dt;
      if (move) {
        move.k = Math.min(1, move.k + (dt * 1000) / move.ms);
        const k = ease(move.k);
        at.lerpVectors(move.from, move.to.pos, k);
        root.scale.setScalar(move.fromScale + (move.to.scale - move.fromScale) * k);
        placed = false;
        if (move.k >= 1) move = null;
      }
      for (const s of [rage, lean, lunge, storm, face.open, face.wide, face.look]) s.step(dt);
      root.position.copy(at).add(lunge.x);
      root.position.y -= burning * 0.8;
      const busy = arms.find((a) => a.goal);
      if (busy) { lean.goal.set(busy.x * 0.35, 0, 0.22); face.look.goal.copy(busy.goal); }
      else { lean.goal.set(Math.sin(t * 0.31) * 0.12, 0, 0); rig.viewer(face.look.goal, Math.sin(t * 0.4) * 4); }
      if (rig.ready && root.visible) pose(dt);
      rig.setGlow((0.85 + 0.25 * Math.sin(t * 2.6) + 0.12 * Math.sin(t * 7.1)) * (1 + Math.max(0, rage.x) * 0.7));
      forkIn -= dt;
      if (forkIn < 0) { fork(); forkIn = 0.045 + Math.random() * 0.05; }
      const s = Math.max(0, storm.x) * (1 - burning);
      halo.scale.setScalar(s * (1.5 + 0.35 * Math.sin(t * 23) * Math.sin(t * 9)));
      core.scale.setScalar(s * 0.62);
      for (const l of forks) l.scale.setScalar(s);
      if (burning) {
        for (let i = 0; i < ASH; i++) { ashV[i].y += dt * 0.6; ashPos[i * 3] += ashV[i].x * dt; ashPos[i * 3 + 1] += ashV[i].y * dt; ashPos[i * 3 + 2] += ashV[i].z * dt; }
        ashGeo.attributes.position.needsUpdate = true;
        ash.material.opacity = Math.min(1, burning * 5) * (1 - Math.max(0, (burning - 0.6) / 0.4));
      }
      ts.wake?.();
    },
    setRise(level) {
      if (level === stage && !move) return;
      stage = level;
      root.visible = true;
      burning = 0;
      rig.setBurn(0);
      move = { from: at.clone(), fromScale: root.scale.x, to: SPOTS[level], k: 0, ms: level === 2 ? 1500 : 1600 + at.distanceTo(SPOTS[level].pos) * 50 };
      ts.wake?.();
    },
    get risen() { return stage === 2; },
    /** Gone from the scene (the ending film, after he is beaten). */
    hide() { root.visible = false; },
    /** His open hand reaches over the board. */
    async reach(point, { small = false } = {}) {
      const a = armBy("hand");
      a.at.rate = 2.3; a.at.damp = 0.7;
      /* High over the piece, commanding it (he doesn't touch it). */
      const over = point.clone().setY(point.y + COMMAND_HEIGHT);
      a.goal = small ? over.lerp(root.getWorldPosition(V(0, 0, 0)).setY(over.y), 0.55) : over;
      lunge.goal.set(0, 0, small ? 0.2 : 1.0);
      storm.goal = 1.5;
      await wait(380);
      return a;
    },
    carry(a, point, ms, opts = {}) {
      /* He never touches the pieces: the hand sweeps toward the square, with
         an angry shake, and the piece obeys; an attack ends in a jab. */
      const path = commandPath(a.goal?.clone() ?? a.at.x.clone(), point, root.getWorldPosition(V(0, 0, 0)), opts);
      a.at.rate = 4;
      playSound("swish", { volume: opts.small ? 0.35 : 0.55, rate: 0.8 });
      if (opts.attack) { playSound("punch", { volume: 0.7, delay: (ms * 0.8) / 1000 }); storm.v += 8; }
      return new Promise((resolve) => ts.tween(ms, (k) => { a.goal = path(k).clone(); }, resolve));
    },
    /** A good move lands on him: he's knocked back (bossFx.js). */
    hurt(power = 1) {
      lean.v.z -= 5 * power; lean.v.x += (Math.random() - 0.5) * 6 * power;
      face.open.v += 9 * power; face.wide.v -= 12 * power; face.blink();
      for (const a of arms) { a.at.v.add(a1.set(a.x * 5, 4, -4).multiplyScalar(power)); a.aim.v.add(a1.set(a.x * 4 * power, 0, -3 * power)); }
      return fx.hurt(power);
    },
    /** The winning blow, before he falls. */
    defeat() { return fx.defeat(); },

    rest() { for (const a of arms) { a.goal = a.aimGoal = null; a.at.rate = 1.4; a.at.damp = 0.66; a.aim.rate = 1.8; } lunge.goal.set(0, 0, 0); lunge.rate = 1.3; storm.goal = 1; },
    /** One of his weapons comes down on `point`, with lightning. */
    async slam(point) {
      const a = arms[Math.floor(Math.random() * 3)], reach = a.len * root.scale.x;
      rage.goal = 1; face.open.goal = 0.9; face.wide.goal = 0.5;
      /* Wound up over his shoulder, the blade behind him. */
      a.at.rate = 2.3; a.at.damp = 0.75; a.aim.rate = 2.2;
      a.goal = root.localToWorld(V(a.x * 2.3, 6.9, 0.9));
      a.aimGoal = a.name === "spear" ? V(-a.x * 0.15, -0.35, 1) : V(a.x * 0.35, 0.75, -0.8);
      lean.v.x += a.x * 3; lean.v.z -= 3;
      playSound("draw", { volume: 0.8 });
      await wait(420);
      /* Then over and down, the whole of him behind it. */
      const from = V(at.x + a.x * 1.4, 5.2, at.z + 2.6), dir = point.clone().sub(from).normalize();
      a.at.rate = 8; a.at.damp = 0.85; a.aim.rate = 7;
      a.goal = point.clone().addScaledVector(dir, -reach);
      a.aimGoal = dir;
      lunge.rate = 3; lunge.goal.set((point.x - at.x) * 0.25, 0, Math.max(0.8, Math.min(3.2, point.z + 4.5)));
      lean.v.z += 7;
      await wait(120);
      playSound(a.sound, { volume: 1 });
      playSound("punchHeavy", { volume: 0.9 });
      /* The storm answers the blow. */
      zap(point.clone().add(V((Math.random() - 0.5) * 3, 26, -4)), point.clone());
      ts.shake = 0.24;
      ts.tween(520, (k) => { ts.shake = 0.24 * (1 - k); }, () => { ts.shake = 0; });
      await wait(300);
      rage.goal = 0; face.open.goal = 0.15; face.wide.goal = 0;
      this.rest();
    },
    /** He raises all four arms and the lightning answers. */
    async roar() {
      lean.v.z += 3; rage.goal = 1;
      await wait(160);
      playSound("rumble", { volume: 1 });
      playSound("whoom", { volume: 0.9 });
      face.open.goal = 1.15; face.wide.goal = 0.8; lean.v.z -= 6; storm.goal = 1.8;
      for (const a of arms) {
        a.at.rate = 1.7; a.at.damp = 0.52;
        a.goal = root.localToWorld(V(a.x * (a.name === "hand" || a.name === "spear" ? 2.9 : 2.7), a.name === "hand" || a.name === "spear" ? 4.7 : 6.9, 1.3));
        if (a.axis0) a.aimGoal = V(a.x * 0.45, 1, 0.1);
      }
      await wait(480);
      for (let i = 0; i < 3; i++) {
        const from = tip(arms[[0, 1, 3][i]]);
        zap(from.clone().add(V(0, 30, 0)), from);
        await wait(240);
      }
      ts.shake = 0.14;
      ts.tween(500, (k) => { ts.shake = 0.14 * (1 - k); }, () => { ts.shake = 0; });
      await wait(440);
      rage.goal = 0; face.open.goal = 0.15; face.wide.goal = 0;
      this.rest();
      await wait(300);
    },
    /** Beaten: embers eat him from the edges in, and he blows away as ash. */
    async melt() {
      playSound("crack", { volume: 1 });
      playSound("shimmer", { volume: 0.9, delay: 0.4 });
      face.open.goal = 1; face.wide.goal = 0.8; rage.goal = 1.5;
      for (const a of arms) { a.at.rate = 0.9; a.goal = root.localToWorld(a.home.clone().add(V(a.x * 0.6, -1.2, 0.3))); if (a.axis0) a.aimGoal = V(a.x * 0.8, 0.1, 0.8); }
      for (let i = 0; i < ASH; i++) {
        const p = root.localToWorld(V((Math.random() - 0.5) * 5, 2 + Math.random() * 5.5, (Math.random() - 0.5) * 2));
        ashPos.set([p.x, p.y, p.z], i * 3);
        ashV[i].set((Math.random() - 0.3) * 3, 0.6 + Math.random() * 2.4, (Math.random() - 0.5) * 2);
      }
      ash.visible = true;
      await new Promise((resolve) => ts.tween(2200, (k) => { burning = k; rig.setBurn(k); }, resolve));
      root.visible = false;
      ash.visible = false;
      burning = 0;
      rig.setBurn(0);
      rage.goal = 0;
      this.rest();
      await wait(300);
    },
    /** You lost: his weapons come down on your pieces, lightning with each. */
    async finish(points) {
      for (const p of points.slice(0, 5)) await this.slam(p);
      await this.roar();
    },
    dispose() { fx.dispose(); rig.dispose(); ts.scene.remove(ash); ts.removeSeeThrough?.(root); },
  };
}
