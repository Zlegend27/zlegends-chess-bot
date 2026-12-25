/* The characters and what they hold, as modelled in Blender
   (scripts/tactica-pieces.py and tactica-weapons.py, which write
   public/tactica/pieces.glb and weapons.glb). The builders in this folder
   still make the skeleton of named parts and the animations; `carve` swaps
   the plain shapes on that skeleton for the modelled ones, so every attack
   plays exactly as before. If a file could not load, those shapes stay as
   the builders made them. */
import * as THREE from "three";
import { glbLoader } from "../sets/art.js";
import { makeMats, shadowed } from "./pawn.js";
import { simplifierReady } from "./onePiece.js";

const FILES = ["/tactica/pieces.glb", "/tactica/weapons.glb"];
/* part name ("pawn_head") -> [{ look, geometry }]; "pawn_eyeR" -> position. */
let parts = null, spots = null, loading = null;

/* Each side's paint. Everything painted is one material and everything metal
   another, with the colours in the points themselves, so a character draws in
   fewer pieces than before. */
const PAINT = {
  white: { team: "#2563dc", finial: "#7a4524", brow: "#5b3517", groove: "#6b4524", felt: "#1f7a40", shaft: "#6b3a1c", plank: "#8a5229", plank2: "#774421", leather: "#4a2814", ivory: "#f6ecd6" },
  black: { team: "#d3242f", finial: "#e2bd8a", brow: "#c99a68", groove: "#b98a5c", felt: "#1f7a40", shaft: "#c08a55", plank: "#5a3420", plank2: "#48281a", leather: "#8a5a34", ivory: "#f6ecd6" },
};
const METAL = {
  white: { trim: "#e0ab3e", joint: "#b9bdc4" },
  black: { trim: "#cfd3dc", joint: "#9a9ea6" },
};
/* Blades (onePiece.js gives them their shine). The bevels are a shade
   brighter than the flats, so an edge catches the eye from any side. */
const BLADE = { steel: "#aeb8c6", edge: "#f3f7fc", iron: "#59606d" };
const TINT = { white: "#f3c98f", black: "#ffffff" };
/* The eyeballs, larger than the builders' (the knight's are already bigger). */
const EYE = { knight: 1.1 };

/** Loads the modelled characters once. Never rejects, and never holds the
 *  game up for more than `ms`. */
export function loadCarved(ms = 10000) {
  loading ??= Promise.all(FILES.map((url) => glbLoader().loadAsync(url).catch(() => null))).then((files) => {
    const p = new Map(), s = new Map();
    for (const gltf of files) {
      if (!gltf) { loading = null; continue; }
      gltf.scene.updateMatrixWorld(true);
      for (const node of gltf.scene.children) {
        if (/_(eye|look)[RL]$/.test(node.name)) { s.set(node.name, node.position.clone()); continue; }
        const list = [];
        node.traverse((o) => { if (o.isMesh) list.push({ look: o.material.name, geometry: unpacked(o) }); });
        p.set(node.name, list);
      }
    }
    if (!p.size) return;
    parts = p;
    spots = s;
  });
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
    const blade = new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2 });
    blade.userData.blade = true;
    looks.set(colour, {
      wood, blade,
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
      const metal = METAL[colour][look], blade = BLADE[look], tint = new THREE.Color(metal ?? blade ?? PAINT[colour][look]);
      const g = geometry.clone(), c = g.attributes.color;
      for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * tint.r, c.getY(i) * tint.g, c.getZ(i) * tint.b);
      return [g, metal ? kit.metal : blade ? kit.blade : kit.paint];
    }));
  }
  return painted.get(key).map(([g, m]) => shadowed(new THREE.Mesh(g, m)));
}

/* What each hand holds: the builder's group, and the shape that goes in it. */
const HELD = {
  pawn: { sword: "sword", shield: "shield" }, knight: { gauntletR: "gauntlet", gauntletL: "gauntlet" },
  bishop: { katana: "katana" }, rook: { spear: "spear" }, queen: { staff: "staff" },
};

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
  for (const [node, part] of Object.entries(HELD[kind] ?? {})) {
    const held = at(node);
    if (!held || !parts.has(`${kind}_${part}`)) continue;
    /* The queen's light has a name, and stays. */
    for (const o of [...held.children]) if (!o.name) o.removeFromParent();
    held.add(...meshesOf(`${kind}_${part}`, colour));
  }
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
