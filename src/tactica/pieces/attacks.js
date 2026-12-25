/* What happens on a capture, for any attacker and any victim: the attacker's
   attack clip aimed at the victim's square, the victim's reaction clip, and
   the effects that go with it (the swing of the blade, the bishop's cut, the
   queen's lightning, the king's light). Whoever strikes, the victim ends the
   same way: broken into chips of its own wood. The board scene runs these,
   and draws them with hitFx.js. Everything here is driven by the attack
   clip's own time, so it stays in step however the frames fall. */
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { buildPawn, pawnClips } from "./pawn.js";
import { buildKnight, knightClips, crushedClip, LEAP } from "./knight.js";
import { buildBishop, bishopClips, DASH, OVERSHOOT, SPLIT_T } from "./bishop.js";
import { buildRook, rookClips, skeweredClip, CHARGE, FLUNG } from "./rook.js";
import { buildQueen, queenClips, zappedClip, MAGIC, SPELL } from "./queen.js";
import { buildKing, kingClips, executedClip, DECREE } from "./king.js";

export const KINDS = [null, "pawn", "knight", "bishop", "rook", "queen", "king"];

export const BUILD = { pawn: buildPawn, knight: buildKnight, bishop: buildBishop, rook: buildRook, queen: buildQueen, king: buildKing };

/* Clips for a piece kind. The target is the victim's square relative to
   the attacker, in the attacker's own (unscaled) frame. The pawn's slash is
   aimed by turning the whole piece, so it ignores the target. */
export function clipsFor(kind, target = [0, 1.2]) {
  switch (kind) {
    case "pawn": return pawnClips();
    case "knight": return knightClips(target);
    case "bishop": return bishopClips(target);
    case "rook": return rookClips(target);
    case "queen": return queenClips(target);
    default: return kingClips(target);
  }
}

/* When the pawn's sword lands, and when it is back on its square. */
const PAWN_HIT = 0.6;
export const PAWN_ATTACK_END = 1.5;

/* Struck by the pawn: knocked back off its feet, then broken. */
const PAWN_BREAK = PAWN_HIT + 0.3;
function struckClip() {
  const h = PAWN_HIT, end = PAWN_BREAK;
  const t = [0, h - 0.02, h + 0.06, h + 0.18, end - 0.01, end];
  const tiny = [0.001, 0.001, 0.001];
  return new THREE.AnimationClip("struck", end, [
    new THREE.VectorKeyframeTrack("body.position", t, [0, 0, 0, 0, 0, 0, 0, 0.1, -0.14, 0, 0.16, -0.3, 0, 0.1, -0.42, 0, 0.1, -0.42]),
    new THREE.QuaternionKeyframeTrack("body.quaternion", t, [
      [0, 0, 0], [0, 0, 0], [-0.4, 0, 0.12], [-0.85, 0, 0.2], [-1.2, 0, 0.25], [-1.2, 0, 0.25],
    ].flatMap((e) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...e)).toArray())),
    new THREE.VectorKeyframeTrack("body.scale", t, [1, 1, 1, 1, 1, 1, 1.08, 0.9, 1.08, 1, 1, 1, 1, 1, 1, ...tiny]),
  ]);
}

/* How the victim reacts, chosen by who is attacking. The bishop's victim
   is cut in two by an effect instead, so it has no clip. */
export function reactionFor(attacker, victim) {
  switch (attacker) {
    case "pawn": return struckClip();
    case "knight": return crushedClip();
    case "rook": return skeweredClip();
    case "queen": return zappedClip();
    case "king": {
      const head = victim.getObjectByName("head");
      return executedClip({ headY: head ? head.position.y : 1.14, round: victim.name.startsWith("pawn") });
    }
    default: return null;
  }
}

/* ---- Effects. Each returns { update(t), dispose() }, t being the attack
   clip's time; update draws this frame's share of it. `scale` is the board's
   piece scale, so effects match. ---- */

/* Bishop: a beat after he passes, the victim splits along a slanted cut and
   the top half slides off. The victim is hidden and drawn as two clipped
   copies, with the inside of the shell painted end-grain so each half reads
   as solid wood. */
function bishopCut({ hits, victim, from, to, scale, victimColour, swing }) {
  let split = null;
  const d = to.clone().sub(from).setY(0).normalize();
  const n = new THREE.Vector3(0, Math.cos(0.62), 0).addScaledVector(d, Math.sin(0.62)).normalize();
  const downhill = new THREE.Vector3(0, -1, 0).addScaledVector(n, n.y).normalize();
  const stop = to.clone().addScaledVector(d, OVERSHOOT * scale), at = once();
  /* The way he went: a line of light along the diagonal, gone in a blink. */
  const path = Array.from({ length: 9 }, (_, i) => from.clone().lerp(stop, i / 8).setY(0.78 * scale));
  const start = () => {
    victim.updateMatrixWorld(true);
    const centre = victim.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.62 * scale, 0));
    victim.visible = false;
    const cutColour = hits.worn?.[victimColour]?.inside ?? (victimColour === "white" ? "#efe2c8" : "#7a5236");
    const halves = [1, -1].map((sign) => {
      /* Skinned characters (scene.js skinParts) need their bones copied too. */
      const obj = cloneSkinned(victim);
      obj.visible = true;
      victim.parent.add(obj);
      obj.position.copy(victim.position);
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n.clone().multiplyScalar(sign), centre);
      const mats = [];
      const cutWood = new THREE.MeshBasicMaterial({ color: cutColour, side: THREE.BackSide, clippingPlanes: [plane], transparent: true });
      mats.push(cutWood);
      const meshes = [];
      obj.traverse((o) => { if (o.isMesh) meshes.push(o); });
      for (const o of meshes) {
        o.material = o.material.clone();
        o.material.clippingPlanes = [plane];
        o.material.side = THREE.FrontSide;
        o.material.transparent = true;
        mats.push(o.material);
        if (o.isSkinnedMesh) { const inside = new THREE.SkinnedMesh(o.geometry, cutWood); o.add(inside); inside.bind(o.skeleton, o.bindMatrix); }
        else o.add(new THREE.Mesh(o.geometry, cutWood));
      }
      return { obj, plane, sign, base: plane.constant, start: obj.position.clone(), mats };
    });
    split = { halves, centre, across: new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), d).normalize() };
  };
  return {
    update(t) {
      swing.draw(t);
      const gone = Math.max(0, t - DASH.end) / 0.44;
      if (t > DASH.start && gone < 1) {
        const run = Math.min(1, (t - DASH.start) / (DASH.end - DASH.start));
        hits.line(path.map((p) => from.clone().lerp(p, run).setY(p.y)), (k) => scale * 0.14 * Math.sin(Math.PI * Math.min(1, k * 0.92 + 0.02)) * (1 - gone * 0.6),
          (k) => (0.25 + 0.75 * k) * (1 - gone), STEEL_LIGHT, 1.3 * (1 - gone));
      }
      if (at(t, DASH.start)) hits.dust(from.clone().setY(0.1), { count: 5, size: 0.17, speed: 1.6, flat: true });
      if (t < SPLIT_T) return;
      if (!split) start();
      const s = t - SPLIT_T;
      if (at(t, SPLIT_T)) {
        hits.flash(split.centre, 1.05, "#dcebff");
        hits.sparks(split.centre, { count: 9, col: "#e8f2ff", dir: d, speed: 5 });
        hits.splinters(split.centre, victimColour, { count: 9, dir: d, speed: 2.2, tall: 0.15 });
      }
      /* The cut itself: a line of light through the wood, along the slant. */
      if (s < 0.3) {
        const reach = scale * (0.5 + s * 2.2), slant = new THREE.Vector3().crossVectors(n, split.across).normalize(), k = 1 - s / 0.3;
        hits.line([-1, -0.5, 0, 0.5, 1].map((u) => split.centre.clone().addScaledVector(split.across, u * reach).addScaledVector(slant, 0.02)), (u) => 0.06 * scale * Math.sin(Math.PI * u) * k + 0.001, () => k, STEEL_LIGHT, 1.6);
      }
      if (at(t, SPLIT_T + 0.36)) hits.shatter(to.clone().setY(0.32), victimColour, { count: 16, power: 0.85 });
      for (const h of split.halves) {
        const move = new THREE.Vector3();
        const k = Math.max(0, s - 0.08);
        const gap = 0.05 * scale * Math.min(1, s * 10);
        if (h.sign > 0) move.addScaledVector(n, gap).addScaledVector(downhill, 2.6 * scale * k * k).add(new THREE.Vector3(0, -2.2 * scale * k * k, 0));
        else move.addScaledVector(n, -gap - 0.25 * scale * k * k);
        move.y = Math.max(move.y, -0.6 * scale);
        h.obj.position.copy(h.start).add(move);
        h.plane.constant = h.base - h.plane.normal.dot(move);
        const fade = s < 0.3 ? 1 : Math.max(0, 1 - (s - 0.3) / 0.12);
        for (const m of h.mats) m.opacity = fade;
      }
    },
    dispose() {
      if (!split) return;
      for (const h of split.halves) {
        h.obj.parent?.remove(h.obj);
        /* The halves' copied skeletons hold bone textures on the graphics card (see scene.js freeBones). */
        h.obj.traverse((o) => { if (o.isSkinnedMesh) o.skeleton?.dispose(); });
      }
    },
  };
}

/* Lightning from `a` to `b`: a jagged line with a fork or two, a new shape
   twenty times a second. */
function lightning(hits, light) {
  let at = -1, arms = [];
  const jagged = (a, b, wild) => {
    let pts = [a, b];
    for (let k = 0; k < 3; k++) {
      const next = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const gap = pts[i].distanceTo(pts[i - 1]);
        next.push(pts[i].clone().lerp(pts[i - 1], 0.5).add(new THREE.Vector3().randomDirection().multiplyScalar(gap * wild)), pts[i]);
      }
      pts = next;
    }
    return pts;
  };
  return (t, a, b, strength) => {
    if (strength <= 0) return;
    if (Math.floor(t / 0.09) !== at) {
      at = Math.floor(t / 0.09);
      const main = jagged(a.clone(), b.clone(), 0.15);
      arms = [[main, 1], [jagged(a.clone(), b.clone(), 0.2), 0.55]];
      for (const i of [2, 5]) arms.push([jagged(main[i], main[i].clone().add(new THREE.Vector3().randomDirection().multiplyScalar(0.4)), 0.22), 0.4]);
    }
    for (const [pts, size] of arms) hits.line(pts, (k) => 0.062 * size * (1 - 0.35 * k), () => strength, light, size === 1 ? 1.8 : 0.9);
  };
}

/* The pawn: a slash that knocks the victim off its feet. */
function pawnSlash({ hits, victim, from, to, scale, victimColour, swing }) {
  const d = to.clone().sub(from).setY(0).normalize(), at = once();
  const wound = to.clone().addScaledVector(d, -0.24 * scale).setY(0.72 * scale);
  return {
    update(t) {
      swing.draw(t);
      if (at(t, PAWN_HIT)) {
        hits.flash(wound, 0.95);
        hits.sparks(wound, { count: 12, dir: d });
        hits.splinters(wound, victimColour, { count: 9, dir: d, speed: 2.4, tall: 0.2 });
      }
      if (at(t, PAWN_BREAK)) hits.shatter(bodyOf(victim, 0.5 * scale), victimColour, { dir: d });
    },
    dispose() {},
  };
}

/* The knight: both maces brought down with his whole weight. */
function knightSlam({ hits, from, to, scale, victimColour, swing }) {
  const at = once(), ground = to.clone().setY(0.05);
  return {
    update(t) {
      swing.draw(t);
      if (at(t, LEAP.launch)) hits.thump(from, "white", 0.7);
      if (at(t, LEAP.impact)) {
        hits.cracks(ground);
        hits.wave(ground, { reach: 1.5, width: 0.2 });
        hits.flash(ground.clone().setY(0.3 * scale), 1.25);
        hits.thump(ground, victimColour, 1.15);
        hits.splinters(ground, victimColour, { count: 28, ring: true, speed: 3.6, reach: 0.34, size: 0.1 });
      }
    },
    dispose() {},
  };
}

/* The rook: runs the victim through, then flings it off his spear. */
function rookSpear({ hits, victim, from, to, scale, victimColour, swing }) {
  const d = to.clone().sub(from).setY(0).normalize(), at = once(), C = CHARGE;
  const chest = to.clone().setY(0.78 * scale), run = to.clone().addScaledVector(d, -1.05 * scale);
  return {
    update(t) {
      swing.draw(t);
      for (const [i, step] of [1.15, 1.3, 1.45].entries()) {
        if (at(t, step)) hits.dust(from.clone().lerp(run, (i + 0.6) / 3).setY(0.08), { count: 4, size: 0.15, speed: 1.1, flat: true });
      }
      const s = (t - C.pierce + 0.05) / 0.5;
      if (s > 0 && s < 1) {
        /* The thrust, and out of the other side. */
        const a = chest.clone().addScaledVector(d, -0.95 * scale), b = chest.clone().addScaledVector(d, (0.75 + s * 0.5) * scale);
        hits.line([0, 0.25, 0.5, 0.75, 1].map((k) => a.clone().lerp(b, k)), (k) => 0.12 * scale * Math.sin(Math.PI * (0.06 + k * 0.92)) * (1 - s), (k) => k * (1 - s), STEEL_LIGHT, 1.4 * (1 - s));
      }
      if (at(t, C.pierce)) {
        const out = chest.clone().addScaledVector(d, 0.3 * scale);
        hits.flash(chest.clone().addScaledVector(d, -0.28 * scale), 1);
        hits.sparks(out, { count: 11, dir: d.clone().multiplyScalar(1.6), speed: 5.5 });
        hits.splinters(out, victimColour, { count: 11, dir: d.clone().multiplyScalar(1.4), speed: 2.8, tall: 0.15 });
      }
      if (at(t, FLUNG)) hits.shatter(bodyOf(victim, 0.4 * scale), victimColour, { dir: d, power: 1.05 });
    },
    dispose() {},
  };
}

/* The queen: lightning from her crystal, then she is gone and there. */
function queenSpell({ hits, attacker, victim, from, to, scale, attackerColour, victimColour }) {
  const S = SPELL, at = once(), glow = MAGIC[attackerColour].glow, light = new THREE.Color(glow).multiplyScalar(1.5);
  const bolt = lightning(hits, light), orb = attacker.getObjectByName("orb"), a = new THREE.Vector3(), b = new THREE.Vector3();
  return {
    update(t) {
      const on = t >= S.zapStart && t <= S.zapEnd ? 1 : t > S.zapEnd && t < S.zapEnd + 0.1 ? 1 - (t - S.zapEnd) / 0.1 : 0;
      if (on) {
        orb.getWorldPosition(a);
        victim.getWorldPosition(b).setY(0.75 * scale);
        bolt(t, a, b, on);
        hits.card(b, scale * (0.62 + 0.12 * Math.sin(t * 90)), light, 0, 2, t * 9);
        hits.ring(b.setY(0), 0.5 * scale, 0.22, light, 0.3 * on);
      }
      if (at(t, S.zapStart)) hits.sparks(to.clone().setY(0.75 * scale), { count: 10, col: glow, speed: 4 });
      if (at(t, S.enemyPoof)) {
        hits.shatter(to.clone().setY(0.6 * scale), victimColour, { dust: 9 });
        hits.wave(to, { reach: 1, col: glow });
      }
      if (at(t, S.vanish + 0.08)) hits.motes(from, { col: glow, count: 14, tall: 1.2 });
      if (at(t, S.appear)) { hits.motes(to, { col: glow, count: 14, tall: 1.2 }); hits.flash(to.clone().setY(0.8 * scale), 0.9, glow, 0.16); }
    },
    dispose() {},
  };
}

/* The king: a column of light on the condemned piece, a gold slash across
   its neck, and what is left breaks where it stands. */
function kingDecree({ hits, victim, to, scale, victimColour }) {
  const D = DECREE, at = once(), gold = new THREE.Color("#ffd27a"), head = victim.getObjectByName("head");
  const beam = [0, 0.18, 0.4, 0.7, 1].map((k) => new THREE.Vector3(to.x, 0.02 + k * 5 * scale, to.z));
  const neck = new THREE.Vector3();
  let facing = 0;
  return {
    update(t) {
      if (t >= D.beam && t < D.vanish + 0.35) {
        const on = Math.min(1, (t - D.beam) / 0.3) * (t > D.vanish ? 1 - (t - D.vanish) / 0.35 : 1);
        const down = Math.min(1, (t - D.beam) / 0.22);
        const lit = down < 1 ? beam.map((p) => p.clone().setY(5 * scale - (5 * scale - p.y) * down)) : beam;
        hits.line(lit, () => 0.72 * scale, (k) => on * 0.34 * (1 - k * 0.75), gold, 0);
        hits.line(lit, () => 0.3 * scale, (k) => on * 0.3 * (1 - k * 0.75), gold, 0);
        hits.ring(to, 0.56 * scale, 0.17, gold, on * 0.85, 0, 0.2);
      }
      if (at(t, D.beam + 0.2)) hits.motes(to, { col: "#ffd27a", count: 10, tall: 1.6, rise: 0.4, life: 0.7 });
      if (at(t, D.slit)) {
        (head ?? victim).getWorldPosition(neck);
        neck.y -= 0.12 * scale;
        facing = victim.parent.rotation.y + victim.rotation.y;
        hits.flash(neck, 0.75, "#ffdf9c");
        hits.sparks(neck, { count: 10 });
        hits.splinters(neck, victimColour, { count: 8, speed: 2, tall: 0.1 });
      }
      const s = (t - D.slit) / 0.45;
      if (s >= 0 && s < 1) {
        /* A crescent round the front of the neck. */
        const reach = Math.min(1, s * 6), r = (0.42 + s * 0.16) * scale;
        hits.line(Array.from({ length: 9 }, (_, i) => {
          const a = facing + (i / 8 - 0.5) * 2.6 * reach;
          return new THREE.Vector3(neck.x + Math.sin(a) * r, neck.y + (i / 8 - 0.5) * 0.14 * scale, neck.z + Math.cos(a) * r);
        }), (k) => 0.075 * scale * Math.sin(Math.PI * k) + 0.001, () => 1 - s, gold, 1.8 * (1 - s));
      }
      if (at(t, D.vanish)) {
        hits.shatter(to.clone().setY(0.45 * scale), victimColour);
        if (head) hits.splinters(head.getWorldPosition(new THREE.Vector3()), victimColour, { count: 8, speed: 1.8, tall: 0.2 });
        hits.motes(to, { col: "#ffd27a", count: 14 });
      }
    },
    dispose() {},
  };
}

/* ---- Helpers ---- */

const STEEL_LIGHT = new THREE.Color("#cfe4ff").multiplyScalar(1.25);

/* `at(t, when)` is true once: the first time the clock is at or past `when`. */
function once() {
  const done = new Set();
  return (t, when) => { if (t < when || done.has(when)) return false; done.add(when); return true; };
}
/** The middle of a character's body, wherever its reaction has thrown it. */
function bodyOf(victim, height) {
  const body = victim.getObjectByName("body");
  return body.localToWorld(new THREE.Vector3(0, 0, 0)).add(new THREE.Vector3(0, height, 0));
}

/* The weapons that leave light behind them: a part of the character, the two
   ends of the edge that cuts (in that part's own space), and when it swings.
   `last` is how long the light lasts, in the clip's seconds. */
const SWINGS = {
  pawn: [{ part: "sword", near: [0, 0.14, 0], tip: [0, 0.45, 0], from: 0.4, to: 0.8, last: 0.17 }],
  knight: ["R", "L"].map((s) => ({ part: "gauntlet" + s, near: [0, -0.03, 0], tip: [0, -0.32, 0], from: 0.9, to: LEAP.impact, last: 0.16, strength: 0.7 })),
  bishop: [{ part: "katana", near: [-0.01, 0.3, 0], tip: [-0.05, 0.88, 0], from: 0.44, to: 0.85, last: 0.1 }],
  rook: [{ part: "spear", near: [0, 0.72, 0], tip: [0, 1.01, 0], from: CHARGE.twirlStart, to: CHARGE.twirlEnd, last: 0.13, strength: 0.6 },
    { part: "spear", near: [0, -0.4, 0], tip: [0, -0.6, 0], from: CHARGE.twirlStart, to: CHARGE.twirlEnd, last: 0.1, strength: 0.35 }],
};
const STEPS = 30;

/** The path a swing's edge will take, worked out before it starts (so it is a
 *  smooth curve however few frames a quick attack gets). `pose(t)` puts the
 *  character where its clip has it at `t`. */
export function swingOf(kind, attacker, pose, hits) {
  const list = (SWINGS[kind] ?? []).map((s) => ({ ...s, node: attacker.getObjectByName(s.part), a: [], b: [], at: [] })).filter((s) => s.node);
  for (const s of list) {
    const near = new THREE.Vector3(...s.near), tip = new THREE.Vector3(...s.tip);
    for (let i = 0; i <= STEPS; i++) {
      const t = s.from + ((s.to - s.from) * i) / STEPS;
      pose(t);
      attacker.updateWorldMatrix(true, true);
      s.at.push(t);
      s.a.push(s.node.localToWorld(near.clone()));
      s.b.push(s.node.localToWorld(tip.clone()));
    }
  }
  return {
    draw(t) {
      for (const s of list) {
        if (t < s.from || t > s.to + s.last) continue;
        hits.trail(s.a, s.b, (i) => (s.at[i] > t ? 0 : (s.strength ?? 1) * Math.max(0, 1 - (t - s.at[i]) / s.last)), STEEL_LIGHT, 1.3);
      }
    },
  };
}

const EFFECTS = { pawn: pawnSlash, knight: knightSlam, bishop: bishopCut, rook: rookSpear, queen: queenSpell, king: kingDecree };

/** Effects for one capture. `from` and `to` are world positions of the two
 *  squares; `victim` is the victim's model (whose "head" and position the
 *  effects follow); `hits` draws them (hitFx.js); `swing` is from swingOf. */
export const attackEffects = (kind, opts) => EFFECTS[kind](opts);
