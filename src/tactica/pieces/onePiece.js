/* A character drawn in one go. Its wood, paint, metal and leather used to be
   up to eight materials, so eight draws, and as many again for its shadow: a
   busy board spent most of every frame on that. Here they are one material,
   and what made them different (how rough, how metallic, how varnished) is
   kept in the points of the shape itself. It looks the same.

   The same shape also carries lighter versions of itself, as extra lists of
   triangles over the same points: a slightly lighter one for when it is small
   on the screen, and a rough one for its shadow, where a pawn is about sixty
   dots wide. */
import * as THREE from "three";
import { MeshoptSimplifier } from "three/examples/jsm/libs/meshopt_simplifier.module.js";

/* How far the lighter versions may stray from the real shape, in the model's
   units (a square is about 1.3 of them). */
const FAR_ERROR = 0.004, SHADOW_ERROR = 0.02;
/* How much the way the surface faces counts, then its colours. Less for the
   first and the rook's battlements come out visibly dented. */
const FAR_LOOK = [0.6, 0.6, 0.6, 0.05, 0.05, 0.05];
/* The lighter one is used once a character is drawn smaller than this: the
   height of one model unit, in pixels on the screen. */
const FAR_PX = 190;

let simplifier = null;
/** Resolves once the lighter versions can be made. Never rejects: without
 *  them, characters are drawn in full everywhere. */
export const simplifierReady = MeshoptSimplifier.supported
  ? MeshoptSimplifier.ready.then(() => { simplifier = MeshoptSimplifier; }, () => {})
  : Promise.resolve();

/* aFinish: roughness, metalness (or -1 for wood, which wears the grain, and
   -0.25 for a blade), varnish, and the varnish's own roughness. A blade is
   half metal and gives off a little light of its own: lit from behind, as
   the ones facing you are, it would be a black shape. */
const BLADE = -0.25;
const VERTEX = [
  ["#include <common>", "#include <common>\nattribute vec4 aFinish;\nvarying vec4 vFinish;"],
  ["#include <begin_vertex>", "#include <begin_vertex>\nvFinish = aFinish;"],
];
/* A skin (skins.js) changes only the wood and the metal, through these few
   numbers and its own picture in place of the grain, so every skin is drawn by
   the same shader as plain wood: none has to be built when one is put on. The
   team's rings are paint, which no skin touches. Where a skin's picture is
   strongly coloured it can glow (the cracks in lava). */
const GRAIN = ["#include <map_fragment>", `vec3 skinLit = vec3(0.0);
if (vFinish.y < -0.5) {
  vec3 grain = texture2D(map, vMapUv).rgb;
  diffuseColor.rgb *= grain * skinWood;
  skinLit = skinGlow * smoothstep(0.2, 0.55, max(grain.r, max(grain.g, grain.b)) - min(grain.r, min(grain.g, grain.b)));
}`];
const METAL = ["#include <color_fragment>", `#include <color_fragment>
if (vFinish.y > 0.5 && skinMetal.r >= 0.0) diffuseColor.rgb = skinMetal * max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));`];
const VARYING = ["#include <common>", "#include <common>\nvarying vec4 vFinish;\nuniform vec3 skinWood;\nuniform vec3 skinMetal;\nuniform vec3 skinGlow;\nuniform vec2 skinFinish;"];
/** What a skin sets: a tint for the wood, the metal's colour, the glow's, and
 *  how rough and how varnished the wood is. Below zero: as it was. */
export const skinNumbers = ({ wood = [1, 1, 1], metal = [-1, -1, -1], glow = [0, 0, 0], finish = [-1, -1] } = {}) => ({
  skinWood: { value: new THREE.Vector3(...wood) }, skinMetal: { value: new THREE.Vector3(...metal) },
  skinGlow: { value: new THREE.Vector3(...glow) }, skinFinish: { value: new THREE.Vector2(...finish) },
});
const PLAIN = skinNumbers();
const patch = (source, swaps) => swaps.reduce((s, [from, to]) => s.replace(from, () => to), source);

/* A line of light round a dark character's edge, so it stands out from a dark
   square or a dark world seen from high above. Light wood needs none. */
const EDGE = `float pieceDark = 1.0 - smoothstep(0.03, 0.22, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
totalEmissiveRadiance += vec3(0.50, 0.36, 0.30) * pieceDark * pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.4) * (0.55 + 0.45 * normal.y);`;

export class PieceMaterial extends THREE.MeshPhysicalMaterial {
  constructor(params) {
    super({ vertexColors: true, clearcoat: 1, ...params });
    this.isPieceMaterial = true;
    this.skin = PLAIN;
  }
  copy(source) {
    super.copy(source);
    this.skin = source.skin ?? PLAIN;
    return this;
  }
  onBeforeCompile(shader) {
    Object.assign(shader.uniforms, this.skin);
    shader.vertexShader = patch(shader.vertexShader, VERTEX);
    shader.fragmentShader = patch(shader.fragmentShader, [
      VARYING, GRAIN, METAL,
      ["#include <roughnessmap_fragment>", "bool skinned = vFinish.y < -0.5 && skinFinish.x >= 0.0;\nfloat roughnessFactor = skinned ? skinFinish.x : vFinish.x;"],
      ["#include <metalnessmap_fragment>", "bool blade = vFinish.y < -0.1 && vFinish.y > -0.5;\nfloat metalnessFactor = blade ? 0.45 : max(vFinish.y, 0.0);"],
      ["#include <emissivemap_fragment>", "totalEmissiveRadiance += skinLit;\nif (blade) totalEmissiveRadiance += diffuseColor.rgb * 0.34;\n" + EDGE],
      ["#include <lights_physical_fragment>", THREE.ShaderChunk.lights_physical_fragment
        .replace("material.clearcoat = clearcoat;", "material.clearcoat = skinned ? skinFinish.y : vFinish.z;")
        .replace("material.clearcoatRoughness = clearcoatRoughness;", "material.clearcoatRoughness = vFinish.w;")],
    ]);
  }
  customProgramCacheKey() { return "tactica-piece"; }
}

/** The films' cel-shaded material for a character made this way. */
export class PieceToonMaterial extends THREE.MeshToonMaterial {
  constructor({ skin = PLAIN, ...params } = {}) { super({ vertexColors: true, ...params }); this.skin = skin; }
  copy(source) {
    super.copy(source);
    this.skin = source.skin ?? PLAIN;
    return this;
  }
  onBeforeCompile(shader) {
    Object.assign(shader.uniforms, this.skin);
    shader.vertexShader = patch(shader.vertexShader, VERTEX);
    shader.fragmentShader = patch(shader.fragmentShader, [VARYING, GRAIN, METAL, ["#include <emissivemap_fragment>", "totalEmissiveRadiance += skinLit;"]]);
  }
  customProgramCacheKey() { return "tactica-piece-toon"; }
}

const materials = new Map();
/** The one material for characters with this wood grain. */
export function pieceMaterial(map) {
  if (!materials.has(map)) materials.set(map, new PieceMaterial({ map }));
  return materials.get(map);
}

/** Whether a mesh can be part of the one piece: solid, unlit by itself, and
 *  plain or wearing the character's own wood grain. */
export function canJoin(m, grain) {
  return m.isMeshStandardMaterial && !m.transparent && m.side === THREE.FrontSide && !m.flatShading
    && (!m.map || m.map === grain) && !m.normalMap && !m.roughnessMap && !m.metalnessMap && !m.aoMap && !m.emissiveMap
    && m.emissive.getHex() === 0 && m.envMapIntensity === 1;
}

/** Writes a material into the points of a shape that is about to join. */
export function bakeFinish(geometry, m) {
  const n = geometry.attributes.position.count, old = m.vertexColors ? geometry.attributes.color : null;
  const colour = new Float32Array(n * 3), finish = new Int8Array(n * 4);
  const f = [m.roughness, m.map ? -1 : m.userData.blade ? BLADE : m.metalness, m.clearcoat ?? 0, m.clearcoatRoughness ?? 0].map((v) => Math.round(v * 127));
  for (let i = 0; i < n; i++) {
    colour[i * 3] = m.color.r * (old ? old.getX(i) : 1);
    colour[i * 3 + 1] = m.color.g * (old ? old.getY(i) : 1);
    colour[i * 3 + 2] = m.color.b * (old ? old.getZ(i) : 1);
    finish.set(f, i * 4);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colour, 3));
  geometry.setAttribute("aFinish", new THREE.BufferAttribute(finish, 4, true));
}

/** Adds the lighter versions to a joined shape. `casts` is how many of its
 *  points, from the first, belong to parts big enough to cast a shadow. */
export function addLighter(geometry, casts) {
  /* What else must stay in place: its colours, or a picture painted on it. */
  const { position, normal } = geometry.attributes, look = geometry.attributes.color ?? geometry.attributes.uv, full = new Uint32Array(geometry.index.array);
  const ranges = { full: [0, full.length], far: [0, full.length], shadow: [0, full.length] };
  let lists = [full];
  /* The parts that cast come first, so their triangles do too. */
  let solid = 0;
  while (solid < full.length && full[solid] < casts) solid += 3;
  ranges.shadow = [0, solid];
  if (simplifier) {
    const looks = new Float32Array(position.count * 6);
    for (let i = 0; i < position.count; i++) {
      looks.set([normal.getX(i), normal.getY(i), normal.getZ(i), look.getX(i), look.getY(i), look.itemSize > 2 ? look.getZ(i) : 0], i * 6);
    }
    const [far] = simplifier.simplifyWithAttributes(full, position.array, 3, looks, 6, FAR_LOOK, null, 0, FAR_ERROR, ["ErrorAbsolute"]);
    const [shadow] = solid ? simplifier.simplify(full.slice(0, solid), position.array, 3, 0, SHADOW_ERROR, ["ErrorAbsolute", "Prune"]) : [full.slice(0, 0)];
    ranges.far = [full.length, far.length];
    ranges.shadow = [full.length + far.length, shadow.length];
    lists = [full, far, shadow];
  }
  const index = position.count > 65535 ? new Uint32Array(lists.reduce((n, l) => n + l.length, 0)) : new Uint16Array(lists.reduce((n, l) => n + l.length, 0));
  let at = 0;
  for (const l of lists) { index.set(l, at); at += l.length; }
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.setDrawRange(...ranges.full);
  geometry.userData.ranges = ranges;
}

const here = new THREE.Vector3(), size = new THREE.Vector2();
/** A character's joined mesh: draws whichever version of its shape suits. The
 *  shape is shared by every character of its kind, so each puts it back. */
export class PieceMesh extends THREE.SkinnedMesh {
  use(name) { this.geometry.setDrawRange(...this.geometry.userData.ranges[name]); }
  onBeforeRender(renderer, scene, camera) {
    here.setFromMatrixPosition(this.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    renderer.getDrawingBufferSize(size);
    const px = (size.y / 2) * camera.projectionMatrix.elements[5] * this.matrixWorld.getMaxScaleOnAxis() / Math.max(0.01, -here.z);
    this.use(px < FAR_PX ? "far" : "full");
  }
  onAfterRender() { this.use("full"); }
  onBeforeShadow() { this.use("shadow"); }
  onAfterShadow() { this.use("full"); }
}

/** Gives a boss (one skinned mesh, its points packed small) a lighter shape
 *  for its shadow only: his own is as many triangles as three characters. */
export function lighterShadow(mesh) {
  const g = mesh.geometry, p = g.attributes.position;
  if (!simplifier || !g.index) return;
  const at = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) at.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3);
  const full = new Uint32Array(g.index.array), [rough] = simplifier.simplify(full, at, 3, 0, 0.008, ["Prune"]);
  const index = new g.index.array.constructor(full.length + rough.length);
  index.set(full);
  index.set(rough, full.length);
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.setDrawRange(0, full.length);
  mesh.onBeforeShadow = () => g.setDrawRange(full.length, rough.length);
  mesh.onAfterShadow = () => g.setDrawRange(0, full.length);
}
