/* The characters as modelled in Blender (scripts/tactica-pieces.py, which
   writes public/tactica/pieces.glb). The builders in this folder still make
   the skeleton of named parts, the weapons and the animations; `carve` swaps
   the plain shapes on that skeleton for the modelled ones, so every attack
   plays exactly as before. If the file could not load, the characters stay
   as the builders made them. */
import * as THREE from "three";
import { glbLoader } from "../sets/art.js";
import { makeMats, shadowed } from "./pawn.js";
import { simplifierReady } from "./onePiece.js";

const URL = "/tactica/pieces.glb";
/* part name ("pawn_head") -> [{ look, geometry }]; "pawn_eyeR" -> position. */
let parts = null, spots = null, loading = null;

/* Each side's paint. Everything painted is one material and everything metal
   another, with the colours in the points themselves, so a character draws in
   fewer pieces than before. */
const PAINT = {
  white: { team: "#2563dc", finial: "#7a4524", brow: "#5b3517", groove: "#6b4524", felt: "#1f7a40" },
  black: { team: "#d3242f", finial: "#e2bd8a", brow: "#c99a68", groove: "#b98a5c", felt: "#1f7a40" },
};
const METAL = {
  white: { trim: "#e0ab3e", joint: "#b9bdc4" },
  black: { trim: "#cfd3dc", joint: "#9a9ea6" },
};
const TINT = { white: "#f3c98f", black: "#ffffff" };
/* The eyeballs, larger than the builders' (the knight's are already bigger). */
const EYE = { knight: 1.1 };

/** Loads the modelled characters once. Never rejects, and never holds the
 *  game up for more than `ms`. */
export function loadCarved(ms = 10000) {
  loading ??= glbLoader().loadAsync(URL).then((gltf) => {
    const p = new Map(), s = new Map();
    gltf.scene.updateMatrixWorld(true);
    for (const node of gltf.scene.children) {
      if (/_(eye|look)[RL]$/.test(node.name)) { s.set(node.name, node.position.clone()); continue; }
      const list = [];
      node.traverse((o) => { if (o.isMesh) list.push({ look: o.material.name, geometry: unpacked(o) }); });
      p.set(node.name, list);
    }
    parts = p;
    spots = s;
  }).catch(() => { loading = null; });
  return Promise.race([Promise.all([loading, simplifierReady]), new Promise((r) => setTimeout(r, ms))]);
}

/* The file is packed as small whole numbers; the game merges parts, which
   needs plain ones in the part's own space. */
function unpacked(mesh) {
  const src = mesh.geometry, g = new THREE.BufferGeometry();
  for (const [name, size] of [["position", 3], ["normal", 3], ["uv", 2], ["color", 3]]) {
    const a = src.attributes[name];
    if (!a) continue;
    const out = new Float32Array(a.count * size);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(out, size));
  }
  g.setIndex([...src.index.array]);
  g.applyMatrix4(mesh.matrixWorld);
  return g;
}

const looks = new Map();
function looksOf(colour) {
  if (!looks.has(colour)) {
    const wood = makeMats(colour).wood.clone();
    wood.vertexColors = true;
    wood.color.set(TINT[colour]);
    if (colour === "black") wood.color.setRGB(2.5, 1.45, 1.05);
    wood.roughness = 0.55;
    wood.clearcoat = 0.28;
    wood.clearcoatRoughness = 0.42;
    looks.set(colour, {
      wood,
      paint: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.6, clearcoat: 0.12, clearcoatRoughness: 0.4 }),
      metal: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.3 }),
    });
  }
  return looks.get(colour);
}

const painted = new Map();
/* A part's meshes, in one side's colours. */
function meshesOf(name, colour) {
  const key = name + "|" + colour;
  if (!painted.has(key)) {
    const kit = looksOf(colour);
    painted.set(key, (parts.get(name) ?? []).map(({ look, geometry }) => {
      if (look === "wood") return [geometry, kit.wood];
      const metal = METAL[colour][look], tint = new THREE.Color(metal ?? PAINT[colour][look]);
      const g = geometry.clone(), c = g.attributes.color;
      for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * tint.r, c.getY(i) * tint.g, c.getZ(i) * tint.b);
      return [g, metal ? kit.metal : kit.paint];
    }));
  }
  return painted.get(key).map(([g, m]) => shadowed(new THREE.Mesh(g, m)));
}

/** Puts the modelled shapes on a character fresh from its builder. */
export function carve(model, kind, colour) {
  if (!parts) return model;
  const swap = (node, part) => {
    if (!node || !parts.has(`${kind}_${part}`)) return;
    /* The plain shapes are meshes, or unnamed groups of them (a fist);
       joints, eyes and weapons all have names and stay. */
    for (const o of [...node.children]) if (o.isMesh || !o.name) o.removeFromParent();
    node.add(...meshesOf(`${kind}_${part}`, colour));
  };
  const at = (name) => model.getObjectByName(name);
  swap(at("body"), "body");
  swap(at("head"), "head");
  for (const side of ["R", "L"]) {
    swap(at("shoulder" + side), "upper");
    swap(at("elbow" + side), "fore");
    swap(at("hand" + side), "hand" + side);
    const eye = at("eye" + side), spot = spots.get(`${kind}_eye${side}`), look = spots.get(`${kind}_look${side}`);
    if (!eye || !spot) continue;
    eye.position.copy(spot);
    eye.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), look.clone().normalize());
    for (const o of [...eye.children]) {
      if (o.userData.eyeball) o.scale.multiplyScalar(EYE[kind] ?? 1.32);
      else o.removeFromParent();
    }
  }
  return model;
}
