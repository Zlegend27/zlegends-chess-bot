/* Chess Tactica queen: the set's turned wooden base, a double collar, a
   rounded crown with small points and the contrasting-colour ball finial
   (dark on the white queen, light on the black). She carries a staff with
   a glowing crystal orb: she zaps her target with lightning, it vanishes
   in a puff of smoke, and she teleports onto its square.
   Same axes as the pawn: front +Z, up +Y. */
import * as THREE from "three";
import { buildArm, holdAt, makeEye, makeMats, shadowed, turnedGeometry } from "./pawn.js";

const BODY_PROFILE = [
  [0.0, 0.03], [0.47, 0.03], [0.5, 0.05], [0.505, 0.09], [0.49, 0.115],
  [0.455, 0.13], [0.47, 0.15], [0.475, 0.21], [0.45, 0.29], [0.39, 0.35],
  [0.3, 0.395], [0.25, 0.415], [0.3, 0.425], [0.31, 0.45], [0.28, 0.47],
  [0.21, 0.48], [0.17, 0.54], [0.14, 0.66], [0.125, 0.8], [0.12, 0.92],
  [0.13, 0.98], [0.23, 1.0], [0.26, 1.02], [0.25, 1.045], [0.17, 1.055],
  [0.15, 1.07], [0.21, 1.085], [0.225, 1.1], [0.21, 1.12], [0.13, 1.13], [0.09, 1.145],
];
/* Head: a rounded bowl that opens into a crown rim, with a low dome inside. */
const HEAD_PROFILE = [
  [0.0, 0.0], [0.1, 0.0], [0.11, 0.04], [0.14, 0.12], [0.19, 0.22], [0.215, 0.3],
  [0.22, 0.36], [0.245, 0.4], [0.25, 0.43], [0.23, 0.44], [0.16, 0.44], [0.14, 0.47],
  [0.1, 0.5], [0.05, 0.515], [0.0, 0.52],
];
const HEAD_Y = 1.13;
export const ARM = { upper: 0.21, fore: 0.22, x: 0.19, y: 0.95 };

/* Staff poses, solved offline: hand spot and staff direction. */
const POSES = {"rest":{"shoulderR":[0.12,-0.6,-0.37],"elbowR":-1.76,"wrist":[0,0,0,1],"shoulderL":[0.19,0.87,0.05],"elbowL":-1.76},"raise":{"shoulderR":[-2.19,-0.25,-0.23],"elbowR":-1.41,"wrist":[0.76,0.393,0.17,0.489],"shoulderL":[-2.47,0.87,0.68],"elbowL":-1.62},"point":{"shoulderR":[-1.35,-0.32,0.05],"elbowR":-1.2,"wrist":[0.781,0.484,0.068,0.39],"shoulderL":[-3.1,0.38,2.36],"elbowL":-1.9}};
const REST_STAFF = new THREE.Vector3(0, 1, 0.06).normalize();

/* The finial is the contrasting colour: dark wood on white, light on black. */
const FINIAL = { white: { base: "#8A5229", shade: "#6a3d1d", grain: "#4a2a12" }, black: { base: "#EED6B0", shade: "#d9bf96", grain: "#b8956a" } };

function itemQuat(dir, edgeHint = new THREE.Vector3(1, 0, 0)) {
  const y = dir.clone().normalize();
  const x = edgeHint.clone().addScaledVector(y, -edgeHint.dot(y)).normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

/* Her light, in her side's colour like the rings: the crystal, and the glow
   her lightning and her sparkles share. */
export const MAGIC = {
  white: { orb: "#bfefff", glow: "#4fb4ff" },
  black: { orb: "#ffc9c0", glow: "#ff4a4a" },
};

/* A ball of light, brightest in the middle and gone at its rim. */
class HaloMaterial extends THREE.MeshBasicMaterial {
  constructor(params) { super({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...params }); }
  onBeforeCompile(shader) {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vOut, vEye;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvOut = normalMatrix * normal; vEye = -mvPosition.xyz;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vOut, vEye;")
      .replace("#include <opaque_fragment>", "diffuseColor.a *= pow(max(0.0, dot(normalize(vOut), normalize(vEye))), 3.0);\n#include <opaque_fragment>");
  }
  customProgramCacheKey() { return "tactica-halo"; }
}

/* Staff along its own +Y, held at the origin: dark wooden shaft, gold
   fittings and a ring cradling a glowing crystal orb at the top. */
function buildStaff(colour) {
  const s = new THREE.Group();
  s.name = "staff";
  const wood = new THREE.MeshPhysicalMaterial({ color: "#3e2614", roughness: 0.45, clearcoat: 0.5 });
  const gold = new THREE.MeshStandardMaterial({ color: "#d8b25a", metalness: 1, roughness: 0.25 });
  const shaft = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 1.24, 16), wood));
  shaft.position.y = -0.01;
  s.add(shaft);
  const foot = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.06, 16), gold));
  foot.rotation.x = Math.PI;
  foot.position.y = -0.65;
  s.add(foot);
  for (const y of [0.2, 0.56]) {
    const band = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.006, 8, 20), gold));
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    s.add(band);
  }
  const collar = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.05, 16), gold));
  collar.position.y = 0.62;
  s.add(collar);
  /* Two crossed rings make a cage around the orb. */
  for (const r of [0, Math.PI / 2]) {
    const ring = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.008, 10, 36), gold));
    ring.rotation.y = r;
    ring.position.y = 0.72;
    s.add(ring);
  }
  const tip = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 8), gold));
  tip.position.y = 0.8;
  s.add(tip);
  const light = MAGIC[colour], cut = new THREE.IcosahedronGeometry(0.058, 1);
  /* A glowing cut crystal, lit from inside. (Not refracting glass: that made
     every board with a queen draw the whole scene twice.) */
  const orb = new THREE.Mesh(cut, new THREE.MeshPhysicalMaterial({ color: light.orb, emissive: light.glow, emissiveIntensity: 0.75, roughness: 0.05, clearcoat: 1, flatShading: true }));
  orb.name = "orb";
  orb.position.y = 0.72;
  s.add(orb);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 16), new HaloMaterial({ color: light.glow, opacity: 0.2 }));
  halo.name = "halo";
  halo.position.y = 0.72;
  s.add(halo);
  return s;
}

export function buildQueen(colour = "white") {
  const mats = makeMats(colour);
  const queen = new THREE.Group();
  queen.name = "queen_" + colour;
  const body = new THREE.Group();
  body.name = "body";
  queen.add(body);

  body.add(shadowed(new THREE.Mesh(turnedGeometry(BODY_PROFILE), mats.wood)));
  const felt = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.475, 0.475, 0.03, 64), mats.felt));
  felt.position.y = 0.015;
  body.add(felt);

  const head = new THREE.Group();
  head.name = "head";
  head.position.y = HEAD_Y;
  const bowl = shadowed(new THREE.Mesh(turnedGeometry(HEAD_PROFILE), mats.wood));
  bowl.rotation.y = Math.PI;
  head.add(bowl);
  /* Crown points around the rim. */
  const point = new THREE.ConeGeometry(0.026, 0.07, 12);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const p = shadowed(new THREE.Mesh(point, mats.wood));
    p.position.set(Math.sin(a) * 0.232, 0.47, Math.cos(a) * 0.232);
    head.add(p);
  }
  const finialMat = new THREE.MeshPhysicalMaterial({ color: FINIAL[colour].base, roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  const finial = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.065, 32, 20), finialMat));
  finial.position.y = 0.58;
  head.add(finial);
  for (const s of [-1, 1]) {
    const th = s * 0.36, ey = 0.2;
    const dir = new THREE.Vector3(Math.sin(th), 0.15, Math.cos(th)).normalize();
    const eye = new THREE.Group();
    eye.name = s < 0 ? "eyeR" : "eyeL";
    eye.position.set(Math.sin(th) * 0.176, ey, Math.cos(th) * 0.176);
    eye.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    makeEye(eye, mats);
    head.add(eye);
  }
  body.add(head);

  const R = buildArm("R", mats, ARM), L = buildArm("L", mats, ARM);
  body.add(R.shoulder, L.shoulder);
  const P = POSES.rest;
  R.shoulder.rotation.set(...P.shoulderR);
  L.shoulder.rotation.set(...P.shoulderL);
  R.elbow.rotation.set(P.elbowR, 0, 0);
  L.elbow.rotation.set(P.elbowL, 0, 0);
  queen.updateMatrixWorld(true);
  holdAt(queen, R.hand, buildStaff(colour), R.hand.getWorldPosition(new THREE.Vector3()), itemQuat(REST_STAFF));
  return queen;
}

/* ---------- Animation ---------- */

const qOf = (e) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...e)).toArray();
const qTrack = (node, times, eulers) =>
  new THREE.QuaternionKeyframeTrack(node + ".quaternion", times, eulers.flatMap(qOf));
const rawQTrack = (node, times, quats) =>
  new THREE.QuaternionKeyframeTrack(node + ".quaternion", times, quats.flat());
const vTrack = (node, prop, times, vals) =>
  new THREE.VectorKeyframeTrack(node + "." + prop, times, vals.flat());
const nTrack = (path, times, vals) => new THREE.NumberKeyframeTrack(path, times, vals);
const add = (a, b) => a.map((v, i) => v + b[i]);

/* Key moments, in seconds. The lightning and puffs are effects that run
   alongside the clip at these times (see attacks.js). */
export const SPELL = { raise: 0.5, point: 0.75, zapStart: 0.8, zapEnd: 1.35, enemyPoof: 1.35, vanish: 1.5, appear: 1.8, end: 2.5 };

export function queenClips([dx, dz] = [-2.4, 2.4]) {
  const P = POSES, S = SPELL;
  const yaw = Math.atan2(dx, dz);
  const blink = [[1, 1, 1], [1, 1, 1], [1, 0.08, 1], [1, 1, 1], [1, 1, 1]];
  const bt = [0, 2.2, 2.29, 2.38, 3.2];
  const idle = new THREE.AnimationClip("idle", 3.2, [
    vTrack("body", "scale", [0, 1.6, 3.2], [[1, 1, 1], [1.01, 0.988, 1.01], [1, 1, 1]]),
    qTrack("shoulderR", [0, 1.6, 3.2], [P.rest.shoulderR, add(P.rest.shoulderR, [0.03, 0, 0.02]), P.rest.shoulderR]),
    qTrack("shoulderL", [0, 1.6, 3.2], [P.rest.shoulderL, add(P.rest.shoulderL, [0.05, 0, -0.03]), P.rest.shoulderL]),
    qTrack("head", [0, 1.6, 3.2], [[0, 0, 0], [0.02, 0, 0.025], [0, 0, 0]]),
    nTrack("orb.material.emissiveIntensity", [0, 1.6, 3.2], [0.6, 1.0, 0.6]),
    nTrack("halo.material.opacity", [0, 1.6, 3.2], [0.12, 0.2, 0.12]),
    vTrack("eyeR", "scale", bt, blink),
    vTrack("eyeL", "scale", bt, blink),
  ]);

  /* She turns to the target, raises the staff while the orb charges, points
     it through the zap, then blinks out and reappears on the target square. */
  const t = [0, 0.2, S.raise, S.point, S.zapEnd, S.vanish, S.vanish + 0.1, S.vanish + 0.15, S.appear - 0.01, S.appear, S.appear + 0.12, S.appear + 0.25, S.end];
  const here = [0, 0, 0], there = [dx, 0, dz];
  const pos = [here, here, here, here, here, here, here, here, there, there, there, there, there];
  const rot = [[0, 0, 0], [0, yaw, 0], [-0.06, yaw, 0], [0.08, yaw, 0], [0.08, yaw, 0], [0, yaw, 0], [0, yaw, 0], [0, yaw, 0], [0, yaw, 0], [0, yaw, 0], [0, yaw, 0], [0, yaw, 0], [0, yaw, 0]];
  const tiny = [0.001, 0.001, 0.001];
  const scl = [[1, 1, 1], [1, 1, 1], [0.97, 1.05, 0.97], [1.02, 0.97, 1.02], [1.02, 0.97, 1.02], [1.1, 0.85, 1.1], [0.4, 1.6, 0.4], tiny, tiny, tiny, [0.7, 1.35, 0.7], [1.06, 0.95, 1.06], [1, 1, 1]];

  const kt = [0, 0.2, S.raise, S.point, S.zapEnd, S.vanish, S.appear, S.end];
  const K = ["rest", "rest", "raise", "point", "point", "rest", "rest", "rest"];
  const arms = [
    qTrack("shoulderR", kt, K.map((k) => P[k].shoulderR)),
    qTrack("elbowR", kt, K.map((k) => [P[k].elbowR, 0, 0])),
    rawQTrack("handR", kt, K.map((k) => P[k].wrist)),
    qTrack("shoulderL", kt, K.map((k) => P[k].shoulderL)),
    qTrack("elbowL", kt, K.map((k) => [P[k].elbowL, 0, 0])),
  ];
  const ot = [0, 0.2, S.raise, S.point, S.zapStart, S.zapEnd, S.zapEnd + 0.3, S.end];
  const orb = [
    nTrack("orb.material.emissiveIntensity", ot, [0.6, 0.6, 3.0, 4.5, 6.0, 5.0, 0.8, 0.6]),
    nTrack("halo.material.opacity", ot, [0.12, 0.12, 0.45, 0.6, 0.75, 0.6, 0.15, 0.12]),
    vTrack("halo", "scale", ot, [[1, 1, 1], [1, 1, 1], [1.5, 1.5, 1.5], [1.8, 1.8, 1.8], [2.2, 2.2, 2.2], [1.9, 1.9, 1.9], [1, 1, 1], [1, 1, 1]]),
  ];

  const attack = new THREE.AnimationClip("attack", S.end, [
    vTrack("body", "position", t, pos),
    qTrack("body", t, rot),
    vTrack("body", "scale", t, scl),
    ...arms,
    ...orb,
  ]);

  const rt = [0, 0.15, 0.4, 0.62, 0.75];
  const ret = new THREE.AnimationClip("return", 0.75, [
    vTrack("body", "position", rt, [[dx, 0, dz], [dx, 0, dz], [dx / 2, 0.3, dz / 2], [0, 0, 0], [0, 0, 0]]),
    qTrack("body", rt, [[0, yaw, 0], [0, yaw + Math.PI, 0], [0, yaw + Math.PI, 0], [0, Math.PI * 2, 0], [0, 0, 0]]),
    vTrack("body", "scale", rt, [[1, 1, 1], [1.05, 0.92, 1.05], [0.96, 1.06, 0.96], [1.06, 0.92, 1.06], [1, 1, 1]]),
  ]);
  return { idle, attack, return: ret };
}

/* The target: jolting and shaking while the lightning holds it, then gone
   in the puff; back for the preview after the queen hops home. */
export function zappedClip() {
  const S = SPELL;
  const t = [0, S.zapStart - 0.01];
  const pos = [[0, 0, 0], [0, 0, 0]], rot = [[0, 0, 0], [0, 0, 0]], scl = [[1, 1, 1], [1, 1, 1]];
  for (let i = 0; i <= 10; i++) {
    t.push(S.zapStart + ((S.zapEnd - S.zapStart) * i) / 10);
    const s = i % 2 ? 1 : -1;
    pos.push([s * 0.02, 0.03 + (i % 3) * 0.015, 0]);
    rot.push([-0.12 + s * 0.04, 0, s * 0.08]);
    scl.push(i % 2 ? [1.04, 0.97, 1.04] : [0.97, 1.04, 0.97]);
  }
  const len = S.end + 0.75;
  t.push(S.enemyPoof + 0.08, len - 0.15, len);
  pos.push([0, 0.1, 0], [0, 0, 0], [0, 0, 0]);
  rot.push([0, 0, 0], [0, 0, 0], [0, 0, 0]);
  scl.push([0.001, 0.001, 0.001], [0.001, 0.001, 0.001], [1, 1, 1]);
  return new THREE.AnimationClip("zapped", len, [
    vTrack("body", "position", t, pos),
    qTrack("body", t, rot),
    vTrack("body", "scale", t, scl),
  ]);
}
