/* Lightens scenery models in place: fewer triangles where the shape barely
   changes, and only the points still used. The demon's realm stands them at
   the edge of the picture, where a statue is a few hundred dots tall and had
   28,000 triangles.

     node scripts/lighten-models.mjs <model id> ... [--error=0.006]

   `error` is how far the shape may stray, as a share of its size. A model
   already lightened is left alone (asset.extras.lightened). */
import fs from "node:fs";
import { MeshoptSimplifier } from "../node_modules/three/examples/jsm/libs/meshopt_simplifier.module.js";

const args = process.argv.slice(2);
const error = Number(args.find((a) => a.startsWith("--error="))?.slice(8) ?? 0.006);
await MeshoptSimplifier.ready;

const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
for (const id of args.filter((a) => !a.startsWith("--"))) {
  const dir = new URL(`../public/tactica/models/${id}/`, import.meta.url), file = new URL(`${id}.gltf`, dir);
  const j = JSON.parse(fs.readFileSync(file, "utf8"));
  if (j.asset.extras?.lightened) { console.log(id, "already done"); continue; }
  const binFile = new URL(j.buffers[0].uri, dir), bin = fs.readFileSync(binFile);
  const read = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = a.count * WIDTH[a.type];
    const Kind = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType];
    if (!Kind || v.byteStride) throw new Error(`${id}: a layout this script doesn't read`);
    const at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return new Kind(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + n * Kind.BYTES_PER_ELEMENT));
  };
  const accessors = [], bufferViews = [], chunks = [];
  let size = 0, before = 0, after = 0;
  const add = (array, type, componentType, target, bounds) => {
    const bytes = Buffer.from(array.buffer);
    bufferViews.push({ buffer: 0, byteOffset: size, byteLength: bytes.length, target });
    chunks.push(bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4));
    size += Math.ceil(bytes.length / 4) * 4;
    accessors.push({ bufferView: bufferViews.length - 1, componentType, count: array.length / WIDTH[type], type, ...bounds });
    return accessors.length - 1;
  };
  for (const p of j.meshes.flatMap((m) => m.primitives)) {
    const index = new Uint32Array(read(p.indices)), names = Object.keys(p.attributes);
    const data = Object.fromEntries(names.map((n) => [n, read(p.attributes[n])]));
    const count = data.POSITION.length / 3, looks = new Float32Array(count * 5);
    for (let i = 0; i < count; i++) {
      looks.set(data.NORMAL.subarray(i * 3, i * 3 + 3), i * 5);
      looks.set(data.TEXCOORD_0.subarray(i * 2, i * 2 + 2), i * 5 + 3);
    }
    const [lighter] = MeshoptSimplifier.simplifyWithAttributes(index, data.POSITION, 3, looks, 5, [0.05, 0.05, 0.05, 0.2, 0.2], null, 0, error, []);
    before += index.length / 3;
    after += lighter.length / 3;
    const to = new Map(), out = lighter.map((v) => { if (!to.has(v)) to.set(v, to.size); return to.get(v); });
    for (const n of names) {
      const type = j.accessors[p.attributes[n]].type, w = WIDTH[type], kept = new Float32Array(to.size * w);
      for (const [from, at] of to) kept.set(data[n].subarray(from * w, from * w + w), at * w);
      const axis = (pick) => [0, 1, 2].map((k) => { let b = kept[k]; for (let i = k; i < kept.length; i += 3) b = pick(b, kept[i]); return b; });
      p.attributes[n] = add(kept, type, 5126, 34962, n === "POSITION" ? { min: axis(Math.min), max: axis(Math.max) } : {});
    }
    p.indices = to.size > 65535 ? add(out, "SCALAR", 5125, 34963) : add(Uint16Array.from(out), "SCALAR", 5123, 34963);
  }
  const packed = Buffer.concat(chunks);
  j.accessors = accessors;
  j.bufferViews = bufferViews;
  j.buffers[0].byteLength = packed.length;
  j.asset.extras = { ...j.asset.extras, lightened: error };
  fs.writeFileSync(binFile, packed);
  fs.writeFileSync(file, JSON.stringify(j, null, 2));
  console.log(`${id}: ${before} -> ${after} triangles, ${Math.round(bin.length / 1024)} -> ${Math.round(packed.length / 1024)} KB`);
}
