/* Photographs Tactica's six characters, both colours, in each earned skin,
   as piece sets for the regular boards: public/pieces/<skin>/<w|b>-<piece>.webp,
   transparent behind. Unarmed and with a thin edge round them, so they read
   at the size of a phone's square.

   Run it again after changing how a character or a skin looks:
     npm run dev -- --port 5199
     node scripts/tactica-piece-sets.mjs http://localhost:5199
   Needs Playwright (npx playwright install chromium; not in package.json). */
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");

const site = process.argv[2] ?? "http://localhost:5173";
const out = new URL("../public/pieces/", import.meta.url);
const only = process.argv.slice(3);
const SKINS = ["pizza", "ice", "lava", "demon"].filter((id) => !only.length || only.includes(id));
/* [type, how far it is turned, how much of the square's height it fills] */
const PIECES = {
  pawn: [1, 0.3, 0.8], knight: [2, 0.95, 0.9], bishop: [3, 0.3, 0.94],
  rook: [4, 0.3, 0.86], queen: [5, 0.3, 0.97], king: [6, 0.3, 1],
};

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 700, height: 700 } });
await page.addInitScript(() => {
  localStorage.setItem("zlegendsBot.tacticaStory", JSON.stringify({ seen: true, bond: "yes" }));
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => (window.__stop ? 0 : raf(f));
});
await page.goto(site + "/tactica", { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__tcScene?.opened && !window.__tcScene.waiting, null, { timeout: 180000 });
await page.waitForTimeout(2500);
await page.evaluate(() => {
  window.__stop = true;
  const S = window.__tcScene, SIZE = 768;
  S.running = false;
  const V = S.camPos.constructor, Color = S.scene.fog?.color.constructor ?? S.scene.background.constructor;
  S.scene.fog = null;
  /* Only the character and the lights. */
  S.scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) o.visible = false; });
  S.scene.environmentIntensity = 0.75;
  S.renderer.toneMappingExposure = 1.15;
  S.renderer.shadowMap.enabled = false;
  S.renderer.setPixelRatio(1);
  S.renderer.setSize(SIZE, SIZE, false);
  const cam = S.camera;
  cam.clearViewOffset(); cam.fov = 14; cam.aspect = 1; cam.updateProjectionMatrix();
  const canvas = (n) => { const c = document.createElement("canvas"); c.width = c.height = n; return c; };
  const read = () => { const c = canvas(SIZE), g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(S.canvas, 0, 0); return [c, g.getImageData(0, 0, SIZE, SIZE)]; };
  window.__shoot = ({ skin, type, turn, fills, light, OUT = 256 }) => {
    S.nearColour = light ? "white" : "black";
    S.setSkin(skin);
    S.setPieces([{ sq: 28, type, white: light }]);
    const e = S.pieces.get(28);
    e.group.position.set(0, 0, 0.8); e.holder.rotation.y = turn;
    /* The same breath and open eyes every time. */
    e.idle.time = 0; e.mixer.update(0);
    /* A little stouter than in the game, so they fill a small square; the
       king most, since his cross makes him the tallest. */
    const stout = type === 6 ? 1.42 : 1.2;
    e.holder.scale.set(stout, 1, stout);
    /* The arms and weapons put away: scaled to nothing (see skinParts). */
    e.model.traverse((o) => { if (!o.isMesh && /^shoulder/.test(o.name)) o.scale.setScalar(0.0001); });
    /* King and queen wear much the same crown, and on a flat board nothing
       else tells them apart: the king gets the usual cross. */
    if (type === 6) {
      const frame = S.boardFrame;
      e.group.updateMatrixWorld(true);
      frame.geometry.computeBoundingBox();
      const top = new frame.geometry.boundingBox.constructor().setFromObject(e.model, true).max.y;
      const gold = new frame.material.constructor({ color: "#ffcf4d", roughness: 0.35, metalness: 0.25 });
      for (const [w, h, up] of [[0.11, 0.32, 0.08], [0.31, 0.11, 0.12]]) {
        const bar = new frame.constructor(new frame.geometry.constructor(w, h, 0.09), gold);
        bar.position.set(0, top + up, 0);
        e.group.add(bar);
      }
    }
    const show = 2.6, y = 1.1, d = show / 2 / Math.tan((7 * Math.PI) / 180);
    cam.position.set(0, y + d * 0.1, 0.8 + d); cam.lookAt(new V(0, y, 0.8));
    const shot = (bg) => { S.scene.background = new Color(bg); S.renderer.render(S.scene, cam); return read(); };
    /* On black, then on white: the difference is what is see-through. */
    const [c, black] = shot("#000000"), white = shot("#ffffff")[1], b = black.data, w = white.data;
    let x0 = SIZE, x1 = 0, y0 = SIZE, y1 = 0;
    for (let i = 0; i < b.length; i += 4) {
      const a = 1 - Math.max(0, Math.min(1, ((w[i] - b[i]) + (w[i + 1] - b[i + 1]) + (w[i + 2] - b[i + 2])) / 765));
      for (let k = 0; k < 3; k++) b[i + k] = a > 0.01 ? Math.min(255, b[i + k] / a) : 0;
      b[i + 3] = a * 255;
      if (a > 0.5) { const px = (i / 4) % SIZE, py = (i / 4 / SIZE) | 0; x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
    }
    c.getContext("2d").putImageData(black, 0, 0);
    /* Fitted to the square, standing at its foot. */
    const EDGE = OUT * 0.014, room = OUT * 0.95, k = Math.min((room * fills) / (y1 - y0), room / (x1 - x0));
    const dx = OUT / 2 - ((x0 + x1) / 2) * k, dy = OUT * 0.975 - y1 * k;
    const cut = canvas(OUT), cg = cut.getContext("2d");
    cg.imageSmoothingQuality = "high"; cg.drawImage(c, dx, dy, SIZE * k, SIZE * k);
    /* The edge: its own shape in one colour, drawn all round behind it. */
    const shape = canvas(OUT), sg = shape.getContext("2d");
    sg.drawImage(cut, 0, 0); sg.globalCompositeOperation = "source-in"; sg.fillStyle = light ? "#1b120d" : "#efe6da"; sg.fillRect(0, 0, OUT, OUT);
    const o = canvas(OUT), g = o.getContext("2d");
    for (let i = 0; i < 24; i++) g.drawImage(shape, Math.cos(i * Math.PI / 12) * EDGE, Math.sin(i * Math.PI / 12) * EDGE);
    g.drawImage(cut, 0, 0);
    return o.toDataURL("image/webp", 0.88);
  };
});
let bytes = 0;
for (const skin of SKINS) {
  mkdirSync(new URL(skin + "/", out), { recursive: true });
  for (const [name, [type, turn, fills]] of Object.entries(PIECES)) for (const light of [true, false]) {
    const url = await page.evaluate((o) => window.__shoot(o), { skin, type, turn, fills, light });
    const file = Buffer.from(url.split(",")[1], "base64");
    bytes += file.length;
    writeFileSync(new URL(`${skin}/${light ? "w" : "b"}-${name}.webp`, out), file);
  }
}
await browser.close();
console.log(`Wrote ${SKINS.join(", ")}: ${Math.round(bytes / 1024)} KB`);
