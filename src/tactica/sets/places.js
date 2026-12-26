/* The smaller places: where each bot plays, and where the famous games
   happened. Each is lit once in Blender (scripts/tactica-places.py) and kept
   as pictures, like the Chess Run's worlds (baked.js), so a whole hall costs
   three or four draws. What moves is a little dust, snow or fire in the air:
   one draw more.

   dressPlace(tacticaScene, id) returns { update(dt), dispose() }. */
import * as THREE from "three";
import { setFlies, setWind } from "../sound.js";
import { sky } from "./art.js";
import { bakedWorld } from "./baked.js";

/* A room's walls: each point of the picture is laid where a line from the
   middle of the room meets them, so they stay put as the camera moves. */
export const inRoom = ([x0, y0, z0], [x1, y1, z1]) => (dir, eye) => {
  const reach = (d, e, a, b) => (Math.abs(d) < 1e-6 ? Infinity : ((d > 0 ? b : a) - e) / d);
  const k = Math.min(reach(dir.x, eye[0], x0, x1), reach(dir.y, eye[1], y0, y1), reach(dir.z, eye[2], z0, z1));
  return new THREE.Vector3(...eye).addScaledVector(dir, k);
};

/* eye, el: as in tactica-worlds.py's PLACES. room: its corners. sky: whose
   photographed sky the pieces reflect (none: a plain lit room). key, fill,
   rim: the light on the pieces. air: what drifts in it. */
export const PLACES = {
  /* The bots' (bots.js). */
  alley: {
    eye: [0, 5, 3], el: [-42, 52], room: [[-52, -22, -37], [90, 120, 60]], sky: "bin", flies: true,
    key: ["#ffd9ae", 1.5, [-5, 11, 6]], rim: ["#9fb8ff", 0.9, [4, 8, -9]], ambient: ["#ffe2c4", "#2a2420", 0.5], env: 0.4,
    look: { glow: 0.3, glowFrom: 1.2, vignette: 0.45, tint: "#fff3e4" }, air: { colour: "#ffd9a0", size: 0.05, count: 90, rise: 0.1, drift: 0.25, opacity: 0.5 },
  },
  cave: {
    eye: [0, 4, 3], el: [-12, 60], mid: true, sky: "ice", wind: 0.25, ground: 0.42, far: 0.9,
    key: ["#eaf4ff", 1.2, [-4, 12, 6]], rim: ["#ffd0a0", 1.1, [4, 6, -10]], ambient: ["#d6ecff", "#2c5a78", 0.6], env: 0.5,
    look: { glow: 0.12, glowFrom: 1.4, vignette: 0.55, tint: "#eef5ff" }, air: { colour: "#eef8ff", size: 0.07, count: 220, rise: -0.45, drift: 0.3, opacity: 0.7 },
  },
  hoard: {
    eye: [0, 4, 3], el: [-12, 56], mid: true, sky: "volcano",
    key: ["#ffdca8", 1.5, [-4, 11, 6]], rim: ["#ff6a2a", 1.8, [3, 6, -10]], ambient: ["#ffd9b0", "#5a2a10", 0.5], env: 0.5,
    look: { glow: 0.42, glowFrom: 1.05, vignette: 0.55, tint: "#ffeeda" }, air: { colour: "#ffa040", size: 0.07, count: 160, rise: 0.8, drift: 0.4, opacity: 0.9, glow: true },
  },
  throne: {
    eye: [0, 5, 3], el: [-60, 52], room: [[-37, -0.7, -90], [37, 63, 43]], sky: "demon", wind: 0.15,
    key: ["#ffe0d0", 1.35, [-4, 11, 6]], rim: ["#ff3a3a", 1.6, [3, 7, -10]], ambient: ["#cdb6e0", "#3a1420", 0.5], env: 0.5,
    look: { glow: 0.4, glowFrom: 1.05, vignette: 0.6, tint: "#ffeaea" }, air: { colour: "#ff8a4a", size: 0.05, count: 130, rise: 0.35, drift: 0.2, opacity: 0.7, glow: true },
  },
  moon: {
    eye: [0, 3, 4], el: [-9, 50], mid: true,
    key: ["#fff6ea", 2.0, [-8, 8, 5]], rim: ["#58c8ff", 1.1, [5, 5, -9]], ambient: ["#d8ceff", "#4a3a6a", 0.42], env: 0.4,
    look: { glow: 0.3, glowFrom: 1.2, vignette: 0.5, tint: "#f3ecff" },
  },
  /* The memories' (memories.js). */
  opera: { eye: [0, 6, 3], el: [-62, 50], room: [[-46, -17, -88], [46, 60, 42]], memory: true, key: ["#ffe2b8", 0.9, [-4, 11, 6]] },
  cafe: { eye: [0, 6, 3], el: [-62, 50], room: [[-46, -17, -56], [46, 44, 42]], memory: true, key: ["#ffd9a0", 0.9, [-4, 11, 6]] },
  club: { eye: [0, 6, 3], el: [-62, 50], room: [[-46, -17, -56], [46, 44, 42]], memory: true, key: ["#e2ecff", 0.9, [-4, 11, 6]] },
  roads: { eye: [0, 3, 4], el: [-9, 50], mid: true, memory: true, key: ["#cfdcff", 0.9, [-4, 11, 6]] },
};

/* A memory is a place half remembered: dimmer, bluer, with light drifting
   up through it. */
const MEMORY = {
  far: 1.05, ground: 1, tint: "#cfdaf2", sight: 1.5, rim: ["#9fc8ff", 1.0, [3, 7, -10]], ambient: ["#bcd0ff", "#1a2036", 0.45], env: 0.4,
  look: { glow: 0.5, glowFrom: 0.85, vignette: 0.7, tint: "#d6e2ff" }, air: { colour: "#bcdcff", size: 0.06, count: 220, rise: 0.3, drift: 0, opacity: 0.6, glow: true },
};

function softDot() {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d"), grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

/* Specks in the air round the board, wrapping round as they drift. */
function specks({ colour, size, count, rise, drift, opacity, glow = false }) {
  const pos = new Float32Array(count * 3), BOX = 15, LOW = -1, HIGH = 10;
  const all = Array.from({ length: count }, () => ({ x: (Math.random() - 0.5) * 2 * BOX, y: LOW + Math.random() * (HIGH - LOW), z: (Math.random() - 0.5) * 2 * BOX, s: 0.4 + Math.random() * 0.8, ph: Math.random() * 6.28 }));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const points = new THREE.Points(g, new THREE.PointsMaterial({ map: softDot(), color: colour, size, transparent: true, opacity, depthWrite: false, fog: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending }));
  points.frustumCulled = false;
  let t = 0;
  const update = (dt) => {
    t += dt;
    for (let i = 0; i < count; i++) {
      const f = all[i];
      f.y += dt * rise * f.s;
      if (f.y > HIGH) f.y = LOW; else if (f.y < LOW) f.y = HIGH;
      f.x += dt * drift * f.s;
      if (f.x > BOX) f.x = -BOX;
      pos[i * 3] = f.x + Math.sin(t * 0.8 + f.ph) * 0.35;
      pos[i * 3 + 1] = f.y;
      pos[i * 3 + 2] = f.z + Math.cos(t * 0.6 + f.ph) * 0.35;
    }
    g.attributes.position.needsUpdate = true;
  };
  update(0);
  return { points, update };
}

export function dressPlace(ts, id) {
  const place = PLACES[id].memory ? { ...MEMORY, ...PLACES[id] } : PLACES[id];
  const { sight = 0.5, eye, el, room, mid = false, far = 1, ground = 1, tint = "#ffffff", key, rim, ambient, env, look, air } = place;
  const scene = ts.scene;
  scene.background = new THREE.Color("#07080c");
  scene.fog = new THREE.FogExp2("#07080c", 0);
  scene.environmentIntensity = env;
  if (place.sky) sky(ts, place.sky);
  const world = bakedWorld(ts, id, { eye, el, mid, far, ground, tint, ...(room && { at: inRoom(...room) }) });
  scene.traverse((o) => {
    if (o.isHemisphereLight) { o.color.set(ambient[0]); o.groundColor.set(ambient[1]); o.intensity = ambient[2]; }
    else if (o.isDirectionalLight) o.intensity *= 0.15;
  });
  ts.renderer.shadowMap.enabled = true;
  ts.renderer.shadowMap.type = THREE.PCFShadowMap;
  ts.renderer.toneMappingExposure = 1;
  for (const tile of ts.tiles) tile.receiveShadow = true;
  scene.traverse((o) => { if (o.isMesh && o.geometry?.type === "BoxGeometry" && o.position.y < -0.1) o.receiveShadow = true; });
  /* The same kinds of light as in the bin (trashBin.js), and a fog that hides
     nothing: a character's shaders are made for the lights around it, so the
     menu has already built the ones used here. With others, a place took
     three times as long to open. */
  const keyLight = new THREE.SpotLight(key[0], key[1], 0, 0.36, 0.25, 0);
  keyLight.position.set(...key[2]).setLength(24);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  Object.assign(keyLight.shadow.camera, { near: 10, far: 40 });
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  const rimLight = new THREE.DirectionalLight(rim[0], rim[1]);
  rimLight.position.set(...rim[2]);
  scene.add(keyLight, keyLight.target, rimLight, new THREE.SpotLight("#ffffff", 0), new THREE.PointLight("#ffffff", 0));
  ts.setLook?.(look);
  /* The whole-board view sits low enough to see the place behind the board. */
  ts.setBossRoom(sight);
  const dust = air && specks(air);
  if (dust) scene.add(dust.points);
  setFlies(!!place.flies);
  setWind(!!place.wind, place.wind);

  /* The characters cast shadows; ones added later are picked up as they appear. */
  const castAll = () => {
    for (const e of ts.pieces.values()) {
      if (e.casts) continue;
      e.model.traverse((o) => { if (o.isMesh && !o.userData.tiny && !o.material.transparent) o.castShadow = true; });
      e.casts = true;
    }
  };
  return {
    update(dt) {
      world.update(dt);
      dust?.update(dt);
      castAll();
    },
    dispose() {
      setWind(false);
      setFlies(true);
    },
  };
}
