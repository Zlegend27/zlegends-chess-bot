/* The volcano's boss: the fire dragon, charcoal scales with embers between
   them. He flies: deep wingbeats that lift his body, the forearms and the
   skin lagging behind, a neck that snakes, a tail that trails, and a tilt
   into every turn. Far off over the volcano for the world's first half,
   closer in the second, and on the last floor hovering over the board,
   moving the enemy's pieces himself. If you lose, he burns yours.

   Same controls as the other bosses: update(dt), setRise(0|1|2), reach,
   carry, rest, slam, roar, melt (beaten: he falls into the lava) and
   finish(points) (you lost: fire over your pieces). */
import * as THREE from "three";
import { play as playSound } from "../sound.js";
import { wrapBoss } from "./bossFx.js";
import { bossRig, bossFace, Spring, Spring3 } from "./bossRig.js";

const ease = (t) => t * t * (3 - 2 * t);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/* Where it flies: far over the volcano, closer, then over the board. */
const SPOTS = [
  { pos: new THREE.Vector3(18, 14, -62), scale: 2.7 },
  { pos: new THREE.Vector3(-7, 6, -30), scale: 1.7 },
  /* Hanging just past the board's far edge, clear of the pieces and of
     the clock and map at the top of the screen. */
  { pos: new THREE.Vector3(0, 2.0, -9.6), scale: 0.98 },
];
/* A soft round glow, for the fire. */
function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(0.4, "rgba(255,255,255,0.5)"); grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function buildFireDragon(ts) {
  const root = new THREE.Group();
  root.position.copy(SPOTS[0].pos);
  root.scale.setScalar(SPOTS[0].scale);
  /* In a holder only the hit effects move (bossFx.js). */
  const fx = wrapBoss(ts, root);
  const rig = bossRig(ts, "dragon", root, { rim: "#ffd070", rimStrength: 0.6, glow: 1.9, fill: 0.16 });
  const face = bossFace(rig, { jaw: 0.55, shut: -0.28 });
  /* The whole dragon is one mesh: while it swoops over the board (only
     then) the whole of it may fade where it covers a piece. */
  root.userData.seeAll = false;
  /* A whole dragon fades less than a hand would, or it all but vanishes. */
  root.userData.seeMin = 0.62;
  ts.addSeeThrough?.(root);

  /* Fire breath: sparks streaming from its mouth toward a point. */
  const FIRE = 180, firePos = new Float32Array(FIRE * 3), fireCol = new Float32Array(FIRE * 3), sparks = [];
  for (let i = 0; i < FIRE; i++) sparks.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0 });
  const fireGeo = new THREE.BufferGeometry();
  fireGeo.setAttribute("position", new THREE.BufferAttribute(firePos, 3));
  fireGeo.setAttribute("color", new THREE.BufferAttribute(fireCol, 3));
  const fire = new THREE.Points(fireGeo, new THREE.PointsMaterial({ map: glowTexture(), size: 0.9, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  fire.frustumCulled = false;
  ts.scene.add(fire);
  let breathing = null; // { at: Vector3 } while breathing
  const mouth = new THREE.Vector3(), aim = new THREE.Vector3();
  const hot = new THREE.Color("#fff2b0"), warm = new THREE.Color("#ff7a18"), dark = new THREE.Color("#5a0a02");

  /* Motion: how hard he beats his wings, and where his body is headed. */
  const SIDES = [["L", 1], ["R", -1]];
  const flap = new Spring(1, 1.2, 0.9), rear = new Spring(0, 1.8, 0.55), lunge = new Spring(0, 2.6, 0.6), droop = new Spring(0, 1.1, 0.7), grab = new Spring(0, 3, 0.6);
  const drift = new Spring3(new THREE.Vector3(), 1.5, 0.6), was = new THREE.Vector3(), moved = new THREE.Vector3(), inv = new THREE.Quaternion();
  let phase = 0, beatNow = 0;
  const animate = (dt, t) => {
    for (const s of [flap, rear, lunge, droop, grab, face.open, face.wide, face.look]) s.step(dt);
    /* How fast he is going, in his own axes: he tilts into it, and his neck,
       legs and tail trail behind. */
    moved.copy(root.position).sub(was).divideScalar(Math.max(dt, 1e-3));
    was.copy(root.position);
    if (moved.lengthSq() > 3600) moved.set(0, 0, 0);
    drift.goal.copy(moved.applyQuaternion(inv.copy(root.quaternion).invert())).divideScalar(root.scale.x * 14).clampScalar(-1, 1);
    const D = drift.step(dt), R = rear.x, U = lunge.x, F = droop.x, live = 1 - Math.min(1, Math.max(0, F));
    phase += dt * (4.2 + flap.x * 2.6);
    /* The down stroke is quicker than the up stroke. */
    const w = phase + 0.35 * Math.sin(phase), size = (0.30 + 0.20 * flap.x) * live;
    const beat = Math.sin(w) * size, lag = Math.sin(w - 0.8) * size, tip = Math.sin(w - 1.5) * size;
    beatNow = -Math.cos(w) * size;
    if (!rig.ready) return;
    rig.begin();
    rig.shift("root", 0, -beatNow * 0.0 + Math.sin(w + 2.4) * 0.22 * size, 0);
    rig.turn("root", D.z * 0.5 - R * 0.22 + U * 0.30, 0, -D.x * 0.55);
    rig.turn("chest", -R * 0.20 + U * 0.10 + beat * 0.10, D.x * 0.2, 0);
    rig.turn("hips", R * 0.12 - D.z * 0.35 - beat * 0.12, 0, D.x * 0.3);
    for (let i = 0; i < 3; i++) rig.turn("neck" + i, -R * 0.20 + U * 0.22 - D.z * 0.12 + Math.sin(t * 1.5 - i * 0.7) * 0.05 + F * 0.3, Math.sin(t * 0.8 - i * 0.6) * 0.08 - D.x * 0.12, 0);
    rig.look("head", face.look.x, 0.8 * live, 0.8);
    rig.turn("head", -face.open.x * 0.22 + F * 0.4, 0, Math.sin(t * 0.9) * 0.05);
    rig.size("head", 1.22);
    face.update(0, t);
    for (const [s, x] of SIDES) {
      rig.turn("wing" + s, 0, x * (0.10 * beat - D.z * 0.25 + F * 0.5), x * (beat * 1.15 - F * 0.9 + 0.10));
      rig.turn("wfore" + s, 0, x * (-0.2 * lag + F * 0.6), x * (lag * 0.95 - F * 0.5));
      for (let i = 0; i < 3; i++) rig.turn(`web${i}${s}`, 0, x * F * 0.3, x * (tip * (0.75 - i * 0.12) + F * (0.5 - i * 0.2)));
      const kick = Math.sin(w - 1.2 + x * 0.4) * 0.12 * size;
      rig.turn("thigh" + s, 0.15 - D.z * 0.6 - grab.x * 0.9 + kick, 0, x * 0.06);
      rig.turn("shin" + s, 0.2 + D.z * 0.4 + grab.x * 0.5 + kick, 0, 0);
      rig.turn("foot" + s, 0.35 - grab.x * 0.7, 0, 0);
      rig.turn("upper" + s, -grab.x * 1.0 + 0.15 + Math.sin(t * 1.2 + x) * 0.08, 0, x * (0.05 + R * 0.5));
      rig.turn("fore" + s, -grab.x * 0.3 - 0.1 + Math.sin(t * 1.2 + x - 0.7) * 0.08, 0, 0);
      rig.turn("claw" + s, 0.3 - grab.x * 0.6, 0, 0);
    }
    for (let i = 0; i < 6; i++) rig.turn("tail" + i, -D.z * 0.18 + Math.sin(w * 0.5 - i * 0.6) * 0.07 + beat * 0.08, Math.sin(t * 1.1 - i * 0.65) * 0.12 - D.x * 0.2, 0);
  };

  /** Animation states, for the same calls the other bosses use. */
  function play(name, { speed = 1 } = {}) {
    flap.goal = name === "Fast_Flying" ? 2 * speed : 1;
    face.open.goal = name === "Yes" ? 1.1 : name === "Punch" ? 0.8 : name === "Headbutt" ? 0.6 : 0.12;
    face.wide.goal = name === "Yes" ? 0.5 : 0;
    rear.goal = name === "Yes" ? 1 : 0;
    lunge.goal = name === "Headbutt" || name === "Punch" ? 1 : 0;
    grab.goal = name === "Punch" || name === "Headbutt" ? 1 : 0;
    droop.goal = name === "Death" ? 1 : 0;
    if (name === "HitReact") { rear.v += 9; face.open.v += 10; face.wide.v += 12; }
    ts.wake?.();
    return name === "Death" ? 1.2 : 0.8;
  }

  let t = 0, stage = 0, move = null, hover = null, falling = 0, nextSnort = 7, snorting = 0, turnTo = 0;
  /** Flies to a spot (world position and scale) over `ms`. */
  const flyTo = (pos, scale = root.scale.x, ms = 900) => {
    move = { from: root.position.clone(), fromScale: root.scale.x, to: pos.clone(), toScale: scale, k: 0, ms };
    ts.wake?.();
    return wait(ms);
  };
  /* Faces a point on the board, turning only round the vertical (its model
     faces +z: a heading of atan2(dx, dz) looks at (dx, dz)). */
  const faceToward = (p) => { const d = p.clone().sub(root.position); turnTo = Math.atan2(d.x, d.z); };

  return {
    update(dt) {
      t += dt;
      if (move) {
        move.k = Math.min(1, move.k + (dt * 1000) / move.ms);
        const k = ease(move.k);
        root.position.lerpVectors(move.from, move.to, k);
        root.scale.setScalar(move.fromScale + (move.toScale - move.fromScale) * k);
        if (move.k >= 1) move = null;
      } else if (stage === 0 && !falling) {
        /* Far off, it circles the volcano's crater. */
        const a = t * 0.25;
        root.position.set(SPOTS[0].pos.x + Math.cos(a) * 9, SPOTS[0].pos.y + Math.sin(t * 0.7) * 1.2, SPOTS[0].pos.z + Math.sin(a) * 6);
        turnTo = Math.PI - a + Math.PI;
      }
      if (!move && stage > 0 && !falling) {
        /* Hovering: a gentle rise and fall with the wingbeats. */
        root.position.y = SPOTS[stage].pos.y * (hover ? 0 : 1) + (hover ? root.position.y : Math.sin(t * 1.4) * 0.18);
        if (!hover) root.position.x = SPOTS[stage].pos.x + Math.sin(t * 0.6) * 0.25;
        if (!hover) faceToward(new THREE.Vector3(0, 0, 2));
      }
      /* He banks round to face the way he wants, never snaps. */
      root.rotation.y += Math.atan2(Math.sin(turnTo - root.rotation.y), Math.cos(turnTo - root.rotation.y)) * Math.min(1, dt * 7);
      if (breathing) face.look.goal.copy(breathing.at);
      else if (hover) face.look.goal.copy(hover);
      else rig.viewer(face.look.goal, Math.sin(t * 0.45) * 4, stage === 2 ? 0.6 : 0.2);
      if (falling) {
        root.position.y -= dt * falling;
        falling += dt * 9;
        root.rotation.x = Math.min(1.2, root.rotation.x + dt * 0.8);
      }
      /* Hovering over the board, now and then a short burst of fire over
         the pieces' heads (never at them). */
      if (stage === 2 && !move && !hover && !falling && root.visible) {
        nextSnort -= dt;
        if (nextSnort < 0 && !breathing) {
          nextSnort = 9 + Math.random() * 6;
          snorting = 0.55;
          breathing = { at: new THREE.Vector3((Math.random() - 0.5) * 4, 3.4, 3.5) };
          play("Yes");
          playSound("whoom", { volume: 0.45 });
        }
      }
      if (snorting > 0) { snorting -= dt; if (snorting <= 0) { breathing = null; play("Flying_Idle"); } }
      animate(dt, t);
      /* Fire breath. */
      if (rig.ready) {
        rig.point("head", aim.set(0, 3.05, 2.9), mouth);
      }
      let live = 0;
      for (let i = 0; i < FIRE; i++) {
        const s = sparks[i];
        if (s.life <= 0 && breathing && Math.random() < 0.6) {
          s.p.copy(mouth);
          aim.copy(breathing.at).sub(mouth).normalize();
          s.v.copy(aim).multiplyScalar(9 + Math.random() * 5).add(new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2));
          s.life = 0.55 + Math.random() * 0.3;
        }
        if (s.life > 0) {
          s.life -= dt;
          s.p.addScaledVector(s.v, dt);
          s.v.multiplyScalar(1 - dt * 0.8);
          live++;
        }
        const k = Math.max(0, s.life / 0.8);
        firePos[i * 3] = s.life > 0 ? s.p.x : 0; firePos[i * 3 + 1] = s.life > 0 ? s.p.y : -999; firePos[i * 3 + 2] = s.life > 0 ? s.p.z : 0;
        const c = k > 0.6 ? hot.clone().lerp(warm, (1 - k) / 0.4) : warm.clone().lerp(dark, 1 - k / 0.6);
        fireCol[i * 3] = c.r; fireCol[i * 3 + 1] = c.g; fireCol[i * 3 + 2] = c.b;
      }
      fireGeo.attributes.position.needsUpdate = true;
      fireGeo.attributes.color.needsUpdate = true;
      if (live) ts.wake?.();
    },
    setRise(level) {
      if (level === stage && !move) return;
      stage = level;
      falling = 0;
      root.rotation.x = 0;
      root.visible = true;
      play(level === 2 ? "Flying_Idle" : "Fast_Flying");
      playSound("whoom", { volume: 0.7 });
      const spot = SPOTS[level];
      flyTo(spot.pos, spot.scale, level === 2 ? 1500 : 1600 + root.position.distanceTo(spot.pos) * 40).then(() => { if (stage === level) play("Flying_Idle"); });
    },
    get risen() { return stage === 2; },
    /** It swoops in over the piece it is about to move. */
    async reach(point) {
      hover = point.clone();
      root.userData.seeAll = true;
      faceToward(point);
      play("Fast_Flying", { speed: 1.4 });
      playSound("whoom", { volume: 0.6 });
      await flyTo(point.clone().add(new THREE.Vector3(0, 2.0, -4.8)), SPOTS[2].scale, 420);
      play("Punch", { once: true, speed: 1.4 });
      return { at: point.clone() };
    },
    carry(handle, point, ms) {
      faceToward(point);
      return flyTo(point.clone().add(new THREE.Vector3(0, 2.0, -4.8)), SPOTS[2].scale, ms);
    },
    rest() {
      hover = null;
      root.userData.seeAll = false;
      play("Flying_Idle");
      const spot = SPOTS[stage];
      flyTo(spot.pos, spot.scale, 700);
    },
    /** A wrong move: it swoops over `point`, breathes fire on it, dives
     *  into it, and flies back to where it hovers. Resolves just after the
     *  blow. */
    async slam(point) {
      snorting = 0;
      hover = point.clone();
      root.userData.seeAll = true;
      faceToward(point);
      play("Fast_Flying", { speed: 1.6 });
      await flyTo(point.clone().add(new THREE.Vector3(0, 3.0, -5.6)), SPOTS[2].scale, 380);
      play("Yes");
      playSound("whoom", { volume: 1 });
      playSound("crunch", { volume: 0.5, rate: 0.7, delay: 0.25 });
      breathing = { at: point.clone() };
      ts.shake = 0.06;
      await wait(700);
      breathing = null;
      ts.shake = 0;
      play("Headbutt");
      await flyTo(point.clone().add(new THREE.Vector3(0, 0.6, -3.7)), SPOTS[2].scale, 200);
      playSound("punchHeavy", { volume: 1 });
      ts.shake = 0.24;
      ts.tween(520, (k) => { ts.shake = 0.24 * (1 - k); }, () => { ts.shake = 0; });
      await wait(200);
      this.rest();
    },
    /** It rears back and breathes a long blast of fire over the board. */
    async roar() {
      snorting = 0;
      play("Yes", { once: true });
      playSound("rumble", { volume: 1 });
      playSound("whoom", { volume: 1 });
      ts.shake = 0.12;
      breathing = { at: new THREE.Vector3(0, 0, 3) };
      await wait(1300);
      breathing = null;
      ts.tween(400, (k) => { ts.shake = 0.12 * (1 - k); }, () => { ts.shake = 0; });
      play("Flying_Idle");
      await wait(300);
    },
    /** Beaten: it flinches, falters, and falls into the lava. */
    async melt() {
      play("HitReact", { once: true });
      playSound("crunch", { volume: 1 });
      await wait(500);
      const d = play("Death", { once: true }) || 1.2;
      playSound("rumble", { volume: 0.9 });
      await wait(Math.min(1500, d * 1000));
      falling = 2;
      await wait(1400);
      root.visible = false;
      falling = 0;
      root.rotation.x = 0;
    },
    /** You lost: fire over your pieces, one patch after another. */
    async finish(points) {
      play("Yes", { once: true });
      playSound("whoom", { volume: 1 });
      for (const p of points.slice(0, 6)) {
        faceToward(p);
        breathing = { at: p.clone() };
        playSound("crunch", { volume: 0.5, rate: 0.7 });
        await wait(420);
      }
      breathing = null;
      await this.roar();
    },
    /** A good move lands on him: he's knocked back (bossFx.js). */
    hurt(power = 1) {
      rear.v += 7 * power; face.open.v += 8 * power; face.wide.v -= 12 * power; flap.v += 8 * power;
      drift.v.z -= 6 * power; drift.v.x += (Math.random() - 0.5) * 8 * power;
      face.blink();
      return fx.hurt(power);
    },
    /** The winning blow, before he falls. */
    defeat() { return fx.defeat(); },
    dispose() { fx.dispose(); rig.dispose(); ts.scene.remove(fire); ts.removeSeeThrough?.(root); },
  };
}
