/* World 2, the icy lake: the board sits on a small floe of ice, a little
   bigger than the board, out on a dark lake in a blizzard. Other floes
   drift and bob around it, ice cliffs stand in the fog, snow drives across
   on the wind, and far off across the ice a polar bear watches.

   dressIcyLake(tacticaScene) returns the same controls as the bin, so the
   run can treat any world alike:
     update(dt), setSnow(), setIntense(on), setBoss(level), monster,
     omen(), dispose(). */
import * as THREE from "three";
import { setFlies, setWind, play as playSound } from "../sound.js";
import { buildPolarBear } from "./polarBear.js";
import { sky } from "./art.js";
import { bakedWorld } from "./baked.js";

function rng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function crackOnly() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  const r = rng(5);
  g.strokeStyle = "rgba(30,64,92,0.85)"; g.lineCap = "round";
  for (let k = 0; k < 8; k++) {
    let x = 256 + (r() - 0.5) * 120, y = 256 + (r() - 0.5) * 120;
    const a0 = r() * Math.PI * 2;
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 10; s++) { const a = a0 + (r() - 0.5) * 0.9; x += Math.cos(a) * 28; y += Math.sin(a) * 28; g.lineTo(x, y); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* Ripples for the water: wind-stretched swells drawn as heights, then
   turned into a tiling normal map, so the sky's light breaks up on it. */
function waterNormals(repeat) {
  const S = 256, r = rng(17);
  const h = new Float32Array(S * S);
  /* A sum of waves at different angles and sizes, all tiling. */
  const waves = Array.from({ length: 9 }, (_, i) => ({ kx: Math.round(1 + r() * 5) * (r() < 0.5 ? -1 : 1), ky: Math.round(1 + r() * 9), amp: 1 / (1 + i * 0.6), ph: r() * 6.28 }));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = 0;
    for (const w of waves) v += Math.sin(((x * w.kx + y * w.ky) / S) * Math.PI * 2 + w.ph) * w.amp;
    h[y * S + x] = v;
  }
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d"), img = g.createImageData(S, S);
  const H = (x, y) => h[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * 0.6, dy = (H(x, y + 1) - H(x, y - 1)) * 0.6, k = 1 / Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
    img.data[i] = (-dx * k * 0.5 + 0.5) * 255; img.data[i + 1] = (-dy * k * 0.5 + 0.5) * 255; img.data[i + 2] = (k * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  return t;
}

export function dressIcyLake(ts) {
  const scene = ts.scene;
  const SKY = "#1b3350", SKY_STORM = "#2c4058", CALM = "#fff1e2";
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.FogExp2(SKY, 0.012);
  /* The photographed sky lights the pieces; the one seen is the baked one. */
  sky(ts, "ice");
  const world = bakedWorld(ts, "ice", { far: 1.25, ground: 1, tint: CALM });
  scene.environmentIntensity = 0.5;
  /* Cold, flat light from a white sky. */
  scene.traverse((o) => {
    if (o.isHemisphereLight) { o.intensity = 0.62; o.color.set("#e6f0fa"); o.groundColor.set("#2c4152"); }
    else if (o.isDirectionalLight) { o.intensity *= 0.35; o.color.set("#e9f1ff"); }
  });
  ts.renderer.shadowMap.enabled = true;
  ts.renderer.shadowMap.type = THREE.PCFShadowMap;
  ts.renderer.toneMappingExposure = 0.82;
  for (const tile of ts.tiles) tile.receiveShadow = true;
  const sun = new THREE.DirectionalLight("#f2f6ff", 1.05);
  sun.position.set(-4, 12, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 2, far: 30 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const LOOK = { glow: 0.12, glowFrom: 1.6, vignette: 0.5, tint: "#e1ecfb" };
  const STORM_LOOK = { glow: 0.12, glowFrom: 1.6, vignette: 0.64, tint: "#d3e0f2" };
  ts.setLook?.(LOOK);

  const set = new THREE.Group();
  scene.add(set);

  /* The cracks of the second half lie over the snow, on their own layer. */
  const crackLayer = new THREE.Mesh(new THREE.CircleGeometry(5.7, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: crackOnly(), transparent: true, depthWrite: false, opacity: 0 }));
  crackLayer.position.y = -0.13;
  set.add(crackLayer);
  const r = rng(41);

  /* The lake. */
  /* Dark, cold water that mirrors the snowy sky, broken up by two layers
     of ripples drifting different ways. */
  const bump = waterNormals(18), bump2 = waterNormals(7);
  const water = new THREE.Mesh(new THREE.CircleGeometry(160, 64), new THREE.MeshPhysicalMaterial({ color: "#052a40", emissive: "#04263c", emissiveIntensity: 0.6, roughness: 0.08, metalness: 0, normalMap: bump, normalScale: new THREE.Vector2(0.45, 0.45), clearcoat: 1, clearcoatRoughness: 0.12, clearcoatNormalMap: bump2, clearcoatNormalScale: new THREE.Vector2(0.3, 0.3), envMapIntensity: 0.4 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = -1.55;
  set.add(water);
  /* The blizzard: snow driving across on the wind. */
  const N = 2600, BOX = 26, HIGH = 14;
  const pos = new Float32Array(N * 3), flakes = [];
  for (let i = 0; i < N; i++) flakes.push({ x: (r() - 0.5) * BOX * 2, y: r() * HIGH - 1.5, z: (r() - 0.5) * BOX * 2, fall: 1 + r() * 1.6, ph: r() * 6.28 });
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const flakeTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 32;
    const g = c.getContext("2d"); const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c);
  })();
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ map: flakeTex, size: 0.11, transparent: true, depthWrite: false, color: "#e9f1f8", opacity: 0.75 }));
  snow.frustumCulled = false;
  set.add(snow);

  /* Pieces cast shadows; ones added later are picked up as they appear. */
  const castAll = () => {
    for (const e of ts.pieces.values()) {
      if (e.casts) continue;
      e.model.traverse((o) => { if (o.isMesh && !o.userData.tiny && !o.material.transparent) o.castShadow = true; });
      e.casts = true;
    }
  };

  setFlies(false);
  setWind(true, 0.6);

  let t = 0, wind = 1, windGoal = 1, intense = false, bear = null;
  const ensureBear = () => (bear ??= buildPolarBear(ts));
  ensureBear();
  return {
    update(dt) {
      t += dt;
      wind += (windGoal - wind) * Math.min(1, dt * 0.8);
      const gust = 1 + 0.35 * Math.sin(t * 0.7) * Math.sin(t * 1.9);
      for (let i = 0; i < N; i++) {
        const f = flakes[i];
        f.x += dt * (5.5 * wind * gust);
        f.z += dt * 1.2 * wind;
        f.y -= dt * f.fall * (0.7 + 0.3 * wind);
        if (f.x > BOX) f.x -= BOX * 2;
        if (f.z > BOX) f.z -= BOX * 2;
        if (f.y < -1.5) f.y += HIGH;
        pos[i * 3] = f.x + Math.sin(t * 2 + f.ph) * 0.2;
        pos[i * 3 + 1] = f.y;
        pos[i * 3 + 2] = f.z;
      }
      snowGeo.attributes.position.needsUpdate = true;
      bump.offset.x = t * 0.012; bump.offset.y = t * 0.007;
      bump2.offset.x = -t * 0.004; bump2.offset.y = t * 0.009;
      world.update(dt);
      bear?.update(dt);
      castAll();
    },
    setSnow() {},
    /** The lake's second half: the storm thickens and the ice cracks. */
    setIntense(on) {
      if (on === intense) return;
      intense = on;
      windGoal = on ? 1.8 : 1;
      crackLayer.material.opacity = on ? 0.9 : 0;
      scene.fog.density = on ? 0.026 : 0.012;
      scene.fog.color.set(on ? SKY_STORM : SKY);
      scene.background.set(on ? SKY_STORM : SKY);
      world.set(on ? { far: 0.62, ground: 0.86, tint: "#c3d3e6" } : { far: 1.25, ground: 1, tint: CALM });
      setWind(true, on ? 1 : 0.6);
      ts.setLook?.(on ? STORM_LOOK : LOOK);
      ts.wake?.();
    },
    get monster() { return ensureBear(); },
    /** 0: far across the ice, 1: on the ice bridge, coming, 2: at the board. */
    setBoss(level) { ensureBear().setRise(level); },
    omenView: [[3, 3.2, 9], [-4, 1.4, -22]],
    bossView: [[0, 3.0, 10], [0, 3.6, -6]],
    /** The lake's sixth floor: a roar across the ice, the floe splits a
     *  little, and the storm comes in. */
    async omen() {
      playSound("rumble", { volume: 0.8 });
      await new Promise((res) => setTimeout(res, 300));
      await ensureBear().roar();
      playSound("crack", { volume: 1 });
      this.setIntense(true);
      ts.shake = 0.15;
      await new Promise((res) => ts.tween(900, (k) => { ts.shake = 0.15 * (1 - k); }, () => { ts.shake = 0; res(); }));
      ensureBear().setRise(1);
      await new Promise((res) => setTimeout(res, 1600));
    },
    dispose() {
      setWind(false);
      setFlies(true);
      bear?.dispose();
    },
  };
}
