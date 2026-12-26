/* One 3D renderer for all of Tactica, handed from screen to screen.

   Each mode used to make its own and throw it away on leaving. A new one
   starts from nothing: every shader (about 70 of them, and the phone builds
   them slowly) was built again on every tap from the menu into a game, and
   that was nearly all of the wait. Now the canvas and what the graphics card
   already holds move on to the next screen, which finds its shaders ready.
   It also means phones, which allow only a few 3D views at once, only ever
   see one. */
import * as THREE from "three";

let spare = null;

/** A renderer drawing on a canvas put inside `host`: the spare one if there
 *  is one still alive, or a new one. The kit ({ renderer, canvas, ... })
 *  also carries what the next scene can use again. */
export function takeRenderer(host) {
  let kit = spare;
  spare = null;
  if (kit?.renderer.getContext().isContextLost()) kit = null;
  if (!kit) {
    const canvas = document.createElement("canvas");
    canvas.className = "block size-full touch-none";
    /* The screen itself is multisampled only where FXAA isn't used (see
       setupPost): on a sharp phone screen it would cost every frame and
       smooth nothing the FXAA pass doesn't already. */
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: (window.devicePixelRatio || 1) < 1.5, powerPreference: "low-power" });
    /* Asking for a shader's error log makes the page wait for it to finish. */
    renderer.debug.checkShaderErrors = !!import.meta.env.DEV;
    kit = { renderer, canvas, skies: new Map(), sharpness: null, left: null };
  }
  const { renderer, canvas } = kit;
  renderer.setRenderTarget(null);
  renderer.setPixelRatio(kit.sharpness ?? Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  /* Shadows are redrawn every other frame (see scene.js loop), not every
     frame, and only the worlds that want them switch them on. */
  renderer.shadowMap.enabled = false;
  renderer.shadowMap.autoUpdate = false;
  renderer.localClippingEnabled = true;
  host.appendChild(canvas);
  return kit;
}

/** Hands the renderer back. `left` is what the scene leaves on the graphics
 *  card (see leftovers), let go once the next scene has taken what it shares. */
export function giveBack(kit, left) {
  const { renderer, canvas } = kit;
  canvas.remove();
  if (spare || kit.lost || renderer.getContext().isContextLost()) { retire(kit); return; }
  /* three.js throws a shader away with the last material that used it: one
     more use on the count keeps it for the next screen. */
  for (const program of renderer.info.programs ?? []) if (!program.kept) { program.kept = true; program.usedTimes++; }
  letGo(kit);
  kit.left = left;
  spare = kit;
}

/** Everything a scene has on the graphics card apart from the characters,
 *  which every screen uses. */
export function leftovers(scene, skip) {
  const found = new Set();
  const texture = (t) => { if (t?.isTexture && !t.isRenderTargetTexture) found.add(t); };
  texture(scene.background);
  const visit = (o) => {
    if (skip.has(o)) return;
    if (o.geometry) found.add(o.geometry);
    if (o.isInstancedMesh) found.add(o);
    for (const m of [o.material].flat()) if (m) for (const key in m) texture(m[key]);
    for (const child of o.children) visit(child);
  };
  visit(scene);
  return found;
}

/** Frees what the last scene left that this one (`inUse`) doesn't share. */
export function letGo(kit, inUse = null) {
  if (!kit.left) return;
  for (const thing of kit.left) if (!inUse?.has(thing)) thing.dispose();
  kit.left = null;
}

function retire(kit) {
  kit.renderer.dispose();
  kit.renderer.forceContextLoss();
}

/** Leaving Tactica: the phone gets its graphics memory back. */
export function dropRenderer() {
  if (!spare) return;
  retire(spare);
  spare = null;
}
