/* The bin's boss: the pizza monster. A slice the size of the bin's back
   wall, crust up, rising out of the rubbish behind the board, his point
   hanging as a jaw strung with cheese, with two arms of melted cheese that
   stretch as far as he needs. On his floor he commands the enemy's pieces
   with his own hands.

   buildPizzaMonster(tacticaScene) returns:
     update(dt)            call every frame
     setRise(level)        0 hidden, 1 peeking over the board (eyes only), 2 risen
     reach(point)          a hand stretches to a point on the board (Promise)
     carry(point, ms)      that hand moves there over `ms` (with the piece it holds)
     rest()                both hands go back to his sides
     slam(point)           a fist comes down on the board there (Promise at the blow)
     roar()                mouth wide, the bin shakes (Promise)
     melt()                beaten: he sags and sinks (Promise) */
import * as THREE from "three";
import { play as playSound } from "../sound.js";
import { wrapBoss, commandPath, COMMAND_HEIGHT } from "./bossFx.js";
import { bossRig, bossFace, Spring, Spring3, Y } from "./bossRig.js";

const HOME = new THREE.Vector3(0, 0, -7.4);
const RISE_Y = [-9, -2.15, 0.1];
const SIZE = 1.02;
const SIDES = [{ s: "L", x: 1 }, { s: "R", x: -1 }];
const ease = (t) => t * t * (3 - 2 * t);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function buildPizzaMonster(ts) {
  const group = new THREE.Group();
  group.position.copy(HOME).setY(RISE_Y[0]);
  group.scale.setScalar(SIZE);
  group.visible = false;
  /* In a holder only the hit effects move (bossFx.js). */
  const fx = wrapBoss(ts, group);
  const rig = bossRig(ts, "pizza", group, { rim: "#ffb060", rimStrength: 0.45, glow: 1.6, fill: 0.42 });
  const face = bossFace(rig, { jaw: 0.42, shut: -0.12, most: 0.5 });
  ts.addSeeThrough?.(group);

  /* Each hand: where it hangs at rest (his own space), and the spring that
     carries it (in the world). */
  const arms = SIDES.map(({ s, x }) => ({
    s, x, shoulder: new THREE.Vector3(x * 2.45, 3.0, 0.15), home: new THREE.Vector3(x * 3.9, 1.0, 2.0),
    at: new Spring3(new THREE.Vector3(x * 4, -6, -5), 1.6, 0.62), goal: null, curl: new Spring(0.5, 3, 0.6),
  }));
  const names = arms.map((a) => Array.from({ length: 7 }, (_, i) => `arm${i}${a.s}`));

  let t = 0, rise = 0, sag = 0, melted = false;
  const riseY = new Spring(RISE_Y[0], 0.55, 0.62), lean = new Spring3(new THREE.Vector3(), 1.3, 0.6), squash = new Spring(0, 2.6, 0.35), rage = new Spring(0, 2, 0.8);
  const v = () => new THREE.Vector3(), from = v(), mid = v(), hand = v(), out = v(), dir = v(), home = v(), tip = v();
  const nearest = (point) => arms.find((a) => (point.x < 0) === (a.x < 0));

  const pose = () => {
    rig.begin();
    /* He sways like something soft: the bottom leads, the crust trails. */
    const sway = Math.sin(t * 0.9), late = Math.sin(t * 0.9 - 0.7), later = Math.sin(t * 0.9 - 1.4), L = lean.x;
    rig.turn("low", 0.02 + L.z * 0.5, L.x * 0.35 + sway * 0.03, -L.x * 0.25 + sway * 0.03);
    rig.turn("mid", L.z * 0.6 + Math.sin(t * 1.3) * 0.015 - face.open.x * 0.05, L.x * 0.3 + late * 0.03, -L.x * 0.2 + late * 0.035);
    rig.turn("top", L.z * 0.5 + sag * 0.5 - squash.x * 0.4 - lean.v.z * 0.05, later * 0.03, later * 0.045 - lean.v.x * 0.04);
    for (const { s, x } of SIDES) {
      const angry = rage.x * 0.16 + 0.03 * Math.sin(t * 1.7 + x);
      rig.turn("brow" + s, 0, 0, x * (angry - face.wide.x * 0.22));
      rig.shift("brow" + s, 0, face.wide.x * 0.22 - rage.x * 0.10, 0);
    }
    rig.turn("tongue", Math.sin(t * 3.1) * 0.08 - face.open.v * 0.03, Math.sin(t * 1.9) * 0.16, 0);
    face.update(0, t);
    /* His arms: cheese along a curve, sagging when slack, taut when stretched. */
    arms.forEach((a, i) => {
      rig.point("mid", a.shoulder, from);
      hand.copy(a.at.x);
      const far = from.distanceTo(hand), slack = Math.max(0, 1 - far / 9);
      mid.copy(from).lerp(hand, 0.45);
      mid.x += a.x * (0.9 + slack * 1.0);
      mid.y += 0.7 - slack * 1.6 + Math.sin(t * 1.3 + i * 2) * 0.12;
      mid.z += 0.35;
      mid.addScaledVector(a.at.v, -0.03);
      const curve = (u, o) => o.set(0, 0, 0).addScaledVector(from, (1 - u) * (1 - u)).addScaledVector(mid, 2 * (1 - u) * u).addScaledVector(hand, u * u);
      const along = dir.set(a.x, 0, 0).clone(), stretch = Math.max(1, far / (3.9 * SIZE));
      rig.rope(names[i], curve, along, SIZE, Math.max(0.62, 1 / Math.sqrt(Math.sqrt(stretch))) * (1 + sag * 0.3));
      curve(0.93, tip);
      dir.subVectors(hand, tip).normalize();
      dir.y -= a.goal ? 0.55 : 0.75; dir.z += a.goal ? 0.3 : 0.55;
      rig.place("hand" + a.s, hand, along, Y, dir, Y, SIZE * 1.18);
      const c = a.curl.x;
      rig.turn("fing" + a.s, 0, 0, -a.x * c * 0.9);
      rig.turn("tips" + a.s, 0, 0, -a.x * c * 1.1);
      rig.turn("thumb" + a.s, 0, a.x * c * 0.7, -a.x * c * 0.3);
    });
  };

  return {
    group,
    update(dt) {
      t += dt;
      riseY.goal = RISE_Y[rise] - sag * 5;
      riseY.step(dt);
      group.visible = riseY.x > RISE_Y[0] + 0.3;
      if (!group.visible) return;
      squash.step(dt); rage.step(dt);
      const bob = Math.sin(t * 1.3) * 0.07, sq = squash.x + sag * 0.35 - Math.max(-0.12, Math.min(0.12, riseY.v * 0.03));
      group.position.y = riseY.x + bob;
      /* Peering over the edge he hangs forward; over the board he tips his
         face up to whoever is playing, or his crust would hide his eyes. */
      group.rotation.x = 0.16 - 0.34 * Math.max(0, Math.min(1, (riseY.x - RISE_Y[1]) / (RISE_Y[2] - RISE_Y[1])));
      group.scale.set(SIZE * (1 + sq * 0.5), SIZE * (1 - sq), SIZE * (1 + sq * 0.4));
      group.updateWorldMatrix(true, false);
      /* Hands: to their goals, or hanging at his sides, drifting. */
      let busy = null;
      for (const a of arms) {
        if (a.goal) { a.at.goal.copy(a.goal); busy = a; }
        else a.at.goal.copy(group.localToWorld(home.copy(a.home).add(out.set(Math.sin(t * 0.8 + a.x) * 0.15, Math.sin(t * 1.25 + a.x * 1.3) * 0.28, 0))));
        a.at.step(dt); a.curl.step(dt);
      }
      /* He leans into whatever his hand is doing, and watches it. */
      if (busy) { lean.goal.set(busy.x * 0.35, 0, 0.16); face.look.goal.copy(busy.goal); }
      else { lean.goal.set(Math.sin(t * 0.37) * 0.1, 0, 0); rig.viewer(face.look.goal, Math.sin(t * 0.5) * 3); }
      lean.step(dt);
      const { look, open, wide } = face;
      look.step(dt); open.step(dt); wide.step(dt);
      if (rig.ready) pose(dt);
      ts.wake?.();
    },
    setRise(level) {
      /* Beaten, he stays down for the rest of his floor. */
      if (level === rise || (melted && level === 2)) return;
      if (level > rise) playSound("rumble", { volume: level === 2 ? 0.9 : 0.4 });
      rise = level;
      melted = false;
      sag = 0;
      rage.goal = level === 2 ? 0.6 : 0.2;
      ts.wake?.();
    },
    get risen() { return rise === 2; },
    get beaten() { return melted; },
    /** He never touches the pieces: a hand rises high over the piece
     *  (`small`: staying back near him, once he's shown which piece). */
    async reach(point, { small = false } = {}) {
      const a = nearest(point);
      a.at.rate = 2.6; a.at.damp = 0.68;
      const over = point.clone().setY(point.y + COMMAND_HEIGHT);
      a.goal = small ? over.lerp(group.getWorldPosition(v()).setY(over.y), 0.55) : over;
      a.curl.goal = 0.1;
      playSound("cloth2", { volume: 0.5, rate: 0.7 });
      await wait(330);
      return a;
    },
    /** The reaching hand moves on to `point` over `ms`, as the piece does. */
    carry(a, point, ms, opts = {}) {
      /* The hand sweeps toward the square, with an angry shake, and the piece
         obeys; an attack ends in a jab at the victim. */
      const path = commandPath(a.goal?.clone() ?? a.at.x.clone(), point, group.getWorldPosition(v()), opts);
      a.at.rate = 4;
      a.curl.goal = opts.attack ? 1 : 0.35;
      playSound("swish", { volume: opts.small ? 0.35 : 0.55, rate: 0.8 });
      if (opts.attack) playSound("punch", { volume: 0.7, delay: (ms * 0.8) / 1000 });
      return new Promise((resolve) => ts.tween(ms, (k) => { a.goal = path(k).clone(); }, resolve));
    },
    /** A good move lands on him: he's knocked back (bossFx.js). */
    hurt(power = 1) {
      lean.v.z -= 2.6 * power; lean.v.x += (Math.random() - 0.5) * 3 * power;
      squash.v += 1.1 * power; face.open.v += 5 * power; face.wide.v += 9 * power;
      for (const a of arms) a.at.v.add(out.set(a.x * 5, 6, -4).multiplyScalar(power));
      return fx.hurt(power);
    },
    /** The winning blow, before he falls. */
    defeat() { face.wide.goal = 1; return fx.defeat(); },

    rest() { for (const a of arms) { a.goal = null; a.at.rate = 1.5; a.at.damp = 0.6; a.curl.goal = 0.5; } },
    /** A fist comes down on the board at `point`. Resolves at the blow. */
    async slam(point) {
      const a = nearest(point);
      a.at.rate = 2.4; a.at.damp = 0.75;
      a.goal = point.clone().add(new THREE.Vector3(0, 5.2, -1.2));
      a.curl.goal = 1.15;
      face.open.goal = 0.9; face.wide.goal = 0.6; rage.goal = 1;
      await wait(420);
      a.at.rate = 9; a.at.damp = 0.8;
      a.goal = point.clone().setY(0.35);
      lean.v.z += 3;
      await wait(110);
      playSound("punchHeavy", { volume: 1 });
      playSound("crunch", { volume: 0.7 });
      squash.v += 1.4;
      ts.shake = 0.22;
      ts.tween(520, (k) => { ts.shake = 0.22 * (1 - k); }, () => { ts.shake = 0; });
      await wait(260);
      face.open.goal = 0.2; face.wide.goal = 0; rage.goal = 0.6;
      this.rest();
    },
    /** Mouth wide; the whole bin shakes. */
    async roar() {
      squash.goal = 0.10; face.wide.goal = -0.5;
      await wait(180);
      squash.goal = -0.06; face.open.goal = 1; face.wide.goal = 0.9; rage.goal = 1;
      playSound("rumble", { volume: 1 });
      playSound("crunch", { volume: 0.6, rate: 0.6 });
      ts.shake = 0.12;
      for (const a of arms) { a.at.rate = 2; a.at.damp = 0.5; a.goal = group.localToWorld(new THREE.Vector3(a.x * 3.7, 5.2, 1.6)); a.curl.goal = 0.75; }
      await wait(920);
      ts.tween(400, (k) => { ts.shake = 0.12 * (1 - k); }, () => { ts.shake = 0; });
      squash.goal = 0; face.open.goal = 0.2; face.wide.goal = 0; rage.goal = 0.6;
      this.rest();
      await wait(400);
    },
    /** Beaten: he sags like cheese off the heat, and sinks into the rubbish. */
    async melt() {
      melted = true;
      face.open.goal = 0.7; face.wide.goal = -1.6; rage.goal = -1;
      playSound("poof", { volume: 0.9, rate: 0.6 });
      await new Promise((resolve) => ts.tween(1800, (k) => { sag = ease(k); }, resolve));
      rise = 0;
      await wait(500);
    },
    dispose() { fx.dispose(); rig.dispose(); ts.removeSeeThrough?.(group); },
  };
}
