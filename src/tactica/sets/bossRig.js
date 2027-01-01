/* How the four bosses move. They are modelled in one style in Blender
   (scripts/tactica-bosses/, which writes public/tactica/bosses/<id>.glb),
   each with a skeleton and no recorded animations: they reach for squares
   that change every move, so they are posed here, every frame.

   Everything that moves goes through a spring rather than straight to where
   it is wanted, so a body gathers speed, overshoots a little and settles,
   and one movement runs into the next instead of stopping dead.

   bossRig(ts, id, parent, look) returns at once; `rig.ready` turns true when
   the model is in. Until then (or if it never loads) every call does
   nothing, so the battle never waits on it. Each frame a boss calls
   begin(dt), poses his bones, and that's all. */
import * as THREE from "three";
import { lighterShadow } from "../pieces/onePiece.js";
import { track, loadModel } from "./art.js";

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

/** Moves a value toward `goal` as a spring would. `rate` is how quick it is
 *  (about how many times a second it could swing), `damp` how soon it
 *  settles: 1 never overshoots, lower swings past. */
export class Spring {
  constructor(value = 0, rate = 2, damp = 0.7) { this.x = this.goal = value; this.v = 0; this.rate = rate; this.damp = damp; }
  step(dt) {
    const w = this.rate * Math.PI * 2, n = Math.max(1, Math.ceil(dt * Math.max(120, w * 3)));
    for (let i = 0, h = dt / n; i < n; i++) { this.v += ((this.goal - this.x) * w * w - 2 * this.damp * w * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
}
/** The same for a point. */
export class Spring3 {
  constructor(value = V(), rate = 2, damp = 0.7) { this.x = value.clone(); this.goal = value.clone(); this.v = V(); this.rate = rate; this.damp = damp; }
  step(dt) {
    const w = this.rate * Math.PI * 2, n = Math.max(1, Math.ceil(dt * Math.max(120, w * 3))), h = dt / n;
    for (let i = 0; i < n; i++) for (const k of ["x", "y", "z"]) {
      this.v[k] += ((this.goal[k] - this.x[k]) * w * w - 2 * this.damp * w * this.v[k]) * h;
      this.x[k] += this.v[k] * h;
    }
    return this.x;
  }
}

/* One paint for all four: the baked map holds glow, roughness and metal, a
   little of their own light keeps the paint true in a dark world, a rim of
   the world's light picks them out from the sky behind, and `burn`
   (0 to 1) eats them away in embers. */
function bossPaint(src, { rim, rimStrength, glow, fill }, shared = null) {
  const m = new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap, roughness: 1, metalness: 1 });
  m.normalScale.copy(src.normalScale);
  for (const k of ["map", "normalMap", "roughnessMap"]) if (m[k]) m[k].anisotropy = 4;
  const u = shared ?? { bossGlow: { value: glow }, bossFill: { value: fill }, bossRim: { value: new THREE.Color(rim).multiplyScalar(rimStrength) }, bossBurn: { value: 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
uniform float bossGlow; uniform float bossFill; uniform vec3 bossRim; uniform float bossBurn;
float bossHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bossNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(bossHash(i), bossHash(i + vec2(1, 0)), f.x), mix(bossHash(i + vec2(0, 1)), bossHash(i + vec2(1, 1)), f.x), f.y); }`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
#ifdef USE_ROUGHNESSMAP
totalEmissiveRadiance += diffuseColor.rgb * texture2D(roughnessMap, vRoughnessMapUv).r * bossGlow;
#endif
totalEmissiveRadiance += diffuseColor.rgb * bossFill;
float bossEdge = pow(1. - saturate(dot(normalize(vViewPosition), normal)), 3.);
totalEmissiveRadiance += bossRim * bossEdge * (.45 + .55 * normal.y);
if (bossBurn > 0.) {
  float n = bossNoise(vMapUv * 34.) * .65 + bossNoise(vMapUv * 90.) * .35, left = n - bossBurn * 1.08;
  if (left < 0.) discard;
  totalEmissiveRadiance += vec3(1., .30, .05) * 2. * smoothstep(.09, 0., left);
}`);
  };
  m.customProgramCacheKey = () => "boss";
  m.uniformsOf = u;
  /* The see-through copy (scene.js) keeps the same look. */
  m.clone = () => bossPaint(src, { rim, rimStrength, glow, fill }, u);
  return m;
}

/* The turn that lays the frame (along, beside) of the resting pose onto
   the same frame as wanted. `into` gets rest-to-wanted. */
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _a = V(), _b = V(), _c = V(), _qa = Q(), _qb = Q();
function frame(m, along, side) {
  _a.copy(along).normalize();
  _c.crossVectors(_a, side);
  if (_c.lengthSq() < 1e-8) _c.crossVectors(_a, Math.abs(_a.y) < 0.9 ? Y : X);
  _c.normalize();
  _b.crossVectors(_c, _a);
  return m.makeBasis(_a, _b, _c);
}
function relate(into, along0, side0, along, side) {
  _qa.setFromRotationMatrix(frame(_m1, along0, side0));
  _qb.setFromRotationMatrix(frame(_m2, along, side));
  return into.copy(_qb).multiply(_qa.invert());
}

export function bossRig(ts, id, parent, { rim = "#ffffff", rimStrength = 1, glow = 1.6, fill = 0.25 } = {}) {
  const group = new THREE.Group();
  parent.add(group);
  const bones = new Map();
  const rig = { group, ready: false, material: null, bones };

  track(loadModel(`/tactica/bosses/${id}.glb`)).then((gltf) => {
    group.add(gltf.scene);
    group.updateWorldMatrix(true, true);
    const inv = group.matrixWorld.clone().invert(), m = new THREE.Matrix4(), s = V();
    gltf.scene.traverse((o) => {
      if (o.isBone) {
        const r = { o, pos: o.position.clone(), quat: o.quaternion.clone(), at: V(), turn: Q(), up: Q() };
        m.multiplyMatrices(inv, o.matrixWorld).decompose(r.at, r.turn, s);
        m.multiplyMatrices(inv, o.parent.matrixWorld).decompose(V(), r.up, s);
        bones.set(o.name, r);
      }
      if (o.isMesh) {
        rig.material ??= bossPaint(o.material, { rim, rimStrength, glow, fill });
        o.material = rig.material;
        o.castShadow = true;
        lighterShadow(o);
        o.frustumCulled = false;
        /* Its see-through copy (scene.js) still hides its own far side, so a
           faded boss reads as one shape and not an x-ray. */
        const ghost = rig.material.clone();
        ghost.transparent = true;
        ghost.userData.baseOpacity = 1;
        o.userData.seeMat = [ghost];
        /* How big he is, for the same: his points are packed, so measuring
           them would say nothing. */
        o.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.3, 0.4), 2.6);
        o.userData.seeVersion = o.geometry.attributes.position.version;
        rig.mesh = o;
      }
    });
    rig.ready = true;
    ts.bringIn?.(gltf.scene);
    ts.wake?.();
  }).catch(() => {});

  const _p = V(), _q = Q(), _w = Q(), _d = V(), _e = V(), _t = V(), _n = V(), _u = V(), _eu = new THREE.Euler(), _s = V(), _mat = new THREE.Matrix4(), _inv = new THREE.Matrix4();

  /** Somewhere between the board and whoever is playing: what a boss with
   *  nothing to do glares at. `aside` drifts it left and right. */
  rig.viewer = (out, aside = 0, amount = 0.6) => out.set(aside, 0.8, 3).lerp(ts.camera?.position ?? out, amount);
  /** Every bone back to rest, to be posed afresh. */
  rig.begin = () => { for (const r of bones.values()) { r.o.position.copy(r.pos); r.o.quaternion.copy(r.quat); r.o.scale.setScalar(1); } };
  /** Turns a bone about the model's own axes (x: nod, y: look aside, z: tilt). */
  rig.turn = (name, x = 0, y = 0, z = 0) => {
    const r = bones.get(name);
    if (!r) return;
    _q.setFromEuler(_eu.set(x, y, z, "YXZ"));
    r.o.quaternion.premultiply(_w.copy(r.up).invert().multiply(_q).multiply(r.up));
  };
  /** Shifts a bone, in the model's own units and axes. */
  rig.shift = (name, x, y, z) => { const r = bones.get(name); if (r) r.o.position.add(_p.set(x, y, z).applyQuaternion(_q.copy(r.up).invert())); };
  rig.size = (name, k) => { const r = bones.get(name); if (r) r.o.scale.setScalar(k); };
  /** Where a spot on the resting model is now, carried by `name`, in the world. */
  rig.point = (name, spot, out = V()) => {
    const r = bones.get(name);
    if (!r) return group.localToWorld(out.copy(spot));
    r.o.updateWorldMatrix(true, false);
    return out.copy(spot).sub(r.at).applyQuaternion(_q.copy(r.turn).invert()).applyMatrix4(r.o.matrixWorld);
  };
  const setWorldTurn = (r, q) => { r.o.parent.getWorldQuaternion(_w); r.o.quaternion.copy(_w.invert().multiply(q)); };
  /** Lays a bone so that `along0` (a direction on the resting model) points
   *  along `along`, with `side0` kept toward `side`. */
  rig.lay = (name, along0, side0, along, side, amount = 1) => {
    const r = bones.get(name);
    if (!r) return;
    r.o.updateWorldMatrix(true, false);
    const want = relate(new THREE.Quaternion(), along0, side0, along, side).multiply(r.turn);
    if (amount < 1) { r.o.getWorldQuaternion(_q); want.slerpQuaternions(_q, want, amount); }
    setWorldTurn(r, want);
  };
  /** Turns a bone's front toward a point, by `amount`, and no further than `most`. */
  rig.look = (name, target, amount = 1, most = 0.9, front = Z) => {
    const r = bones.get(name);
    if (!r) return;
    r.o.updateWorldMatrix(true, false);
    r.o.getWorldQuaternion(_w);
    _d.copy(front).applyQuaternion(_q.copy(r.turn).invert()).applyQuaternion(_w);
    _e.copy(target).sub(_p.setFromMatrixPosition(r.o.matrixWorld)).normalize();
    const angle = _d.angleTo(_e) || 1e-6, k = Math.min(amount, most / angle);
    _q.setFromUnitVectors(_d, _e);
    const part = Q().slerp(_q, k).multiply(_w);
    setWorldTurn(r, part);
  };
  /** Bends an arm (shoulder, elbow, wrist bones) so its wrist is at `target`,
   *  the elbow toward `pole`. Past its length it stretches, to `most` times. */
  rig.arm = (names, target, pole, most = 1.12) => {
    const [S, E, W] = names.map((n) => bones.get(n));
    if (!S || !E || !W) return;
    S.o.parent.updateWorldMatrix(true, false);
    const scale = S.o.parent.getWorldScale(_s).x;
    const s = _t.copy(S.o.position).applyMatrix4(S.o.parent.matrixWorld);
    let l1 = E.at.distanceTo(S.at) * scale, l2 = W.at.distanceTo(E.at) * scale;
    _d.copy(target).sub(s);
    const far = Math.max(1e-3, _d.length()), k = Math.min(most, Math.max(1, far / ((l1 + l2) * 0.985)));
    l1 *= k; l2 *= k;
    const d = Math.min((l1 + l2) * 0.999, Math.max(far, Math.abs(l1 - l2) * 1.05));
    _d.normalize();
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    _u.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
    const elbow = _e.copy(_d).multiplyScalar(a).addScaledVector(_u, h);        // from the shoulder
    const hand = _p.copy(_d).multiplyScalar(d);
    _n.copy(_u);                                                                 // the side the elbow sticks out
    const up0 = V().subVectors(E.at, S.at), fo0 = V().subVectors(W.at, E.at), all0 = V().subVectors(W.at, S.at).normalize();
    const out0 = up0.clone().addScaledVector(all0, -up0.dot(all0));
    const q1 = relate(Q(), up0, out0, elbow, _n).multiply(S.turn), q2 = relate(Q(), fo0, out0, V().subVectors(hand, elbow), _n).multiply(E.turn);
    setWorldTurn(S, q1);
    E.o.quaternion.copy(q1.invert().multiply(q2));
    if (k > 1) { E.o.position.multiplyScalar(k); W.o.position.multiplyScalar(k); }
  };
  /** Lays bones in a row along a curve (world points), each drawn out to
   *  meet the next: `at(u, out)`. For limbs that have no joints. The bones
   *  must share one parent. */
  rig.rope = (names, at, along0, scale = 1, thin = 1) => {
    const n = names.length, p0 = V(), p1 = V(), dir = V(), q = Q();
    for (let i = 0; i < n; i++) {
      const r = bones.get(names[i]);
      if (!r) return;
      at(i / n, p0); at((i + 1) / n, p1);
      dir.subVectors(p1, p0);
      const next = bones.get(names[i + 1]) ?? bones.get(names[i - 1]), rest = next.at.distanceTo(r.at) * scale;
      relate(q, along0, Y, dir, Y).multiply(r.turn);
      if (i === 0) { r.o.parent.updateWorldMatrix(true, false); _inv.copy(r.o.parent.matrixWorld).invert(); }
      /* A bone's own length runs along its y. */
      _mat.compose(p0, q, _s.set(scale * thin, scale * (dir.length() / rest), scale * thin)).premultiply(_inv);
      _mat.decompose(r.o.position, r.o.quaternion, r.o.scale);
    }
  };
  /** Puts one bone at a spot in the world, laid as `lay` does. */
  rig.place = (name, spot, along0, side0, along, side, scale = 1) => {
    const r = bones.get(name);
    if (!r) return;
    r.o.parent.updateWorldMatrix(true, false);
    const q = relate(Q(), along0, side0, along, side).multiply(r.turn);
    _mat.compose(spot, q, _s.setScalar(scale));
    _inv.copy(r.o.parent.matrixWorld).invert().multiply(_mat).decompose(r.o.position, r.o.quaternion, r.o.scale);
  };
  rig.setBurn = (k) => { if (rig.material) rig.material.uniformsOf.bossBurn.value = k; };
  rig.setGlow = (k) => { if (rig.material) rig.material.uniformsOf.bossGlow.value = glow * k; };
  rig.dispose = () => { group.removeFromParent(); };
  return rig;
}

/** The face every boss has: eyes that follow something, lids that blink and
 *  narrow, a jaw with weight. Returns { look, wide, open, update(dt) }. */
export function bossFace(rig, { jaw = 0.5, shut = 0, blink = 1.25, most = 0.42 } = {}) {
  const look = new Spring3(new THREE.Vector3(0, 0, 3), 2.2, 0.75);
  const open = new Spring(0.15, 3.2, 0.5), wide = new Spring(0, 4, 0.6);
  let next = 2, shutting = 0, dart = 0;
  const off = V(), eyeAt = V();
  return {
    look, open, wide,
    blink() { shutting = 1; },
    update(dt, t) {
      look.step(dt); open.step(dt); wide.step(dt);
      next -= dt; dart -= dt;
      if (next < 0) { shutting = 1; next = 1.8 + Math.random() * 3.4; }
      if (dart < 0) { off.set((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 0.6, 0); dart = 0.5 + Math.random() * 1.4; }
      shutting = Math.max(0, shutting - dt * 6.5);
      const lid = Math.sin(shutting * Math.PI) * blink - wide.x * 0.42;
      rig.turn("jaw", shut + open.x * jaw + Math.sin(t * 2.1) * 0.012);
      eyeAt.copy(look.x).add(off);
      for (const s of ["L", "R"]) { rig.look("eye" + s, eyeAt, 1, most); rig.turn("lid" + s, lid); }
    },
  };
}

export { X, Y, Z };
