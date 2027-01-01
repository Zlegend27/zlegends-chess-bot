/* The worlds lit in Blender (scripts/tactica-worlds.py). A phone can't light a
   mountain range or a storm in real time, so each one is lit once and kept as
   pictures (.webp, made small from the .jpg beside them by
   scripts/tactica-webp.py): what is seen all round from the board (far, back), and the ground
   from above (near, mid) laid on that ground's real shape. All of it is four
   or five draws with no lighting to work out.

   The numbers here must match the script's: EYE, EL, FRONT, NEAR and MID. */
import * as THREE from "three";
import { track, glbLoader } from "./art.js";

const FRONT = 200;
const loader = new THREE.TextureLoader();
const files = new Map();
const once = (url, load) => { if (!files.has(url)) files.set(url, load().catch(() => null)); return files.get(url); };

/* `spread`: what is seen all round is never drawn smaller than it is, so it
   needs none of the shrunken copies the graphics card would keep of it. */
function picture(url, { anisotropy = 4, spread = false } = {}) {
  return once(url, () => loader.loadAsync(url).then((t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    if (spread) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } else t.anisotropy = anisotropy;
    return t;
  }));
}

const SPREAD = { spread: true }, GROUND = { anisotropy: 8 };
const groundShape = (base) => once(`${base}/ground.glb`, () => glbLoader().loadAsync(`${base}/ground.glb`));
/** Starts downloading a world's pictures before there is a scene to put them
 *  in: they are ready sooner, and a scene built meanwhile shares them. */
export function fetchWorld(world) {
  const base = `/tactica/worlds/${world}`;
  picture(`${base}/far.webp`, SPREAD);
  picture(`${base}/back.webp`, SPREAD);
  picture(`${base}/near.webp`, GROUND);
  groundShape(base);
}

/* A band of the view all round, as a patch of `shape` (a sphere, or the wall
   of the bin), each point looking up its own direction in the picture. */
function band(eye, el, from, width, at, material) {
  const NX = Math.round(width / 4), NY = 24, pos = [], uv = [], index = [];
  const dir = new THREE.Vector3();
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const a = THREE.MathUtils.degToRad(from + (width * i) / NX), e = THREE.MathUtils.degToRad(el[0] + ((el[1] - el[0]) * j) / NY);
    dir.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    const p = at(dir, eye);
    pos.push(p.x, p.y, p.z);
    uv.push(i / NX, j / NY);
    if (i < NX && j < NY) { const k = j * (NX + 1) + i; index.push(k, k + 1, k + NX + 2, k, k + NX + 2, k + NX + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  const m = new THREE.Mesh(g, material);
  m.frustumCulled = false;
  return m;
}

/* The pictures were lit and graded in Blender, and the game grades everything
   again at the end (ACES), which would crush them. This undoes that step
   beforehand, so they come out as they were made, and what is brightest in
   them still glows. */
function asRendered(material, renderer) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uExposure = { get value() { return renderer.toneMappingExposure; } };
    shader.fragmentShader = "uniform float uExposure;\n" + shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
      vec3 y = clamp(mat3(0.6430382, 0.0592687, 0.0059619, 0.3111868, 0.9314365, 0.0639290, 0.0457755, 0.0092949, 0.9301184) * diffuseColor.rgb, 0.0, 0.84);
      vec3 a = 1.0 - 0.983729 * y, b = 0.0245786 - 0.432951 * y, c = -(0.000090537 + 0.238081 * y);
      vec3 v = (-b + sqrt(b * b - 4.0 * a * c)) / (2.0 * a);
      diffuseColor.rgb = max(mat3(1.7647410, -0.1470279, -0.0363368, -0.6757777, 1.1602515, -0.1624364, -0.0889633, -0.0132237, 1.1987733) * v, 0.0) * 0.6 / uExposure;`);
  };
  material.customProgramCacheKey = () => "tactica-baked";
  return material;
}

const onSphere = (radius) => (dir, eye) => new THREE.Vector3(...eye).addScaledVector(dir, radius);

/** Puts a world's pictures in the scene as they arrive. Returns
 *  { group, set(mood) }: `mood` is { far, ground } brightness and `tint`,
 *  eased by update(dt). */
export function bakedWorld(ts, world, { eye = [0, 3, 4], el = [-9, 50], at = onSphere(88), mid = true, far = 1, ground = 1, tint = "#ffffff" } = {}) {
  const base = `/tactica/worlds/${world}`;
  const group = new THREE.Group();
  /* Dark until its pictures are in, then the light comes up. */
  const now = { far: 0, ground: 0, tint: new THREE.Color(tint) }, goal = { far, ground, tint: new THREE.Color(tint) };
  const mats = [];
  const make = (map, kind) => {
    /* Seen from inside only: a camera backed out through the wall of the
       bin looks straight in. */
    const m = asRendered(new THREE.MeshBasicMaterial({ map, fog: false }), ts.renderer);
    mats.push([m, kind]);
    return m;
  };
  const paint = () => { for (const [m, kind] of mats) m.color.copy(now.tint).multiplyScalar(now[kind]); };
  const add = (mesh, order = 0) => { mesh.renderOrder = order; mesh.matrixAutoUpdate = false; mesh.updateMatrix(); group.add(mesh); paint(); ts.bringIn?.(mesh); ts.wake?.(); };
  for (const [name, from, width] of [["far", -FRONT / 2, FRONT], ["back", FRONT / 2, 360 - FRONT]]) {
    track(picture(`${base}/${name}.webp`, SPREAD).then((t) => t && add(band(eye, el, from, width, at, make(t, "far")), 1)));
  }
  track(Promise.all([groundShape(base), picture(`${base}/near.webp`, GROUND), mid ? picture(`${base}/mid.webp`, GROUND) : null]).then(([gltf, near, middle]) => {
    if (!gltf) return;
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const map = /mid/.test(o.name) ? middle : near;
      if (!map) return;
      /* The model loader's textures start at the top, the picture loader's at
         the bottom. */
      if (!o.geometry.userData.turned) { const uv = o.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); o.geometry.userData.turned = true; }
      const mesh = new THREE.Mesh(o.geometry, make(map, "ground"));
      mesh.applyMatrix4(o.matrixWorld);
      add(mesh);
    });
  }));
  ts.scene.add(group);
  return {
    group,
    /** Changes the light on the whole world over a second or two. */
    set(mood) {
      if (mood.far != null) goal.far = mood.far;
      if (mood.ground != null) goal.ground = mood.ground;
      if (mood.tint) goal.tint.set(mood.tint);
    },
    update(dt) {
      if (!mats.length) return;
      if (Math.abs(now.far - goal.far) + Math.abs(now.ground - goal.ground) + Math.abs(now.tint.r - goal.tint.r) + Math.abs(now.tint.g - goal.tint.g) + Math.abs(now.tint.b - goal.tint.b) < 0.004) return;
      const k = Math.min(1, dt * 2.5);
      now.far += (goal.far - now.far) * k;
      now.ground += (goal.ground - now.ground) * k;
      now.tint.lerp(goal.tint, k);
      paint();
    },
  };
}
