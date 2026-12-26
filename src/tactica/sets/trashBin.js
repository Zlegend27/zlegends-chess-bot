/* The tutorial set: the board inside a metal trash bin, sitting on a
   flattened pizza box on a pile of garbage. A ragged hole in the back wall
   lets in a shaft of light with dust in it, and flies buzz about. Call
   dressTrashBin(tacticaScene) and add the returned update to its everyFrame
   list. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { play as playSound } from "../sound.js";
import { buildPizzaMonster } from "./pizzaMonster.js";
import { dress, sky } from "./art.js";
import { bakedWorld } from "./baked.js";

const BIN_R = 10.5, BIN_BOTTOM = -4.2, BIN_TOP = 12;
const HOLE = new THREE.Vector3(-1.4, 5.4, -BIN_R + 0.45);
const HOLE_LIGHT = 150;

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(w, h, paint, repeat = [1, 1]) {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  paint(cv.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 4;
  return t;
}

/* Height of the garbage pile under a point: a broad mound peaking under
   the board, lumpy. */
function moundHeight(x, z) {
  const d = Math.hypot(x, z);
  const base = -0.55 - Math.max(0, d - 4.8) * 0.42;
  const lumps = 0.25 * Math.sin(x * 1.3 + 1) * Math.cos(z * 1.1) + 0.15 * Math.sin(x * 2.7 + z * 1.9);
  return Math.max(BIN_BOTTOM + 0.4, base + (d > 4.8 ? lumps : 0));
}

/* ---------- The garbage ----------
   Sizes are real-world, against the chess set: a pawn is about 5 cm and 1.1
   units tall, so 1 unit is about 4.5 cm. A soda can is 2.7 units tall, a
   crumpled sheet of paper about 1.6 across. Everything small is baked into a
   few merged meshes (one per material) so a phone draws it cheaply. */

const tex = (w, h, paint, repeat) => canvasTexture(w, h, paint, repeat);

/* Newsprint: columns of grey "text" lines, a headline bar, a coffee ring. */
function newsprintTexture() {
  const r = rng(5);
  return tex(512, 512, (g, w, h) => {
    g.fillStyle = "#e7e1d2"; g.fillRect(0, 0, w, h);
    g.fillStyle = "#2b2b2b"; g.globalAlpha = 0.85; g.fillRect(24, 22, w - 48, 26);
    for (let col = 0; col < 4; col++) {
      const x0 = 24 + col * ((w - 48) / 4);
      for (let y = 64; y < h - 20; y += 9) {
        g.globalAlpha = 0.35 + r() * 0.25;
        g.fillRect(x0 + 4, y, ((w - 48) / 4 - 14) * (0.6 + r() * 0.4), 3);
      }
    }
    g.globalAlpha = 0.25; g.strokeStyle = "#7a5530"; g.lineWidth = 10;
    g.beginPath(); g.arc(w * 0.7, h * 0.6, 60, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 0.18; g.fillStyle = "#8a6a3a";
    for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(r() * w, r() * h, 30 + r() * 50, 20 + r() * 40, r() * 3, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
  });
}

/* Bends a shape's vertices with random waves so it reads as crumpled. */
function crumple(geo, amount, seed) {
  const r = rng(seed);
  const p = geo.getAttribute("position");
  const fx = 2 + r() * 4, fy = 2 + r() * 4, fz = 2 + r() * 4, ph = r() * 6;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = Math.sin(x * fx + ph) * Math.cos(y * fy) * Math.sin(z * fz + ph * 0.7);
    const k = 1 + amount * (n + (r() - 0.5) * 0.6);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

/* Everything that may sit between the camera and the board is flat. */
/* The hole: torn metal round a bright opening, a glow, the light itself and
   the shaft of light with dust drifting in it. */
function buildHole(scene, target) {
  const group = new THREE.Group();
  const inward = new THREE.Vector3(0, 0, 1);
  const shape = new THREE.Shape();
  const r = rng(19);
  const pts = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2, rr = 0.55 * (0.75 + r() * 0.5);
    pts.push(new THREE.Vector2(Math.cos(a) * rr * 1.25, Math.sin(a) * rr));
  }
  shape.setFromPoints(pts);
  const opening = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: "#fff4d6" }));
  opening.position.copy(HOLE);
  opening.lookAt(HOLE.clone().add(inward));
  group.add(opening);
  /* The torn metal round it: bent, rusted, in ragged tongues. */
  const lip = new THREE.Shape();
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2, p = pts[Math.floor(i / 2)], k = i % 2 ? 1.08 + r() * 0.12 : 1.3 + r() * 0.5;
    const x = p.x * k + Math.cos(a) * 0.04, y = p.y * k;
    if (i) lip.lineTo(x, y); else lip.moveTo(x, y);
  }
  lip.holes.push(new THREE.Path(pts.map((p) => p.clone().multiplyScalar(0.94))));
  const torn = new THREE.Mesh(new THREE.ShapeGeometry(lip), new THREE.MeshStandardMaterial({ color: "#2b1a10", metalness: 0.4, roughness: 0.7, side: THREE.DoubleSide }));
  torn.position.copy(HOLE).add(new THREE.Vector3(0, 0, 0.05));
  group.add(torn);
  const glowTex = canvasTexture(128, 128, (g, w) => {
    const grad = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    grad.addColorStop(0, "rgba(255,240,200,0.9)"); grad.addColorStop(0.35, "rgba(255,220,160,0.35)"); grad.addColorStop(1, "rgba(255,200,120,0)");
    g.fillStyle = grad; g.fillRect(0, 0, w, w);
  });
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.position.copy(HOLE).add(inward.clone().multiplyScalar(0.2));
  glow.scale.setScalar(3.6);
  group.add(glow);

  /* Strong enough to light the board, soft enough at its middle that the
     light wood there does not burn out to white. */
  const light = new THREE.SpotLight("#ffe7c2", HOLE_LIGHT, 40, 0.36, 0.85, 1.6);
  light.position.copy(HOLE).add(inward.clone().multiplyScalar(0.3));
  light.target.position.copy(target);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.camera.near = 2;
  light.shadow.camera.far = 30;
  light.shadow.bias = -0.0005;
  light.shadow.normalBias = 0.02;
  group.add(light, light.target);

  /* The shaft: an open cone from the hole to the board, brightest near the
     hole and soft at its edges. */
  const from = light.position.clone(), dir = target.clone().sub(from);
  const len = dir.length();
  const radius = Math.tan(0.3) * len;
  const coneGeo = new THREE.CylinderGeometry(0.45, radius, len, 48, 1, true);
  coneGeo.translate(0, -len / 2, 0);
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { color: { value: new THREE.Color("#ffe2b0") }, strength: { value: 0.32 } },
    vertexShader: `varying float vAlong; varying vec3 vN; varying vec3 vView;
      void main() { vAlong = -position.y; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vView = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 color; uniform float strength; varying float vAlong; varying vec3 vN; varying vec3 vView;
      void main() { float edge = pow(abs(dot(vN, vView)), 1.6); float fade = 1.0 - smoothstep(0.0, ${(len * 0.78).toFixed(2)}, vAlong);
        gl_FragColor = vec4(color * strength * edge * fade, 1.0); }`,
  });
  const shaft = new THREE.Mesh(coneGeo, shaftMat);
  shaft.position.copy(from);
  shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize());
  group.add(shaft);

  /* Dust: specks drifting slowly in the light. */
  const N = 260;
  const pos = new Float32Array(N * 3), seeds = [];
  const dustR = rng(23);
  for (let i = 0; i < N; i++) seeds.push({ u: dustR(), a: dustR() * 6.28, rr: Math.sqrt(dustR()), sp: 0.02 + dustR() * 0.04, ph: dustR() * 6.28 });
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const dustTex = canvasTexture(32, 32, (g, w) => {
    const grad = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    grad.addColorStop(0, "rgba(255,245,220,1)"); grad.addColorStop(1, "rgba(255,245,220,0)");
    g.fillStyle = grad; g.fillRect(0, 0, w, w);
  });
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: dustTex, size: 0.06, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: "#ffe9c4", opacity: 0.8 }));
  group.add(dust);
  const axis = dir.clone().normalize();
  const side1 = new THREE.Vector3().crossVectors(axis, new THREE.Vector3(0, 1, 0)).normalize();
  const side2 = new THREE.Vector3().crossVectors(axis, side1).normalize();
  const updateDust = (t) => {
    for (let i = 0; i < N; i++) {
      const s = seeds[i];
      const u = (s.u + t * s.sp * 0.15) % 1;
      const across = Math.tan(0.3) * len * u * 0.85 * s.rr;
      const a = s.a + Math.sin(t * 0.3 + s.ph) * 0.4;
      const p = from.clone().addScaledVector(axis, len * u)
        .addScaledVector(side1, Math.cos(a) * across).addScaledVector(side2, Math.sin(a) * across);
      p.y += Math.sin(t * 0.7 + s.ph) * 0.05;
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
    }
    dustGeo.attributes.position.needsUpdate = true;
  };
  scene.add(group);
  return { updateDust, light, shaftMat, glow, dust };
}

/* A housefly: dark iridescent body, red eyes, two see-through wings that
   flap fast. It wanders in loops round the board, now and then darting. */
let flyKit = null;
function buildFly() {
  /* The same shapes for every fly, and its body, head and eyes in one. */
  flyKit ??= (() => {
    const part = (radius, wide, color, place) => {
      const g = place(new THREE.SphereGeometry(radius, wide, 8)), c = new THREE.Color(color), n = g.attributes.position.count;
      g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
      return g;
    };
    return {
      body: mergeGeometries([
        part(0.05, 12, "#1d2b22", (g) => g.scale(0.9, 0.8, 1.5)),
        part(0.035, 10, "#1d2b22", (g) => g.translate(0, 0, 0.07)),
        ...[-1, 1].map((s) => part(0.022, 10, "#7a1e14", (g) => g.translate(s * 0.025, 0.012, 0.08))),
      ]),
      shell: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.3 }),
      wing: new THREE.PlaneGeometry(0.14, 0.055),
      wingMat: new THREE.MeshStandardMaterial({ color: "#cfe3ff", transparent: true, opacity: 0.35, side: THREE.DoubleSide, roughness: 0.2, depthWrite: false }),
    };
  })();
  const fly = new THREE.Group();
  const wings = [];
  for (const s of [-1, 1]) {
    const hinge = new THREE.Group();
    hinge.position.set(s * 0.02, 0.035, 0.0);
    const wing = new THREE.Mesh(flyKit.wing, flyKit.wingMat);
    wing.position.x = s * 0.07;
    wing.rotation.x = -Math.PI / 2;
    hinge.add(wing);
    fly.add(hinge);
    wings.push({ hinge, s });
  }
  fly.add(new THREE.Mesh(flyKit.body, flyKit.shell));
  return { fly, wings };
}

function buildFlies(scene, camera, count = 7) {
  const r = rng(99);
  /* Over the heap, never over the board, where they got between the player
     and the pieces. */
  const spot = (q) => { const a = q() * Math.PI * 2, d = 6.6 + q() * 1.6; return new THREE.Vector3(Math.sin(a) * d, 0.8 + q() * 2.4, Math.cos(a) * d); };
  const flies = [];
  for (let i = 0; i < count; i++) {
    const { fly, wings } = buildFly();
    scene.add(fly);
    flies.push({
      fly, wings,
      c: spot(r),
      rx: 0.4 + r() * 1, rz: 0.4 + r() * 1, ry: 0.3 + r() * 0.6,
      fx: 0.6 + r() * 0.9, fz: 0.5 + r() * 0.9, fy: 1.2 + r() * 1.5, ph: r() * 6.28,
      dart: 0, last: new THREE.Vector3(),
    });
  }
  return (t, dt) => {
    for (const f of flies) {
      /* Every few seconds a fly darts its loop somewhere new. */
      f.dart -= dt;
      if (f.dart < 0) {
        f.dart = 2 + Math.random() * 4;
        f.target = spot(Math.random);
      }
      if (f.target) f.c.lerp(f.target, 1 - Math.exp(-dt * 1.2));
      const p = new THREE.Vector3(
        f.c.x + Math.sin(t * f.fx + f.ph) * f.rx + Math.sin(t * 7.3 + f.ph) * 0.06,
        f.c.y + Math.sin(t * f.fy + f.ph * 2) * f.ry + Math.sin(t * 11 + f.ph) * 0.03,
        f.c.z + Math.cos(t * f.fz + f.ph) * f.rz + Math.cos(t * 6.1 + f.ph) * 0.06,
      );
      const v = p.clone().sub(f.last);
      if (v.lengthSq() > 1e-8) f.fly.lookAt(p.clone().add(v));
      f.fly.position.copy(p);
      f.fly.visible = p.distanceToSquared(camera.position) > 20;
      f.last.copy(p);
      for (const w of f.wings) w.hinge.rotation.z = w.s * (0.5 + Math.sin(t * 140 + f.ph) * 0.6);
    }
  };
}

/* Snow, for the bin's last two floors: the lid is open, so cold daylight
   falls straight down, snow drifts in on a light wind and has settled on
   the board's frame, the pizza box and the garbage. Built the first time
   it's needed. Returns { group, light, update(t, dt) }. */
function buildSnow() {
  const group = new THREE.Group();
  const r = rng(71);
  /* Falling flakes. */
  const N = 1500, TOP = 11, SPREAD = 9.5;
  const pos = new Float32Array(N * 3), flakes = [];
  for (let i = 0; i < N; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * SPREAD;
    flakes.push({ x: Math.sin(a) * d, z: Math.cos(a) * d, y: r() * TOP, fall: 0.5 + r() * 0.9, sway: 0.15 + r() * 0.35, ph: r() * 6.28 });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const flakeTex = canvasTexture(32, 32, (g, w) => {
    const grad = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(0.5, "rgba(255,255,255,0.7)"); grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad; g.fillRect(0, 0, w, w);
  });
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ map: flakeTex, size: 0.085, transparent: true, depthWrite: false, color: "#dfe8f6", opacity: 0.8 }));
  points.frustumCulled = false;
  group.add(points);

  /* Settled snow: soft white mounds, one draw call. Along the board's frame
     (never on a square), on the pizza box round it, and in drifts on the
     garbage. */
  const spots = [];
  for (let i = 0; i < 46; i++) {
    const along = (r() - 0.5) * 8.6, edge = 4.18 + r() * 0.12, side = Math.floor(r() * 4);
    const x = side === 0 ? along : side === 1 ? along : side === 2 ? edge : -edge;
    const z = side === 0 ? edge : side === 1 ? -edge : along;
    spots.push({ x, y: 0.0, z, s: 0.16 + r() * 0.14, flat: 0.45 });
  }
  for (let i = 0; i < 60; i++) {
    const a = r() * Math.PI * 2, d = 4.6 + r() * 0.5;
    spots.push({ x: Math.sin(a) * d * 1.02, y: -0.42, z: Math.cos(a) * d * 1.02, s: 0.22 + r() * 0.22, flat: 0.3 });
  }
  for (let i = 0; i < 120; i++) {
    const a = r() * Math.PI * 2, d = 5.6 + r() * 4.2;
    const x = Math.sin(a) * d, z = Math.cos(a) * d;
    spots.push({ x, y: moundHeight(x, z), z, s: 0.4 + r() * 0.6, flat: 0.28 });
  }
  const snowMat = new THREE.MeshStandardMaterial({ color: "#dfe5ec", roughness: 1, metalness: 0, envMapIntensity: 0.2 });
  dress(snowMat, "bin", "snow", { maps: ["diff", "nor"], repeat: 0.5, tint: "#e2e8ee" });
  const drifts = new THREE.InstancedMesh(crumple(new THREE.SphereGeometry(1, 12, 8), 0.12, 83), snowMat, spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  spots.forEach((p, i) => {
    e.set(0, r() * 6.28, 0);
    m.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromEuler(e), new THREE.Vector3(p.s * (0.9 + r() * 0.5), p.s * p.flat, p.s * (0.9 + r() * 0.5)));
    drifts.setMatrixAt(i, m);
  });
  drifts.receiveShadow = true;
  group.add(drifts);

  /* Cold daylight from the open top, casting the pieces' shadows down. */
  const light = new THREE.DirectionalLight("#dbe8ff", 0.9);
  light.position.set(2.5, 12, 3.5);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  Object.assign(light.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 2, far: 24 });
  light.shadow.bias = -0.0006;
  light.shadow.normalBias = 0.02;
  group.add(light, light.target);

  const update = (t, dt) => {
    for (let i = 0; i < N; i++) {
      const f = flakes[i];
      f.y -= f.fall * dt;
      if (f.y < -0.6) f.y += TOP;
      pos[i * 3] = f.x + Math.sin(t * 0.6 + f.ph) * f.sway + t * 0.0;
      pos[i * 3 + 1] = f.y;
      pos[i * 3 + 2] = f.z + Math.cos(t * 0.45 + f.ph) * f.sway;
    }
    geo.attributes.position.needsUpdate = true;
  };
  return { group, update };
}

/* The light on the baked bin: as it is, gone sickly, and in snow. */
const BIN_LIGHT = { far: 1.25, ground: 1.6, tint: "#ffffff" };
const INTENSE_LIGHT = { far: 0.95, ground: 1.35, tint: "#dfeab4" };
const SNOW_LIGHT = { far: 1.1, ground: 1.7, tint: "#c4d8f4" };
/* Where a line of sight from the middle of the bin meets its wall or lid. */
function onBin(dir, eye) {
  const across = Math.hypot(dir.x, dir.z), k = Math.min((BIN_R - 0.1) / across, dir.y > 0 ? (BIN_TOP - eye[1]) / dir.y : Infinity);
  return new THREE.Vector3(...eye).addScaledVector(dir, k);
}

export function dressTrashBin(ts) {
  const scene = ts.scene;
  /* Dark inside the bin: dim the scene's own lights and reflections. */
  scene.background = new THREE.Color("#060507");
  scene.fog = new THREE.FogExp2("#060507", 0.022);
  /* Enough room reflection for the polish to catch light on dark wood, from
     a real dim garage once it has loaded. */
  scene.environmentIntensity = 0.32;
  sky(ts, "bin");
  scene.traverse((o) => {
    if (o.isHemisphereLight) o.intensity = 0.3;
    else if (o.isDirectionalLight) o.intensity *= 0.12;
  });
  ts.renderer.shadowMap.enabled = true;
  ts.renderer.shadowMap.type = THREE.PCFShadowMap;
  ts.renderer.toneMappingExposure = 1.0;
  for (const t of ts.tiles) t.receiveShadow = true;
  scene.traverse((o) => { if (o.isMesh && o.geometry?.type === "BoxGeometry" && o.position.y < -0.1) o.receiveShadow = true; });

  /* The hole is behind the black pieces, so they face the player in their
     own shadow. A soft warm fill from the player's side, as if bounced off
     the bin, lights their faces. It is a spotlight on the board only and
     fades out before the walls, so the pieces stand out from the dark bin
     instead of the whole bin getting lighter. */
  const fill = new THREE.SpotLight("#ffdcb4", 60, 17, 0.55, 0.9, 2);
  fill.position.set(0, 8, 9);
  fill.target.position.set(0, 0, -1.5);
  scene.add(fill, fill.target);
  /* A cool rim from high behind, so dark silhouettes stand off the dark bin. */
  const rimLight = new THREE.DirectionalLight("#b8d4ff", 0.8);
  rimLight.position.set(0, 9, -9);
  scene.add(rimLight);

  /* A faint cold bounce off the far wall so the ribbed metal reads. */
  const bounce = new THREE.PointLight("#8fa3b8", 18, 26, 1.4);
  bounce.position.set(0, 6, 6);
  scene.add(bounce);

  const set = new THREE.Group();
  /* The wall, the lid and the heap are lit in Blender and laid on the bin's
     own shape. */
  const world = bakedWorld(ts, "bin", { eye: [0, 4, 0], el: [-40, 52], at: onBin, mid: false, ...BIN_LIGHT });
  set.add(world.group);
  scene.add(set);
  const hole = buildHole(scene, new THREE.Vector3(0.3, 0, 0.8));
  const flyGroup = new THREE.Group();
  scene.add(flyGroup);
  const flies = buildFlies(flyGroup, ts.camera);
  /* The bin's look: warm, with the light through the hole glowing. */
  const BIN_LOOK = { glow: 0.32, glowFrom: 1.2, vignette: 0.5, tint: "#fff3e4" };
  const SNOW_LOOK = { glow: 0.2, glowFrom: 1.3, vignette: 0.45, tint: "#e6eeff" };
  ts.setLook?.(BIN_LOOK);
  const hemi = [];
  scene.traverse((o) => { if (o.isHemisphereLight) hemi.push(o); });
  /* From the bin's fifth floor something has woken in it: the air turns
     sickly and the light through the hole gutters. */
  const INTENSE_LOOK = { glow: 0.34, glowFrom: 1.2, vignette: 0.64, tint: "#eef2d2" };
  let snow = null, snowing = false, intense = false, monster = null;
  const look = () => ts.setLook?.(snowing ? SNOW_LOOK : intense ? INTENSE_LOOK : BIN_LOOK);
  /* Pieces cast shadows in the light from the hole; pieces added later
     (after a promotion, say) are picked up as they appear. */
  const castAll = () => {
    for (const e of ts.pieces.values()) {
      if (e.casts) continue;
      e.model.traverse((o) => { if (o.isMesh && !o.userData.tiny && !o.material.transparent) o.castShadow = true; });
      e.casts = true;
    }
  };
  castAll();
  let t = 0, open = 1;
  /* The baked bin follows the light in it. */
  const light = () => { const b = snowing ? SNOW_LIGHT : intense ? INTENSE_LIGHT : BIN_LIGHT, k = 0.12 + 0.88 * open; world.set({ far: b.far * k, ground: b.ground * k, tint: b.tint }); };
  return {
    update(dt) {
      t += dt;
      hole.updateDust(t);
      world.update(dt);
      monster?.update(dt);
      if (intense && !snowing) hole.light.intensity = HOLE_LIGHT * (0.8 + 0.2 * Math.sin(t * 13) * Math.sin(t * 7.3));
      if (snowing) snow.update(t, dt);
      else flies(t, dt);
      castAll();
    },
    /** The light through the broken corner of the lid, 0 (shut) to 1 (as
     *  in play), for the films: the crack of light opening. */
    setHoleLight(k) {
      hole.light.intensity = HOLE_LIGHT * Math.max(0, k);
      open = Math.max(0, Math.min(1, k));
      light();
      ts.wake?.();
    },
    /** Where the light comes in, for the films' camera. */
    holeAt: HOLE.clone(),
    /** The harder second half of the bin (from its fifth floor). */
    setIntense(on) {
      if (on === intense) return;
      intense = on;
      if (!on && !snowing) hole.light.intensity = HOLE_LIGHT;
      light();
      look();
      ts.wake?.();
    },
    /** Something hits the bin from outside: everything in it jumps. Resolves
     *  when it has settled. */
    jolt() {
      playSound("punchHeavy", { volume: 1 });
      playSound("rumble", { volume: 0.9 });
      playSound("crack", { volume: 0.5, delay: 0.15 });
      return new Promise((resolve) => ts.tween(1500, (k) => {
        ts.shake = 0.3 * (1 - k);
        set.position.y = Math.sin(k * 34) * 0.14 * (1 - k);
        set.rotation.z = Math.sin(k * 21) * 0.012 * (1 - k);
      }, () => { ts.shake = 0; set.position.y = 0; set.rotation.z = 0; resolve(); }));
    },
    /** The bin's fifth floor: something strikes the bin, everything jumps,
     *  and two eyes show over the far edge, then sink away. */
    async omen() {
      await this.jolt();
      this.setBoss(1);
      await new Promise((r) => setTimeout(r, 2300));
      this.setBoss(0);
      await new Promise((r) => setTimeout(r, 700));
    },
    /** Where the camera looks for the omen. */
    omenView: [[0, 2.6, 8.6], [0, 1.2, -5]],
    /** Where the camera looks when the boss makes his entrance. */
    bossView: [[0, 2.8, 9.2], [0, 2.2, -5]],
    /** The pizza monster, made the first time he's needed. */
    get monster() { monster ??= buildPizzaMonster(ts); return monster; },
    /** How much of him shows: 0 none, 1 his eyes over the far edge, 2 risen. */
    setBoss(level) {
      if (level === 0 && !monster) return;
      this.monster.setRise(level);
      const k = level === 2 ? 0.25 : 1;
      hole.shaftMat.uniforms.strength.value = 0.42 * k;
      hole.glow.material.opacity = k;
    },
    /** How much light comes through the hole: 0 is the shut bin in the
     *  dark (the opening), 1 is the bin as played in. */
    setLight(k) {
      hole.light.intensity = HOLE_LIGHT * k;
      open = Math.max(0, Math.min(1, k));
      light();
      hole.shaftMat.uniforms.strength.value = 0.42 * k;
      hole.glow.material.opacity = k;
      hole.dust.material.opacity = 0.8 * k;
      fill.intensity = 60 * (0.12 + 0.88 * k);
      ts.wake?.();
    },
    /** Has the snow ready before it falls: its daylight is one more light, so
     *  every shader in the bin is new under it. */
    readySnow() {
      if (snow) return null;
      snow = buildSnow();
      snow.group.visible = false;
      scene.add(snow.group);
      /* The monster shows himself in the snow. */
      const all = [snow.group, this.monster.group];
      return ts.buildAhead(() => {
        const was = all.map((g) => g.visible);
        for (const g of all) g.visible = true;
        return () => all.forEach((g, i) => { g.visible = was[i]; });
      });
    },
    /** The bin's last two floors: the lid comes off and it snows. Daylight
     *  from above takes over from the light through the hole, the dark lifts
     *  to a cold grey, and the flies are gone. */
    setSnow(on) {
      if (on === snowing) return;
      snowing = on;
      if (on && !snow) { snow = buildSnow(); scene.add(snow.group); }
      if (snow) snow.group.visible = on;
      flyGroup.visible = !on;
      light();
      hole.light.intensity = on ? 45 : HOLE_LIGHT;
      fill.intensity = on ? 30 : 60;
      for (const h of hemi) { h.intensity = on ? 0.42 : 0.3; h.color.set(on ? "#e6efff" : "#fff6ea"); }
      scene.background = new THREE.Color(on ? "#141a24" : "#060507");
      scene.fog = new THREE.FogExp2(on ? "#1b2330" : "#060507", on ? 0.03 : 0.022);
      look();
      ts.wake?.();
    },
  };
}

/* ---- Escape floors: garbage on squares and the square the light falls on ---- */

/* Small things that really are about a square across at this scale (one
   unit is about 4.5 cm): a crumpled receipt, a ball of foil, bottle caps and
   an eggshell. Each sits on a dark stain so the square reads as blocked. */
let junkMats = null;
function junkMaterials() {
  if (junkMats) return junkMats;
  junkMats = {
    paper: new THREE.MeshStandardMaterial({ map: newsprintTexture(), roughness: 0.92, flatShading: true }),
    receipt: new THREE.MeshStandardMaterial({ color: "#f1ede2", roughness: 0.95, flatShading: true }),
    foil: new THREE.MeshStandardMaterial({ color: "#d5d9de", metalness: 1, roughness: 0.32, flatShading: true }),
    caps: ["#c0262e", "#1d5fb0", "#c9a14a"].map((color) => new THREE.MeshStandardMaterial({ color, metalness: 0.75, roughness: 0.35 })),
    capInside: new THREE.MeshStandardMaterial({ color: "#9aa0a6", metalness: 0.8, roughness: 0.4 }),
    eggshell: new THREE.MeshStandardMaterial({ color: "#efe6d8", roughness: 0.7, side: THREE.DoubleSide }),
    stain: new THREE.MeshBasicMaterial({ color: "#1a0e05", transparent: true, opacity: 0.55, depthWrite: false }),
  };
  return junkMats;
}

/* What blocks a square in the other worlds: a chunk of ice with snow on it,
   a black rock with a glowing seam, a stone with a red rune. */
let worldJunkKit = null;
function worldJunk(seed, theme) {
  worldJunkKit ??= {
    ice: new THREE.MeshStandardMaterial({ color: "#bfe0f5", roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.88, flatShading: true }),
    snow: new THREE.MeshStandardMaterial({ color: "#eef4fa", roughness: 1 }),
    rock: new THREE.MeshStandardMaterial({ color: "#241a16", roughness: 1, flatShading: true }),
    ember: new THREE.MeshBasicMaterial({ color: "#ff8a2a" }),
    stone: new THREE.MeshStandardMaterial({ color: "#1c1820", roughness: 0.8, metalness: 0.2, flatShading: true }),
    rune: new THREE.MeshBasicMaterial({ color: "#ff2a2a" }),
  };
  const K = worldJunkKit, r = rng(seed), g = new THREE.Group();
  const lump = crumple(new THREE.IcosahedronGeometry(0.42, 1), 0.28, seed);
  if (theme === "ice") {
    const block = new THREE.Mesh(lump, K.ice);
    block.scale.set(1, 0.85 + r() * 0.3, 1);
    block.position.y = 0.32;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), K.snow);
    cap.position.y = 0.6;
    cap.scale.set(1, 0.45, 1);
    g.add(block, cap);
  } else if (theme === "volcano") {
    const rock = new THREE.Mesh(lump, K.rock);
    rock.position.y = 0.3;
    const seam = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.025, 4, 18), K.ember);
    seam.position.y = 0.3;
    seam.rotation.set(Math.PI / 2 + (r() - 0.5) * 0.8, 0, r() * 3);
    g.add(rock, seam);
  } else {
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.75, 6), K.stone);
    stone.position.y = 0.37;
    stone.rotation.z = (r() - 0.5) * 0.3;
    const rune = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.32), K.rune);
    rune.position.set(0, 0.42, 0.33);
    g.add(stone, rune);
  }
  g.rotation.y = r() * Math.PI * 2;
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

/** One piece of square-sized garbage, seeded so a level always looks the same. */
function squareJunk(seed) {
  const M = junkMaterials();
  const r = rng(seed);
  const g = new THREE.Group();
  const stain = new THREE.Mesh(new THREE.CircleGeometry(0.46, 20), M.stain);
  stain.rotation.x = -Math.PI / 2;
  stain.position.y = 0.006;
  stain.scale.set(1, 0.8 + r() * 0.3, 1);
  g.add(stain);
  const kind = Math.floor(r() * 4);
  if (kind === 0 || kind === 1) {
    /* A crumpled receipt or a ball of foil. */
    const ball = new THREE.Mesh(crumple(new THREE.IcosahedronGeometry(0.4, 2), 0.3, seed), kind === 0 ? (r() < 0.5 ? M.paper : M.receipt) : M.foil);
    ball.position.y = 0.33;
    ball.rotation.set(r() * 6, r() * 6, r() * 6);
    g.add(ball);
  } else if (kind === 2) {
    /* Two or three bottle caps, one on its back. */
    const n = 2 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) {
      const cap = new THREE.Group();
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.14, 21, 1, true), M.caps[Math.floor(r() * M.caps.length)]);
      const top = new THREE.Mesh(new THREE.CircleGeometry(0.3, 21), M.capInside);
      top.rotation.x = -Math.PI / 2;
      top.position.y = 0.07;
      cap.add(shell, top);
      if (i === 0) cap.rotation.x = Math.PI;
      const a = (i / n) * Math.PI * 2 + r();
      cap.position.set(Math.cos(a) * 0.2, 0.07 + (i === n - 1 && n === 3 ? 0.14 : 0), Math.sin(a) * 0.2);
      cap.rotation.y = r() * 6;
      g.add(cap);
    }
  } else {
    /* A broken eggshell. */
    for (const x of [-0.18, 0.2]) {
      const half = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.eggshell);
      half.position.set(x, 0.2, (r() - 0.5) * 0.2);
      half.rotation.set(Math.PI + (r() - 0.5) * 1.2, r() * 6, (r() - 0.5) * 0.8);
      g.add(half);
    }
  }
  g.rotation.y = r() * Math.PI * 2;
  g.traverse((o) => { if (o.isMesh && o.material !== M.stain) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

/* Bonus floors close in with heaps of garbage, a ring of squares at a time.
   Each ring is two instanced meshes (a lumpy heap and a crumpled ball on
   top), one draw call each however many squares it covers, so a fully
   closed board stays cheap on a phone. */
let heapKit = null;
function heapAssets() {
  if (heapKit) return heapKit;
  heapKit = {
    heap: crumple(new THREE.SphereGeometry(0.47, 12, 8), 0.28, 31).scale(1, 0.55, 1).translate(0, 0.16, 0),
    ball: crumple(new THREE.IcosahedronGeometry(0.2, 1), 0.3, 47).translate(0, 0.42, 0),
    material: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.75, metalness: 0.05, flatShading: true }),
    warnGeometry: new THREE.PlaneGeometry(0.94, 0.94).rotateX(-Math.PI / 2),
    warnMaterial: new THREE.MeshBasicMaterial({ color: "#ff3b2e", transparent: true, opacity: 0.4, depthWrite: false }),
  };
  return heapKit;
}
/* What closes in, by world: bin bags and rubbish, snow and ice, black rock
   and cinders, dark stone. Two colours for the heaps, three for what's on top. */
const HEAP_COLOURS = {
  bin: ["#1b1a1c", "#232125", "#8d8a82", "#7a5a34", "#cfc7b4"],
  ice: ["#dfeaf3", "#c9dbe8", "#9cc6e2", "#eef5fb", "#b7d3e8"],
  volcano: ["#1d1513", "#2a1d18", "#ff7a2a", "#3a2a24", "#e0471a"],
  demon: ["#141118", "#1d1922", "#3a2f3c", "#ff2a2a", "#2a2230"],
};
const heapColours = (theme) => (HEAP_COLOURS[theme] ?? HEAP_COLOURS.bin).map((c) => new THREE.Color(c));
/* The light to reach, by world. */
const LIGHT_COLOURS = { bin: ["255,240,200", "255,210,130", "255,230,180"], ice: ["225,245,255", "160,215,255", "200,235,255"], volcano: ["200,235,255", "120,190,255", "170,215,255"], demon: ["235,220,255", "190,150,255", "215,195,255"] };
const DROP_S = 0.45;

/** Puts garbage on `squares` and marks `light`, the square the light from the
 *  hole falls on, with a warm column and a pulsing glow. Returns { update(t),
 *  warn(squares), bury(squares), dispose() }; call update from everyFrame.
 *  warn() marks squares about to be buried (pulsing red); bury() drops a
 *  heap of garbage onto them. */
export function placeEscapeProps(ts, squares, light, theme = "bin") {
  const group = new THREE.Group();
  const colours = heapColours(theme);
  const [lc0, lc1, lc2] = LIGHT_COLOURS[theme] ?? LIGHT_COLOURS.bin;
  for (const sq of squares) {
    const junk = theme === "bin" ? squareJunk(sq * 131 + 7) : worldJunk(sq * 131 + 7, theme);
    junk.position.copy(ts.worldOf(sq));
    group.add(junk);
  }
  let pulse = null;
  if (light != null) {
    const at = ts.worldOf(light);
    const glowCanvas = document.createElement("canvas");
    glowCanvas.width = glowCanvas.height = 128;
    const c = glowCanvas.getContext("2d");
    const grad = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, `rgba(${lc0},1)`);
    grad.addColorStop(0.5, `rgba(${lc1},0.5)`);
    grad.addColorStop(1, `rgba(${lc1},0)`);
    c.fillStyle = grad;
    c.fillRect(0, 0, 128, 128);
    const glowTex = new THREE.CanvasTexture(glowCanvas);
    glowTex.colorSpace = THREE.SRGBColorSpace;
    const disc = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 }),
    );
    disc.position.set(at.x, 0.02, at.z);
    const colCanvas = document.createElement("canvas");
    colCanvas.width = 4; colCanvas.height = 128;
    const cc = colCanvas.getContext("2d");
    const vg = cc.createLinearGradient(0, 128, 0, 0);
    vg.addColorStop(0, `rgba(${lc2},0.85)`);
    vg.addColorStop(1, `rgba(${lc2},0)`);
    cc.fillStyle = vg;
    cc.fillRect(0, 0, 4, 128);
    const colTex = new THREE.CanvasTexture(colCanvas);
    colTex.colorSpace = THREE.SRGBColorSpace;
    const column = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.5, 4.5, 24, 1, true).translate(0, 2.25, 0),
      new THREE.MeshBasicMaterial({ map: colTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, opacity: 0.4 }),
    );
    column.position.set(at.x, 0, at.z);
    group.add(disc, column);
    pulse = (t) => {
      const k = 0.5 + 0.5 * Math.sin(t * 2.4);
      disc.material.opacity = 0.65 + 0.35 * k;
      column.material.opacity = 0.3 + 0.15 * k;
    };
  }
  ts.scene.add(group);
  const kit = heapAssets();
  let clock = 0;
  let warning = null;
  const drops = [];
  const matrix = new THREE.Matrix4(), q = new THREE.Quaternion(), scale = new THREE.Vector3(), pos = new THREE.Vector3();
  const place = (mesh, i, at, spin, size, y) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), spin);
    scale.setScalar(size);
    pos.set(at.x, y, at.z);
    mesh.setMatrixAt(i, matrix.compose(pos, q, scale));
  };
  return {
    update(t) {
      clock = t;
      pulse?.(t);
      if (warning) warning.material.opacity = 0.22 + 0.22 * (0.5 + 0.5 * Math.sin(t * 9));
      /* Heaps fall in, staggered a little, then stay still. */
      for (const d of drops) {
        if (d.done) continue;
        let all = true;
        d.squares.forEach((sq, i) => {
          const k = Math.min(1, Math.max(0, (t - d.start - i * 0.03) / DROP_S));
          if (k < 1) all = false;
          const fall = (1 - k) * (1 - k) * 3.2;
          const at = ts.worldOf(sq);
          place(d.heap, i, at, d.spin[i], d.size[i], fall);
          place(d.ball, i, at, -d.spin[i], d.size[i], fall);
        });
        d.heap.instanceMatrix.needsUpdate = true;
        d.ball.instanceMatrix.needsUpdate = true;
        d.done = all;
      }
    },
    warn(squares) {
      if (warning) { group.remove(warning); warning.material.dispose(); warning.dispose(); warning = null; }
      if (!squares.length) return;
      warning = new THREE.InstancedMesh(kit.warnGeometry, kit.warnMaterial.clone(), squares.length);
      squares.forEach((sq, i) => place(warning, i, ts.worldOf(sq), 0, 1, 0.03));
      warning.renderOrder = 1;
      group.add(warning);
    },
    bury(squares) {
      this.warn([]);
      if (!squares.length) return;
      const heap = new THREE.InstancedMesh(kit.heap, kit.material, squares.length);
      const ball = new THREE.InstancedMesh(kit.ball, kit.material, squares.length);
      const spin = squares.map((sq) => (sq * 2.399) % (Math.PI * 2));
      const size = squares.map((sq) => 0.85 + ((sq * 37) % 30) / 100);
      squares.forEach((sq, i) => {
        heap.setColorAt(i, colours[(sq * 7) % 2]);
        ball.setColorAt(i, colours[2 + ((sq * 5) % 3)]);
      });
      heap.castShadow = ball.castShadow = true;
      heap.receiveShadow = true;
      group.add(heap, ball);
      drops.push({ squares, heap, ball, spin, size, start: clock, done: false });
    },
    dispose() {
      ts.scene.remove(group);
      if (warning) warning.material.dispose();
      group.traverse((o) => {
        if (!o.isMesh) return;
        /* The heap kit is shared between floors and stays. */
        if (o.isInstancedMesh) { o.dispose(); return; }
        o.geometry.dispose();
        /* Shared garbage materials stay; the light's own ones go. */
        if (o.material.map && (o.material.blending === THREE.AdditiveBlending)) { o.material.map.dispose(); o.material.dispose(); }
      });
    },
  };
}
