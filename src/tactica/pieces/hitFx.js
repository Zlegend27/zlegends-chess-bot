/* Everything that flies when a character is hit: chips of its own wood, dust,
   metal sparks, flashes, rings on the board, and the light a swinging weapon
   leaves behind. One style for every attack.

   It is all drawn in two goes, however much is in the air: the chips (one
   small shape, many copies), and one mesh whose triangles are written afresh
   each frame for everything made of light or dust. Both are always in the
   scene, empty, so a capture builds no shapes and no shaders (building
   either mid-game stalls a phone). */
import * as THREE from "three";

const MAX_CHIPS = 72, MAX_POINTS = 3600;
const rand = (a, b) => a + Math.random() * (b - a);

/* What each side breaks into: its wood, the paler inside of it, and a little
   of its rings' colour. */
const CHIPS = {
  white: ["#e6bd85", "#d3a063", "#f6e2bd", "#e6bd85", "#2563dc"],
  black: ["#4a2b1a", "#6b4026", "#b07e50", "#4a2b1a", "#d3242f"],
};
const DUST = { white: "#e2cba6", black: "#b89b7e" };

/* How a triangle's inside is painted (the third number of `shape`). */
const LINE = 0, TRAIL = 1, STAR = 2, PUFF = 3;
const VERTEX = `attribute vec4 paint; attribute vec3 shape; varying vec4 vPaint; varying vec3 vShape;
  void main() { vPaint = paint; vShape = shape; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
/* Light is added to the picture and dust covers it: with the colour already
   multiplied by how much it covers, one blend does both. */
const FRAGMENT = `varying vec4 vPaint; varying vec3 vShape;
  void main() {
    float u = vShape.x, v = vShape.y, kind = vShape.z; vec3 c = vPaint.rgb; float cover = vPaint.a;
    if (kind < 0.5) {
      float g = max(0.0, 1.0 - abs(u));
      c = c * g * g + vec3(v) * smoothstep(0.62, 0.95, g);
      cover *= smoothstep(0.0, 0.7, g);
    } else if (kind < 1.5) {
      float e = u * 0.5 + 0.5;
      c = c * e * e + c * v * smoothstep(0.7, 0.93, e);
      c *= 1.0 - smoothstep(0.95, 1.0, e);
    } else if (kind < 2.5) {
      float s = max(0.0, 1.0 - length(vShape.xy));
      float rays = pow(max(0.0, 1.0 - abs(u * v) * 26.0), 3.0) * s;
      c = c * (s * s * s * 1.4 + rays * 1.3) + vec3(smoothstep(0.72, 0.95, s) + rays * s * 0.8) * max(c.r, max(c.g, c.b));
    } else {
      float seed = (kind - 3.0) * 40.0, a = atan(v, u), r = length(vShape.xy);
      r *= 1.0 + 0.1 * sin(a * 3.0 + seed) + 0.07 * sin(a * 5.0 - seed * 1.7);
      float body = 1.0 - smoothstep(0.45, 0.95, r);
      cover *= body;
      c *= cover * (0.78 + 0.34 * v - 0.12 * r);
    }
    gl_FragColor = vec4(c, cover);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

let chipShape = null, chipPaint = null, lightPaint = null;
/* Kept for good: a material thrown away takes its shader with it. */
function materials() {
  if (lightPaint) return;
  lightPaint = new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  chipPaint = new THREE.MeshStandardMaterial({ roughness: 0.7, flatShading: true });
}
/** A splinter: six corners, none of them quite where they should be. */
function splinter() {
  const corner = { "1,0,0": [0.42, 0.2, 0.06], "-1,0,0": [-0.3, -0.25, 0.12], "0,1,0": [0.1, 1, 0.04], "0,-1,0": [-0.16, -0.8, -0.06], "0,0,1": [0.06, 0.28, 0.28], "0,0,-1": [-0.04, -0.12, -0.22] };
  const g = new THREE.OctahedronGeometry(1, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...corner[[p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v) + 0).join()]);
  return g;
}

const colours = new Map();
const colour = (c) => { if (!colours.has(c)) colours.set(c, new THREE.Color(c)); return colours.get(c); };
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const right = new THREE.Vector3(), up = new THREE.Vector3();
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), SIZE = new THREE.Vector3();

export class HitFx {
  constructor(scene, camera) {
    materials();
    this.camera = camera;
    this.live = [];
    this.chips = [];
    this.count = 0;
    const g = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.paint = new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.shape = new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", this.position).setAttribute("paint", this.paint).setAttribute("shape", this.shape);
    /* Four points to a piece, two triangles. */
    const index = new Uint16Array((MAX_POINTS / 4) * 6);
    for (let i = 0; i < MAX_POINTS / 4; i++) index.set([0, 1, 2, 0, 2, 3].map((k) => k + i * 4), i * 6);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.setDrawRange(0, 0);
    this.light = new THREE.Mesh(g, lightPaint);
    this.light.renderOrder = 8;
    chipShape ??= splinter();
    this.wood = new THREE.InstancedMesh(chipShape, chipPaint, MAX_CHIPS);
    this.wood.setColorAt(0, colour("#ffffff"));
    this.wood.count = 0;
    this.wood.receiveShadow = true;
    for (const o of [this.light, this.wood]) { o.frustumCulled = false; scene.add(o); }
  }

  /** Anything still in the air? */
  get busy() { return this.live.length > 0 || this.chips.length > 0; }

  /** Runs `fn` with one of each in the scene, too small to see, so their
   *  shaders are drawn with once before a capture needs them. */
  warm(fn) {
    this.count = 0;
    this.quad(v1.set(0, 0, 0), v1, v1, v1, colour("#000000"), 0, LINE, 0);
    this.upload();
    const n = this.wood.count;
    if (!n) { this.wood.setMatrixAt(0, M.makeScale(0, 0, 0)); this.wood.count = 1; }
    try { fn(); } finally { this.wood.count = n; this.light.geometry.setDrawRange(0, 0); }
  }

  /** Starts a frame: moves on what is in the air and draws it. Whatever else
   *  is drawn before `end` shows for this frame only. */
  begin(dt) {
    this.count = 0;
    right.setFromMatrixColumn(this.camera.matrixWorld, 0);
    up.setFromMatrixColumn(this.camera.matrixWorld, 1);
    if (!this.busy) return;
    this.live = this.live.filter((e) => { e.t += dt; if (e.t < 0) return true; if (e.t >= e.life) return false; e.draw(e.t / e.life, dt); return true; });
    this.chips = this.chips.filter((c) => (c.t += dt) < c.life);
    this.chips.forEach((c, i) => {
      if (c.t > 0) {
        c.vel.y -= 11 * dt;
        c.at.addScaledVector(c.vel, dt);
        if (c.at.y < 0.03 && c.vel.y < 0) { c.at.y = 0.03; c.vel.set(c.vel.x * 0.55, c.vel.y * -0.38, c.vel.z * 0.55); c.spin *= 0.5; }
        c.turn += c.spin * dt;
      }
      const s = c.t < 0 ? 0 : c.size * Math.min(1, (c.life - c.t) / 0.16);
      this.wood.setMatrixAt(i, M.compose(c.at, Q.setFromAxisAngle(c.axis, c.turn), SIZE.setScalar(Math.max(s, 1e-4))));
      this.wood.setColorAt(i, c.colour);
    });
    this.wood.instanceMatrix.needsUpdate = this.wood.instanceColor.needsUpdate = true;
  }
  end() {
    this.wood.count = this.chips.length;
    this.upload();
  }
  upload() {
    const n = this.count;
    this.light.geometry.setDrawRange(0, (n / 4) * 6);
    if (n) for (const a of [this.position, this.paint, this.shape]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }

  /* ---- Drawing, for this frame ---- */

  /** One four-cornered piece. `a` and `d` are on its left edge. */
  quad(a, b, c, d, col, cover, kind, v = 1, alphaA = 1, alphaB = 1) {
    const i = this.count;
    if (i + 4 > MAX_POINTS) return;
    this.count += 4;
    const face = kind >= STAR;
    [a, b, c, d].forEach((p, k) => {
      const u = k === 0 || k === 3 ? -1 : 1, fade = k < 2 ? alphaA : alphaB;
      this.position.setXYZ(i + k, p.x, p.y, p.z);
      this.paint.setXYZW(i + k, col.r * fade, col.g * fade, col.b * fade, cover * fade);
      this.shape.setXYZ(i + k, u, face ? (k < 2 ? -1 : 1) : v * fade, kind);
    });
  }
  /** A flat picture facing the camera. */
  card(at, size, col, cover, kind, turn = 0) {
    const c = Math.cos(turn) * size, s = Math.sin(turn) * size;
    v1.copy(right).multiplyScalar(c).addScaledVector(up, s);
    v2.copy(right).multiplyScalar(-s).addScaledVector(up, c);
    this.quad(
      a1.copy(at).sub(v1).sub(v2), a2.copy(at).add(v1).sub(v2), a3.copy(at).add(v1).add(v2), a4.copy(at).sub(v1).add(v2),
      col, cover, kind,
    );
  }
  /** A line of light through `points`, turned to the camera. `width(k)` and
   *  `alpha(k)` go from 0 at its start to 1 at its end; `hot` is how white
   *  its middle is; `cover` above 0 darkens what is behind it. */
  line(points, width, alpha, col, hot = 1, cover = 0) {
    let had = false;
    const n = points.length - 1;
    for (let i = 0; i <= n; i++) {
      const p = points[i], k = i / n;
      v3.copy(points[Math.min(n, i + 1)]).sub(points[Math.max(0, i - 1)]);
      v4.copy(this.camera.position).sub(p);
      v3.cross(v4).normalize().multiplyScalar(width(k));
      b1.copy(p).sub(v3); b2.copy(p).add(v3);
      if (had) this.quad(a1, a2, b2, b1, col, cover, LINE, hot, alpha((i - 1) / n), alpha(k));
      a1.copy(b1); a2.copy(b2); had = true;
    }
  }
  /** What a weapon leaves behind it: between its near end's path and its
   *  tip's, brightest along the tip. `alpha(i)` is for point i. */
  trail(near, tip, alpha, col, hot = 1) {
    for (let i = 1; i < tip.length; i++) {
      const a = alpha(i - 1), b = alpha(i);
      if (a > 0 || b > 0) this.quad(near[i - 1], tip[i - 1], tip[i], near[i], col, 0, TRAIL, hot, Math.max(0, a), Math.max(0, b));
    }
  }
  /** A ring lying on the board. */
  ring(at, radius, width, col, strength, cover = 0, hot = 0.6) {
    const N = 36;
    const corner = (out, a, r) => out.set(at.x + Math.cos(a) * r, 0.03, at.z + Math.sin(a) * r);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, b = ((i + 1) / N) * Math.PI * 2, inner = Math.max(0, radius - width);
      this.quad(corner(a1, a, inner), corner(a2, a, radius + width), corner(a3, b, radius + width), corner(a4, b, inner), col, cover, LINE, hot, strength, strength);
    }
  }

  /* ---- Things that stay in the air for a while ---- */

  add(life, draw, delay = 0) { this.live.push({ t: -delay, life, draw }); }

  /** A bright star where a blow lands. */
  flash(at, size, col = "#ffe2ab", life = 0.13) {
    const p = at.clone(), c = colour(col), turn = rand(-0.4, 0.4), paint = new THREE.Color();
    this.add(life, (k) => this.card(p, size * (0.55 + 0.45 * Math.sqrt(k)), paint.copy(c).multiplyScalar(2.2 * (1 - k) ** 1.4), 0, STAR, turn));
  }
  /** Bright streaks thrown off metal, mostly along `dir`. */
  sparks(at, { count = 14, col = "#ffc261", dir = null, speed = 4.5, spread = 1, rise = 0.6, life = 0.38 } = {}) {
    const c = colour(col);
    for (let i = 0; i < count; i++) {
      const vel = new THREE.Vector3().randomDirection().multiplyScalar(spread);
      if (dir) vel.add(dir);
      vel.y += rise;
      vel.normalize().multiplyScalar(speed * rand(0.45, 1.1));
      const p = at.clone(), ends = [new THREE.Vector3(), p], paint = new THREE.Color(), w = rand(0.012, 0.022);
      this.add(life * rand(0.6, 1.15), (k, dt) => {
        vel.y -= 9 * dt;
        vel.multiplyScalar(Math.exp(-2.2 * dt));
        p.addScaledVector(vel, dt);
        if (p.y < 0.03 && vel.y < 0) vel.y *= -0.4;
        ends[0].copy(p).addScaledVector(vel, -0.045);
        this.line(ends, (e) => w * (0.15 + 0.85 * e), (e) => e, paint.copy(c).multiplyScalar(2 * (1 - k * k)), 1.4 * (1 - k));
      });
    }
  }
  /** Balls of dust rolling out of `at`: along the board for a landing
   *  (`flat`), or up and out. */
  dust(at, { count = 7, col = DUST.white, size = 0.2, speed = 1.5, flat = false, dir = null, life = 0.55, thick = 0.72 } = {}) {
    const c = colour(col), start = rand(0, 6.28);
    for (let i = 0; i < count; i++) {
      const a = start + (i / count) * Math.PI * 2 + rand(-0.25, 0.25), s = size * rand(0.7, 1.25);
      const vel = new THREE.Vector3(Math.cos(a), flat ? rand(0.05, 0.3) : rand(0.1, 0.9), Math.sin(a)).multiplyScalar(speed * rand(0.6, 1.1));
      if (dir) vel.addScaledVector(dir, speed * 0.7);
      const p = at.clone().addScaledVector(vel, 0.06), kind = PUFF + rand(0, 0.9), paint = c.clone().multiplyScalar(rand(0.8, 1));
      this.add(life * rand(0.75, 1.15), (k, dt) => {
        vel.multiplyScalar(Math.exp(-4.5 * dt));
        p.addScaledVector(vel, dt);
        p.y += dt * 0.25;
        this.card(p, s * (0.55 + 0.75 * Math.sqrt(k)), paint, thick * (1 - k) ** 1.3 * Math.min(1, k * 12), kind);
      });
    }
  }
  /** Small lights drifting up and going out: magic, not metal. */
  motes(at, { count = 16, col = "#ffe08a", size = 0.09, reach = 0.5, rise = 0.9, tall = 1, life = 0.6 } = {}) {
    const c = colour(col);
    for (let i = 0; i < count; i++) {
      const a = rand(0, 6.28), r = reach * Math.sqrt(Math.random()), s = size * rand(0.6, 1.4), twinkle = rand(0, 6), paint = new THREE.Color();
      const p = new THREE.Vector3(at.x + Math.cos(a) * r, at.y + rand(0, tall), at.z + Math.sin(a) * r), out = rand(0.2, 0.7), up1 = rise * rand(0.5, 1.3);
      this.add(life * rand(0.6, 1.2), (k, dt) => {
        p.x += Math.cos(a) * out * dt; p.z += Math.sin(a) * out * dt; p.y += up1 * dt;
        this.card(p, s * (1 - k * 0.5), paint.copy(c).multiplyScalar(1.7 * (1 - k) * (0.75 + 0.25 * Math.sin(twinkle + k * 22))), 0, STAR);
      }, rand(0, 0.06));
    }
  }
  /** A ring running out over the board. */
  wave(at, { reach = 1.3, col = "#ffe2ab", life = 0.34, width = 0.16, strength = 1.1 } = {}) {
    const p = at.clone(), c = colour(col), paint = new THREE.Color();
    this.add(life, (k) => this.ring(p, 0.3 + reach * (1 - (1 - k) ** 2.4), width * (1 - k * 0.5), paint.copy(c).multiplyScalar(strength * (1 - k) ** 1.5), 1, 0, 0.5 * (1 - k)));
  }
  /** Cracks in the board under a heavy landing; they close again. */
  cracks(at, { reach = 0.72, life = 0.6 } = {}) {
    const dark = colour("#000000"), arms = [];
    const n = 8, start = rand(0, 6.28);
    const arm = (from, a, len) => {
      const pts = [from.clone()], p = from.clone();
      for (let i = 0; i < 4; i++) { a += rand(-0.5, 0.5); p.x += Math.cos(a) * len / 4; p.z += Math.sin(a) * len / 4; pts.push(p.clone()); }
      arms.push(pts);
      return pts;
    };
    const mid = at.clone().setY(0.022);
    for (let i = 0; i < n; i++) {
      const a = start + (i / n) * Math.PI * 2, pts = arm(mid, a, reach * rand(0.75, 1.2));
      if (i % 2) arm(pts[2], a + (Math.random() < 0.5 ? 0.8 : -0.8), reach * 0.4);
    }
    this.add(life, (k) => { for (const pts of arms) this.line(pts, (e) => 0.03 * (1 - e * 0.85), () => 1, dark, 0, 0.8 * Math.min(1, (1 - k) * 2.2)); });
  }
  /** What a side in a skin breaks into (skins.js), in place of its wood:
   *  { white: { chips, inside }, black: ... }. */
  wear(worn) { this.worn = worn; }

  /** Splinters of a character's own wood. `dir` is the way they mostly fly;
   *  `ring` throws them outwards all round, low, from under a landing. */
  splinters(at, side, { count = 14, dir = null, speed = 2.6, size = 0.085, ring = false, tall = 0.5, reach = 0.14, life = 0.72, delay = 0 } = {}) {
    const palette = this.worn?.[side]?.chips ?? CHIPS[side] ?? CHIPS.white, ringAt = palette.length - 1;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rand(-0.3, 0.3);
      const vel = new THREE.Vector3(Math.cos(a), ring ? rand(0.5, 1.2) : rand(0.4, 1.7), Math.sin(a)).multiplyScalar(speed * rand(0.45, 1));
      if (dir) vel.addScaledVector(dir, speed * rand(0.5, 1.1));
      this.chips.push({
        at: new THREE.Vector3(at.x + Math.cos(a) * reach, at.y + (ring ? 0.05 : rand(-tall / 2, tall / 2)), at.z + Math.sin(a) * reach),
        vel, axis: new THREE.Vector3().randomDirection(), turn: rand(0, 6), spin: rand(8, 22) * (Math.random() < 0.5 ? -1 : 1),
        size: size * rand(0.6, 1.25) * (i % palette.length === ringAt ? 0.7 : 1), colour: colour(palette[i % palette.length]), t: -delay, life: life * rand(0.7, 1.1),
      });
    }
    if (this.chips.length > MAX_CHIPS) this.chips.splice(0, this.chips.length - MAX_CHIPS);
  }

  /** A character goes to pieces: its wood flies and a breath of dust is left.
   *  Every capture ends with this. */
  shatter(at, side, { dir = null, power = 1, count = 22, dust = 6 } = {}) {
    this.splinters(at, side, { count, dir, speed: 2.7 * power, tall: 0.7, reach: 0.18, size: 0.105 });
    this.dust(at, { count: dust, col: DUST[side], size: 0.25 * power, speed: 1.5, dir });
  }
  /** A landing: dust rolls out along the board. */
  thump(at, side, power = 1) {
    this.dust(v1.copy(at).setY(0.12), { count: 9, col: DUST[side], size: 0.19 * power, speed: 2.6 * power, flat: true });
  }
}
const a1 = new THREE.Vector3(), a2 = new THREE.Vector3(), a3 = new THREE.Vector3(), a4 = new THREE.Vector3(), b1 = new THREE.Vector3(), b2 = new THREE.Vector3();
