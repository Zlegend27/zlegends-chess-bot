/* World 4, the demon's realm: the board on a slab of black stone hanging
   in a void. Red runes burn in the stone, the weapons of everyone who came
   this far stand stuck in the ground around it, broken pillars float in the
   dark, chains hang from nowhere, and a storm turns overhead, lit by
   lightning. In the second half a red moon rises, the storm breaks loose,
   and the demon comes closer.

   dressDemonRealm(tacticaScene) returns the same controls as the other
   worlds: update(dt), setSnow(), setIntense(on), setBoss(level), monster,
   omen(), omenView, bossView, dispose(). */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { billboards } from "./billboards.js";
import { setFlies, setWind, play as playSound } from "../sound.js";
import { buildDemon } from "./demon.js";
import { strike, prepareLightning } from "./lightning.js";
import { sky, prop } from "./art.js";
import { bakedWorld } from "./baked.js";

function rng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function softDot() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/* The red moon's face: seas, craters, and darker toward its edge. */
function moonFace() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d"), r = rng(29);
  g.fillStyle = "#d8402c"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    const x = r() * 256, y = r() * 256, s = 4 + r() * r() * 60, grad = g.createRadialGradient(x, y, 0, x, y, s);
    const dark = r() < 0.65;
    grad.addColorStop(0, dark ? "rgba(70,6,14,0.5)" : "rgba(255,150,100,0.35)"); grad.addColorStop(1, "rgba(120,20,20,0)");
    g.fillStyle = grad; g.fillRect(x - s, y - s, s * 2, s * 2);
  }
  const edge = g.createRadialGradient(128, 128, 70, 128, 128, 128);
  edge.addColorStop(0, "rgba(40,0,10,0)"); edge.addColorStop(1, "rgba(40,0,10,0.75)");
  g.fillStyle = edge; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const SWORDS = ["antique_estoc", "antique_katana_01", "wooden_handle_saber"];
const AXES = ["wooden_axe_02", "hatchet"];
/* Models that come handle-down: turned over so the point goes in. */
const FLIP = new Set(["antique_estoc", "antique_katana_01", "wooden_handle_saber", "wooden_axe_02", "hatchet"]);

/* A candle flame: a teardrop, white-hot at the root, orange above. */
function flameTexture() {
  const c = document.createElement("canvas");
  c.width = 32; c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(16, 46, 1, 16, 40, 30);
  grad.addColorStop(0, "rgba(255,250,220,1)"); grad.addColorStop(0.35, "rgba(255,190,90,0.9)"); grad.addColorStop(1, "rgba(255,90,20,0)");
  g.fillStyle = grad;
  g.beginPath(); g.moveTo(16, 2); g.quadraticCurveTo(30, 38, 24, 54); g.quadraticCurveTo(16, 64, 8, 54); g.quadraticCurveTo(2, 38, 16, 2); g.fill();
  return new THREE.CanvasTexture(c);
}

export function dressDemonRealm(ts) {
  const scene = ts.scene;
  const SKY = "#241033", SKY_RAGE = "#300a18";
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.FogExp2("#2a1236", 0.010);
  /* A real night sky lights the pieces; the storm seen is the baked one. */
  sky(ts, "demon");
  const world = bakedWorld(ts, "demon", { far: 1.3, ground: 1, mid: false, el: [-55, 50] });
  scene.environmentIntensity = 0.55;
  scene.traverse((o) => {
    if (o.isHemisphereLight) { o.intensity = 0.4; o.color.set("#7a6aa0"); o.groundColor.set("#2a0a10"); }
    else if (o.isDirectionalLight) { o.intensity *= 0.3; o.color.set("#b8b0ff"); }
  });
  ts.renderer.shadowMap.enabled = true;
  ts.renderer.shadowMap.type = THREE.PCFShadowMap;
  ts.renderer.toneMappingExposure = 0.95;
  for (const tile of ts.tiles) tile.receiveShadow = true;
  const key = new THREE.DirectionalLight("#c9c4ff", 1.1);
  key.position.set(-3, 12, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 2, far: 30 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  /* A cold light from behind, so the demon's dark armour shows its edges
     against the void. */
  const rim = new THREE.DirectionalLight("#9a7aff", 2.2);
  rim.position.set(0, 10, -40);
  scene.add(rim);
  /* The runes' red light from below the board's edge. */
  const runeLight = new THREE.PointLight("#ff2a2a", 10, 14, 1.8);
  runeLight.position.set(0, -0.2, 0);
  scene.add(runeLight);
  const LOOK = { glow: 0.45, glowFrom: 1.0, vignette: 0.72, tint: "#e8e0ff" };
  const RAGE_LOOK = { glow: 0.55, glowFrom: 0.95, vignette: 0.8, tint: "#ffd6dc" };
  ts.setLook?.(LOOK);

  const set = new THREE.Group();
  scene.add(set);
  const r = rng(13);

  /* What hangs below the slab, out of sight unless the camera drops. */
  const stone = new THREE.MeshStandardMaterial({ color: "#1d1624", roughness: 0.9, flatShading: true });
  const under = new THREE.Mesh(new THREE.ConeGeometry(7.4, 9, 24, 4), stone);
  under.rotation.x = Math.PI;
  under.position.y = -7.2;
  set.add(under);

  /* Weapons stuck in the ground round the board: swords, spears, axes. */
  const steel = new THREE.MeshStandardMaterial({ color: "#8a8f99", roughness: 0.35, metalness: 1 });
  const rust = new THREE.MeshStandardMaterial({ color: "#3a2a22", roughness: 0.8 });
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + r() * 0.15, d = 6.1 + r() * 0.8;
    const kind = i % 3;
    /* Swords and axes are photographed models, driven in point first; the
       spears stay drawn. */
    if (kind !== 1) {
      const [id, size] = kind === 0 ? [SWORDS[(i / 3) % SWORDS.length | 0], 2.3] : [AXES[(i / 3) % AXES.length | 0], 1.6];
      prop(ts, set, id, { size, at: [Math.cos(a) * d, -0.45, Math.sin(a) * d], rot: [(r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.5], upright: true, flip: FLIP.has(id), sink: kind === 0 ? 0.22 : 0.12, tint: "#b0a8a8", casts: false });
      continue;
    }
    const w = new THREE.Group();
    if (kind === 0) { w.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 0.03), steel)); const guard = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.07, 0.1), rust); guard.position.y = 1.1; w.add(guard); const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.45, 0.07), rust); grip.position.y = 1.35; w.add(grip); }
    else if (kind === 1) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 3, 5), rust); pole.position.y = 0.5; w.add(pole); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 4), steel); tip.position.y = 2.2; w.add(tip); }
    else { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2, 5), rust); pole.position.y = 0.3; w.add(pole); const head = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.04), steel); head.position.set(0.25, 1.15, 0); w.add(head); }
    w.position.set(Math.cos(a) * d, -0.5, Math.sin(a) * d);
    w.rotation.set((r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.5);
    set.add(w);
  }

  /* Candles on iron stands round the circle, in twos and threes, burning
     low, wax run down their sides. Their flames are glow only (no lights),
     to stay light on phones; all the iron is one draw, all the wax another,
     and so are the flames and the halos round them. */
  const iron = new THREE.MeshStandardMaterial({ color: "#2a2628", roughness: 0.55, metalness: 0.8 });
  const wax = new THREE.MeshStandardMaterial({ color: "#d9cdb0", roughness: 0.6, emissive: "#3a2008", emissiveIntensity: 0.6 });
  const standGeo = new THREE.LatheGeometry([[0, 0], [0.22, 0], [0.24, 0.05], [0.08, 0.12], [0.05, 0.6], [0.09, 0.66], [0.16, 0.7], [0.16, 0.74], [0, 0.74]].map(([x, y]) => new THREE.Vector2(x, y)), 12);
  const fire = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const haloMat = new THREE.MeshBasicMaterial({ ...fire, map: softDot(), color: "#ff7a2a", opacity: 0.35 });
  const flameMat = new THREE.MeshBasicMaterial({ ...fire, map: flameTexture(), color: "#ffb35a" });
  /* Those nearest the player are a group of their own, standing where they
     do, so the front screen can take them out of the way (menuStage.js). */
  const candles = [0, 6].map((z) => ({ z, flames: [], irons: [], waxes: [] }));
  for (let c = 0; c < 9; c++) {
    const a = (c / 9) * Math.PI * 2 + 0.17, d = 6.55, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const lot = candles[z > 3.5 && Math.abs(x) < 4.5 ? 1 : 0];
    const cluster = new THREE.Matrix4().makeRotationY(r() * 6).setPosition(x, -0.42, z - lot.z);
    const n = 2 + (c % 2);
    for (let k = 0; k < n; k++) {
      const h = 0.55 + r() * 0.6;
      const stand = cluster.clone().multiply(new THREE.Matrix4().makeTranslation((k - (n - 1) / 2) * 0.42, 0, (r() - 0.5) * 0.3));
      const tall = 0.8 + r() * 0.5, top = 0.74 * tall;
      lot.irons.push(standGeo.clone().scale(1, tall, 1).applyMatrix4(stand));
      lot.waxes.push(new THREE.CylinderGeometry(0.07, 0.08, h, 10).translate(0, top + h / 2, 0).applyMatrix4(stand));
      lot.waxes.push(new THREE.CapsuleGeometry(0.025, h * 0.4, 3, 6).translate(0.07, top + h * 0.55, 0).applyMatrix4(stand));
      lot.flames.push({ at: new THREE.Vector3(0, top + h, 0).applyMatrix4(stand), ph: r() * 6 });
    }
  }
  for (const lot of candles) {
    const group = new THREE.Group();
    group.position.z = lot.z;
    lot.flame = billboards(flameMat, lot.flames.length);
    const halo = billboards(haloMat, lot.flames.length);
    lot.flames.forEach((f, i) => halo.put(i, f.at.x, f.at.y + 0.12, f.at.z, 0.9, 0.9));
    group.add(new THREE.Mesh(mergeGeometries(lot.irons), iron), new THREE.Mesh(mergeGeometries(lot.waxes), wax), halo, lot.flame);
    set.add(group);
  }

  /* Two old statues standing in the dark behind the board, and horned heads
     set on the slab rim. */
  prop(ts, set, "gothic_statue", { size: 7, at: [-11, -1.6, -13], rot: [0, 0.6, 0], tint: "#6a6070", casts: false });
  prop(ts, set, "gothic_statue", { size: 7, at: [11, -1.6, -13], rot: [0, -0.6, 0], tint: "#6a6070", casts: false });
  prop(ts, set, "bull_head", { size: 1.4, at: [-5.2, -0.45, -4.6], rot: [0, 0.75, 0], tint: "#7a6a6a", casts: false });
  prop(ts, set, "bull_head", { size: 1.4, at: [5.2, -0.45, -4.6], rot: [0, -0.75, 0], tint: "#7a6a6a", casts: false });

  /* Chains hanging out of the dark. */
  const link = new THREE.TorusGeometry(0.16, 0.05, 6, 10);
  const linkMat = new THREE.MeshStandardMaterial({ color: "#3a3640", metalness: 0.9, roughness: 0.4 });
  const chains = [];
  for (const [x, z] of [[-9, -6], [10, -4], [-6, -14], [7, -16]]) {
    /* Up past the top of the view, one draw for all its links. */
    const LINKS = 92, chain = new THREE.InstancedMesh(link, linkMat, LINKS), at = new THREE.Matrix4();
    for (let k = 0; k < LINKS; k++) chain.setMatrixAt(k, at.makeRotationY(k % 2 ? Math.PI / 2 : 0).setPosition(0, -k * 0.26, 0));
    chain.position.set(x, 25.5, z);
    set.add(chain);
    chains.push({ chain, ph: r() * 6 });
  }

  /* A red moon that rises in the second half. */
  const moon = new THREE.Group();
  moon.add(new THREE.Mesh(new THREE.CircleGeometry(7, 48), new THREE.MeshBasicMaterial({ map: moonFace(), fog: false })));
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: "#ff2a1a", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6, fog: false }));
  moonGlow.scale.setScalar(36);
  moon.add(moonGlow);
  moon.position.set(-30, -20, -72);
  moon.lookAt(0, 0, 0);
  moon.visible = false; // hidden until it starts to rise
  set.add(moon);

  /* Ash and sparks blowing past. */
  const N = 900, pos = new Float32Array(N * 3), specks = [];
  for (let i = 0; i < N; i++) specks.push({ x: (r() - 0.5) * 40, y: r() * 14 - 2, z: (r() - 0.5) * 40 - 4, sp: 0.5 + r() * 1.5 });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const ash = new THREE.Points(geo, new THREE.PointsMaterial({ map: softDot(), color: "#9a8aa8", size: 0.09, transparent: true, depthWrite: false, opacity: 0.6 }));
  ash.frustumCulled = false;
  set.add(ash);

  /* Lightning: bolts live a moment each. */
  const bolts = [];
  /* Close strikes (the demon's) zap; far ones are a quieter crack of
     thunder, a moment after the flash, as thunder is. */
  prepareLightning(scene);
  const zap = (from, to, opts) => { bolts.push(strike(scene, from, to, opts)); playSound("zap", { volume: 0.55 }); playSound("crack", { volume: 0.45, delay: 0.05 }); };
  const farBolt = (from, to, opts) => { bolts.push(strike(scene, from, to, opts)); playSound("crack", { volume: 0.3, delay: 0.5 + Math.random() * 0.6 }); };
  let nextBolt = 3;

  const castAll = () => {
    for (const e of ts.pieces.values()) {
      if (e.casts) continue;
      e.model.traverse((o) => { if (o.isMesh && !o.userData.tiny && !o.material.transparent) o.castShadow = true; });
      e.casts = true;
    }
  };

  setFlies(false);
  setWind(true, 0.45);

  let t = 0, intense = false, moonUp = 0, demon = null;
  const ensureDemon = () => (demon ??= buildDemon(ts, (from, to) => zap(from, to, { width: 0.08, flash: 50 })));
  ensureDemon();
  return {
    update(dt) {
      t += dt;
      world.update(dt);
      runeLight.intensity = 8 + 3 * Math.sin(t * 1.7);
      for (const lot of candles) for (const [i, f] of lot.flames.entries()) { const k = 0.85 + 0.15 * Math.sin(t * 11 + f.ph) * Math.sin(t * 6.3 + f.ph * 2); lot.flame.put(i, f.at.x, f.at.y + 0.14, f.at.z, 0.16 * (2 - k), 0.3 * k); haloMat.opacity = 0.3 * k; }
      for (const c of chains) c.chain.rotation.z = Math.sin(t * 0.6 + c.ph) * 0.04;
      moonUp += ((intense ? 1 : 0) - moonUp) * Math.min(1, dt * 0.4);
      moon.position.y = -20 + moonUp * 34;
      moon.visible = moonUp > 0.02;
      for (let i = 0; i < N; i++) {
        const f = specks[i];
        f.x += dt * (1.8 + (intense ? 2.5 : 0)) * f.sp;
        f.y += dt * 0.2 * f.sp;
        if (f.x > 20) f.x -= 40;
        if (f.y > 12) f.y -= 14;
        pos[i * 3] = f.x; pos[i * 3 + 1] = f.y; pos[i * 3 + 2] = f.z;
      }
      geo.attributes.position.needsUpdate = true;
      /* Lightning in the distance, more often in the storm. */
      nextBolt -= dt;
      if (nextBolt < 0) {
        nextBolt = intense ? 4 + Math.random() * 4 : 8 + Math.random() * 8;
        const a = Math.random() * Math.PI * 2, d = 18 + Math.random() * 30;
        const to = new THREE.Vector3(Math.cos(a) * d, -3, Math.sin(a) * d - 12);
        farBolt(to.clone().add(new THREE.Vector3((Math.random() - 0.5) * 8, 34, 0)), to, { width: 0.12, flash: 45, life: 0.45 });
      }
      for (let i = bolts.length - 1; i >= 0; i--) if (!bolts[i](dt)) bolts.splice(i, 1);
      demon?.update(dt);
      castAll();
    },
    setSnow() {},
    /** The realm's second half: the red moon rises and the storm breaks. */
    setIntense(on) {
      if (on === intense) return;
      intense = on;
      scene.background.set(on ? SKY_RAGE : SKY);
      world.set(on ? { far: 0.78, ground: 1.1, tint: "#ffb3b8" } : { far: 1.3, ground: 1, tint: "#ffffff" });
      setWind(true, on ? 0.8 : 0.45);
      ts.setLook?.(on ? RAGE_LOOK : LOOK);
      ts.wake?.();
    },
    get monster() { return ensureDemon(); },
    setBoss(level) { ensureDemon().setRise(level); },
    omenView: [[-2, 3, 9.5], [-6, 7, -40]],
    bossView: [[0, 3.4, 11], [0, 5.4, -8]],
    /** The realm's sixth floor: lightning strikes all round the board, the
     *  red moon rises, and the demon raises his weapons and comes closer. */
    async omen() {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const to = new THREE.Vector3(Math.cos(a) * 7.5, -0.5, Math.sin(a) * 7.5);
        zap(to.clone().add(new THREE.Vector3(0, 30, 0)), to, { width: 0.1, flash: 100 });
        await new Promise((res) => setTimeout(res, 180));
      }
      this.setIntense(true);
      await ensureDemon().roar();
      ensureDemon().setRise(1);
      await new Promise((res) => setTimeout(res, 1600));
    },
    dispose() {
      setWind(false);
      setFlies(true);
      demon?.dispose();
    },
  };
}
