/* The worlds' real textures and skies (public/tactica/env/, public domain,
   fetched by scripts/fetch-tactica-art.mjs; credits in CREDITS.txt there).
   Each scene is built at once with plain materials, and the art is laid on
   as it arrives, so nothing waits on the network. */
import * as THREE from "three";
import { SKY_RANGES } from "./skyRanges.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

const textureLoader = new THREE.TextureLoader();

/* Everything still loading, so a scene can wait for its art before it is
   shown: a texture that arrives after the first frame makes its material
   rebuild its shader, a visible hitch on a phone. */
const inflight = new Set();
/** Counts `promise` as art still loading until it settles. */
export function track(promise) {
  inflight.add(promise);
  promise.catch(() => {}).finally(() => inflight.delete(promise));
  return promise;
}
/** Resolves once nothing is loading (or after `ms`, whichever is first):
 *  whether everything made it. */
export async function artSettled(ms = 6000) {
  const end = performance.now() + ms;
  while (inflight.size && performance.now() < end) {
    await Promise.race([Promise.allSettled([...inflight]), new Promise((r) => setTimeout(r, Math.max(0, end - performance.now())))]);
    await new Promise((r) => setTimeout(r, 0));
  }
  return !inflight.size;
}
const textures = new Map();

/** A texture from a world's folder ("bin", "ice", ...), tiled `repeat`
 *  times. Colour maps (`color`) are read as sRGB, the rest as data. The
 *  file is fetched once; each call gets its own copy, so repeats can
 *  differ. */
export function art(world, name, repeat = 1, color = name.endsWith("_diff")) {
  const url = `/tactica/env/${world}/${name}.webp`;
  if (!textures.has(url)) textures.set(url, textureLoader.loadAsync(url).catch(() => null));
  return track(textures.get(url).then((base) => {
    if (!base) return null;
    const t = base.clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    const [rx, ry] = Array.isArray(repeat) ? repeat : [repeat, repeat];
    t.repeat.set(rx, ry);
    t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }));
}

/** Lays a texture set ("wall" -> wall_diff, wall_nor, wall_rough) on a
 *  material when it arrives. `tint` multiplies the colour map. */
export function dress(material, world, prefix, { repeat = 1, maps = ["diff", "nor", "rough"], normal = 1, tint = null } = {}) {
  const slots = { diff: "map", nor: "normalMap", rough: "roughnessMap", glow: "emissiveMap" };
  for (const m of maps) {
    track(art(world, `${prefix}_${m}`, repeat, m === "diff" || m === "glow").then((t) => {
      if (!t) return;
      material[slots[m]] = t;
      if (m === "diff") material.color.set(tint ?? "#ffffff");
      if (m === "nor") material.normalScale.set(normal, normal);
      if (m === "rough") material.roughness = 1;
      material.needsUpdate = true;
    }));
  }
  return material;
}

const skies = new Map();
/** Starts downloading a world's sky, once. */
export function fetchSky(world) {
  if (!skies.has(world)) skies.set(world, readSky(world).catch(() => { skies.delete(world); return null; }));
  return skies.get(world);
}
/* A sky's light as an ordinary picture, a tenth of the .hdr it was made from
   (scripts/tactica-webp.py): each step from 0 to 255 is the same number of
   stops brighter, over the range in SKY_RANGES. Only reflections are made from
   it, so nothing finer shows. */
async function readSky(world) {
  const img = await new THREE.ImageLoader().loadAsync(`/tactica/env/${world}/sky.webp`);
  const w = img.width, h = img.height, canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  pen.drawImage(img, 0, 0);
  const seen = pen.getImageData(0, 0, w, h).data, [from, to] = SKY_RANGES[world];
  const light = Uint16Array.from({ length: 256 }, (_, i) => THREE.DataUtils.toHalfFloat(2 ** (from + ((to - from) * i) / 255)));
  const one = THREE.DataUtils.toHalfFloat(1), data = new Uint16Array(w * h * 4);
  for (let i = 0; i < data.length; i += 4) { data[i] = light[seen[i]]; data[i + 1] = light[seen[i + 1]]; data[i + 2] = light[seen[i + 2]]; data[i + 3] = one; }
  /* As three.js's own .hdr reader makes them. */
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.colorSpace = THREE.LinearSRGBColorSpace;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.flipY = true;
  t.needsUpdate = true;
  return t;
}
/** A world's sky: used for the scene's reflections and light, and, with
 *  `background`, shown behind everything. `intensity` dims the shown sky. */
export function sky(ts, world, { background = false, intensity = 1, blur = 0 } = {}) {
  return track(fetchSky(world).then((hdr) => {
    if (!hdr || !ts.renderer) return;
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    /* Its reflections, worked out once for each renderer. */
    const { skies: ready } = ts.kit;
    if (!ready.has(world)) {
      const pmrem = new THREE.PMREMGenerator(ts.renderer);
      ready.set(world, pmrem.fromEquirectangular(hdr).texture);
      pmrem.dispose();
    }
    ts.scene.environment = ready.get(world);
    if (background) {
      ts.scene.background = hdr;
      ts.scene.backgroundIntensity = intensity;
      ts.scene.backgroundBlurriness = blur;
    }
    ts.wake?.();
  }));
}

/** A model loader that also reads meshopt-compressed models (the bosses, the
 *  characters and the ground of each world are packed that way). */
export const glbLoader = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const early = new Map();
/** Starts downloading a model before there is a scene to put it in. */
export function fetchModel(url) {
  if (early.has(url)) return;
  early.set(url, glbLoader().loadAsync(url));
  early.get(url).catch(() => {});
}
/** A model for one scene to keep: the one already on its way, if there is. */
export function loadModel(url) {
  const coming = early.get(url), load = () => glbLoader().loadAsync(url);
  early.delete(url);
  return coming ? coming.catch(load) : load();
}
const gltfLoader = glbLoader();
const models = new Map();
/** A photographed 3D model from public/tactica/models/<id>/, fetched once.
 *  Resolves to a template resting on y = 0, centred, at its real size
 *  (userData.size, in metres), or null if it could not load. */
export function model(id) {
  if (!models.has(id)) {
    /* Poly Haven props are folder/folder.gltf; others are named in full. */
    const url = id.includes(".") ? `/tactica/models/${id}` : `/tactica/models/${id}/${id}.gltf`;
    models.set(id, gltfLoader.loadAsync(url).then((gltf) => {
      const root = gltf.scene;
      /* Some models carry several levels of detail (name_LOD0, _LOD1...),
         all visible at once. Keep one: LOD1, half the detail, is plenty
         for scenery. */
      const lods = [];
      root.traverse((o) => { const m = /_LOD(\d+)$/.exec(o.name); if (m) lods.push([o, +m[1]]); });
      if (lods.length > 1) {
        const keep = lods.some(([, n]) => n === 1) ? 1 : 0;
        for (const [o, n] of lods) if (n !== keep) o.removeFromParent();
      }
      const box = new THREE.Box3().setFromObject(root);
      root.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
      const holder = new THREE.Group();
      holder.add(root);
      holder.userData.size = box.getSize(new THREE.Vector3());
      root.traverse((o) => {
        if (!o.isMesh) return;
        /* Real refracting glass (the wine bottles) makes three.js draw the
           whole scene a second time, every frame it is on screen: twice
           the work for a few small bottles. Plain see-through tinted glass
           looks the same at this size. */
        for (const m of [o.material].flat()) {
          if (!(m?.transmission > 0)) continue;
          m.transmission = 0;
          m.transparent = true;
          m.opacity = Math.min(m.opacity ?? 1, 0.6);
          m.depthWrite = false;
          m.needsUpdate = true;
        }
        o.castShadow = o.receiveShadow = true;
        for (const k of ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap"]) if (o.material[k]) o.material[k].anisotropy = 4;
      });
      return holder;
    }).catch(() => null));
  }
  return models.get(id);
}

const tinted = new Map();
/** Puts a copy of a model into `parent` as soon as it has loaded, scaled so
 *  its longest side is `size`, at `at`, turned by `rot`. `tint` multiplies
 *  its colours (snow on rocks, soot in the volcano). Returns the holder at
 *  once, so it can be moved before the model arrives. */
export function prop(ts, parent, id, { size = 1, at = [0, 0, 0], rot = [0, 0, 0], tint = null, sink = 0, upright = false, flip = false, part = null, env = null, casts = true } = {}) {
  const holder = new THREE.Group();
  holder.position.set(...at);
  holder.rotation.set(...rot);
  parent.add(holder);
  track(model(id).then((tpl) => {
    if (!tpl) return;
    const copy = tpl.clone(true);
    /* `part`: some files hold several variants in one spot (four bottles,
       four tins); keep only the one named. */
    /* `casts`: scenery whose shadow lands on nothing that shows one (only the
       board and the characters do) needn't be drawn into the shadows. */
    if (!casts) copy.traverse((o) => { o.castShadow = false; });
    if (part) copy.traverse((o) => { if (o.isMesh && !o.name.startsWith(part)) o.visible = false; });
    const s = tpl.userData.size, long = Math.max(s.x, s.y, s.z);
    copy.scale.setScalar(size / long);
    /* `upright` stands its longest side up (a sword); `flip` turns it over. */
    if (upright && s.x === long) copy.rotation.z = Math.PI / 2;
    else if (upright && s.z === long) copy.rotation.x = Math.PI / 2;
    if (flip) copy.rotation.x += Math.PI;
    const wrap = new THREE.Group();
    wrap.add(copy);
    wrap.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(wrap);
    copy.position.set(-(b.min.x + b.max.x) / 2, -b.min.y - sink * size, -(b.min.z + b.max.z) / 2);
    /* `tint` multiplies its colours; `env` sets how strongly it reflects the
       sky (a dark bin wants its rubbish dull, not chrome). */
    if (tint || env != null) {
      copy.traverse((o) => {
        if (!o.isMesh) return;
        const key = `${o.material.uuid}|${tint}|${env}`;
        if (!tinted.has(key)) {
          const m = o.material.clone();
          if (tint) m.color.multiply(new THREE.Color(tint));
          if (env != null) m.envMapIntensity = env;
          tinted.set(key, m);
        }
        o.material = tinted.get(key);
      });
    }
    holder.add(wrap);
    ts.wake?.();
  }));
  return holder;
}

