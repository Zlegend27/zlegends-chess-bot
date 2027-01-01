/* Puzzle Rush Tactica's world: the board on a rock adrift in space, glowing
   crystals round it, a ringed giant turning far below, and Zlegend2700
   himself watching (zlegend.js). The giant, the gas clouds and the rock are lit
   in Blender (scripts/tactica-worlds.py, "space") and kept as pictures, like
   Chess Run's worlds (baked.js); the stars, the cats and Zlegend are live.

   Kept calm on purpose, it's a race against the clock: nothing moves near the
   board but the pieces. */
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { bakedWorld } from "./baked.js";
import { track, loadModel } from "./art.js";
import { buildZlegend } from "./zlegend.js";

/* The site's colours (src/index.css). */
const VOID = "#0E0620", MAGENTA = "#D94BF0", CYAN = "#3EE7F5", LILIAC = "#C9C2E8";
const HERE = "/tactica/worlds/space";
/* More room for Zlegend over the board on a tall screen (scene.js, boardFit);
   on a wide one he stands beside it, and the board keeps its size. */
const TALL_ROOM = 0.5;

/* Where the cats drift, and their coats. */
const CATS = [
  { at: [-4.6, 0.6, -10.5], size: 0.5, coat: "#fff1dc" },
  { at: [5.0, -0.6, -9.6], size: 0.46, coat: "#f5a7db" },
  { at: [-3.4, -3.0, 9.4], size: 0.5, coat: "#a7e9f5" },
  { at: [4.3, -3.6, 9.0], size: 0.44, coat: "#ffc27a" },
  { at: [9.6, 0.4, -1.5], size: 0.6, coat: "#c4a4ff" },
];

export function dressSpaceRush(ts) {
  const scene = ts.scene;
  const added = [];
  const add = (o) => { scene.add(o); added.push(o); return o; };

  scene.background = new THREE.Color(VOID);
  /* A fog that hides nothing, and below the same kinds of light as the menu's
     bin (trashBin.js): the characters' shaders are made for both, so the ones
     the menu built are used again. With its own, Puzzle Rush built over a
     hundred on the way in, seconds of a frozen screen on a phone. */
  scene.fog = new THREE.FogExp2(VOID, 0);
  scene.environmentIntensity = 0.35;
  ts.renderer.toneMappingExposure = 1.0;
  ts.setLook?.({ glow: 0.16, glowFrom: 1.4, vignette: 0.45, tint: "#f1e6ff" });
  const world = bakedWorld(ts, "space", { eye: [0, 14, 10], el: [-90, 50], mid: false, far: 0.72, ground: 1 });
  added.push(world.group);

  /* A white key from the player's side so the pieces read clearly, and a
     magenta rim from beyond so they stand off the dark. */
  scene.traverse((o) => {
    if (o.isHemisphereLight) { o.color.set("#e2d8ff"); o.groundColor.set("#3a1a66"); o.intensity = 0.45; }
    else if (o.isDirectionalLight) o.intensity *= 0.15;
  });
  ts.renderer.shadowMap.enabled = true;
  ts.renderer.shadowMap.type = THREE.PCFShadowMap;
  for (const tile of ts.tiles) tile.receiveShadow = true;
  /* A spotlight from so far off that it lights everyone alike, Zlegend and
     the cats too; its shadows are only for the board (focus). */
  const key = add(new THREE.SpotLight("#fbf4ff", 1.15, 0, 0.5, 0.25, 0));
  key.position.set(-4, 11, 6).setLength(44);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { near: 30, far: 58 });
  key.shadow.focus = 0.33;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  add(key.target);
  add(new THREE.SpotLight("#ffffff", 0));
  add(new THREE.PointLight("#ffffff", 0));
  const rim = add(new THREE.DirectionalLight(MAGENTA, 0.7));
  rim.position.set(3, 6, -10);

  /* Stars: still points on a far sphere, mostly white, some liliac and cyan. */
  {
    const count = 1100, pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
    const tints = [new THREE.Color("#ffffff"), new THREE.Color(LILIAC), new THREE.Color(CYAN), new THREE.Color("#ffd9f6")];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < count; i++) {
      const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = 55 + rnd() * 20;
      const s = Math.sqrt(1 - u * u);
      pos.set([Math.cos(a) * s * r, u * r * 0.8 + 6, Math.sin(a) * s * r], i * 3);
      const t = tints[rnd() < 0.7 ? 0 : 1 + Math.floor(rnd() * 3)];
      const dim = 0.45 + rnd() * 0.55;
      col.set([t.r * dim, t.g * dim, t.b * dim], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    /* Added light, never painted over: a dim star painted after the violet
       glow under the board showed as a black speck there (seen on an iPhone).
       Added, a star can only brighten what is behind it. */
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    stars.renderOrder = -2;
    add(stars);
  }

  /* The crystals, their light painted on in Blender. */
  track(loadModel(`${HERE}/crystals.glb`)).then((gltf) => {
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const m = add(new THREE.Mesh(o.geometry, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
      m.material.color.setScalar(1.7);
      m.applyMatrix4(o.matrixWorld);
      m.matrixAutoUpdate = false;
      ts.bringIn?.(m);
    });
    ts.wake?.();
  }).catch(() => {});

  const cats = [];
  track(loadModel(`${HERE}/cat.glb`)).then((gltf) => {
    CATS.forEach(({ at, size, coat }, i) => {
      const cat = cloneSkinned(gltf.scene), bones = {};
      cat.traverse((o) => {
        if (o.isBone) bones[o.name] = { o, rest: o.quaternion.clone() };
        if (!o.isMesh) return;
        o.material = o.material.clone();
        o.material.color.set(coat);
        o.frustumCulled = false;
      });
      cat.scale.setScalar(size);
      cats.push({ cat, bones, base: new THREE.Vector3(...at), phase: i * 1.7 });
      add(cat);
      ts.bringIn?.(cat);
    });
    ts.wake?.();
  }).catch(() => {});
  const turned = new THREE.Quaternion(), euler = new THREE.Euler();
  const bend = (b, x, y, z) => b?.o.quaternion.copy(b.rest).multiply(turned.setFromEuler(euler.set(x, y, z)));

  const zlegend = buildZlegend(ts);

  let t = 0;
  return {
    zlegend,
    update(dt) {
      t += dt;
      const room = ts.camera.aspect > 1 ? 0 : TALL_ROOM;
      if (ts.bossRoom !== room) ts.setBossRoom(room);
      world.update(dt);
      zlegend.update(dt);
      /* A slow bob and a lazy roll, like floating in water. */
      for (const { cat, bones, base, phase } of cats) {
        cat.position.set(base.x + Math.sin(t * 0.13 + phase) * 0.5, base.y + Math.sin(t * 0.4 + phase) * 0.3, base.z);
        cat.rotation.set(-0.5 + Math.sin(t * 0.21 + phase) * 0.25, Math.sin(t * 0.17 + phase * 2) * 0.6, Math.sin(t * 0.24 + phase) * 0.45);
        const p = Math.sin(t * 1.1 + phase);
        bend(bones.armL, p * 0.25, 0, 0); bend(bones.armR, -p * 0.25, 0, 0);
        bend(bones.legL, -p * 0.2, 0, 0); bend(bones.legR, p * 0.2, 0, 0);
        bend(bones.tail0, 0, 0, p * 0.25); bend(bones.tail1, 0, 0, Math.sin(t * 1.1 + phase - 0.9) * 0.4);
      }
      /* Pieces cast shadows; ones added later are picked up as they appear. */
      for (const e of ts.pieces.values()) {
        if (e.casts) continue;
        e.model.traverse((o) => { if (o.isMesh && !o.userData.tiny && !o.material.transparent) o.castShadow = true; });
        e.casts = true;
      }
    },
    dispose() { zlegend.dispose(); for (const o of added) scene.remove(o); },
  };
}
