/* Photographs Tactica's six characters for the menu's buttons and the Bonds
   page: public/tactica/portraits/<kind>.webp, transparent behind ; and
   versus-white.webp and versus-black.webp, the two kings of 1v1's face-off,
   larger ; and skin-<id>.webp, the pawn in each skin.

   Run it again after changing how a character looks:
     npm run dev -- --port 5199
     node scripts/tactica-portraits.mjs http://localhost:5199
   Needs Playwright (npx playwright install chromium; not in package.json). */
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");

const site = process.argv[2] ?? "http://localhost:5173";
const out = new URL("../public/tactica/portraits/", import.meta.url);
/* How each one is framed: the height looked at, how much is shown, and how far it is turned. */
const SHOTS = {
  pawn: [1, 0.72, 1.0, 0.28], knight: [2, 0.88, 1.38, 0.5], bishop: [3, 1.0, 1.12, 0.25],
  rook: [4, 0.86, 1.05, 0.28], queen: [5, 1.04, 1.05, 0.28], king: [6, 1.14, 1.05, 0.25],
  "versus-white": [6, 0.92, 1.5, 0.5, true, 640], "versus-black": [6, 0.92, 1.5, -0.5, false, 640],
  /* The pawn in each skin, for the skin picker. */
  ...Object.fromEntries(["pizza", "ice", "lava", "demon"].map((id) => [`skin-${id}`, [1, 0.72, 1.0, 0.28, true, 256, id]])),
};

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 700, height: 700 } });
await page.addInitScript(() => {
  localStorage.setItem("zlegendsBot.tacticaStory", JSON.stringify({ seen: true, bond: "yes" }));
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => (window.__stop ? 0 : raf(f));
});
await page.goto(site + "/tactica", { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => window.__tcScene?.opened && !window.__tcScene.waiting, null, { timeout: 120000 });
await page.waitForTimeout(2500);
/* Only some of them: node ... <site> versus-white versus-black */
for (const k of Object.keys(SHOTS)) if (process.argv.length > 3 && !process.argv.slice(3).includes(k)) delete SHOTS[k];
const shots = await page.evaluate((SHOTS) => {
  window.__stop = true;
  const S = window.__tcScene, SIZE = 768;
  S.running = false;
  const V = S.camPos.constructor, Color = S.scene.fog.color.constructor;
  S.scene.fog = null;
  /* Only the character and the lights. */
  S.scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) o.visible = false; });
  S.scene.environmentIntensity = 0.55;
  S.renderer.toneMappingExposure = 1.05;
  S.renderer.shadowMap.enabled = false;
  S.renderer.setPixelRatio(1);
  S.renderer.setSize(SIZE, SIZE, false);
  const cam = S.camera;
  cam.clearViewOffset(); cam.fov = 14; cam.aspect = 1; cam.updateProjectionMatrix();
  const read = () => { const c = document.createElement("canvas"); c.width = c.height = SIZE; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(S.canvas, 0, 0); return [c, g.getImageData(0, 0, SIZE, SIZE)]; };
  const files = {};
  for (const [kind, [type, y, show, turn, light = true, OUT = 256, skin = "wood"]] of Object.entries(SHOTS)) {
    S.setSkin(skin);
    S.setPieces([{ sq: 28, type, white: light }]);
    const e = S.pieces.get(28);
    e.group.position.set(0, 0, 0.8); e.holder.rotation.y = turn;
    const d = show / 2 / Math.tan((7 * Math.PI) / 180);
    cam.position.set(0, y + d * 0.06, 0.8 + d); cam.lookAt(new V(0, y, 0.8));
    const shot = (bg) => { S.scene.background = new Color(bg); S.renderer.render(S.scene, cam); return read(); };
    /* On black, then on white: the difference is what is see-through. */
    const [c, black] = shot("#000000"), white = shot("#ffffff")[1], b = black.data, w = white.data;
    for (let i = 0; i < b.length; i += 4) {
      const a = 1 - Math.max(0, Math.min(1, ((w[i] - b[i]) + (w[i + 1] - b[i + 1]) + (w[i + 2] - b[i + 2])) / 765));
      for (let k = 0; k < 3; k++) b[i + k] = a > 0.01 ? Math.min(255, b[i + k] / a) : 0;
      b[i + 3] = a * 255;
    }
    c.getContext("2d").putImageData(black, 0, 0);
    const o = document.createElement("canvas"); o.width = o.height = OUT;
    const g = o.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(c, 0, 0, OUT, OUT);
    files[kind] = o.toDataURL("image/webp", 0.86);
  }
  return files;
}, SHOTS);
await browser.close();
mkdirSync(out, { recursive: true });
for (const [kind, url] of Object.entries(shots)) writeFileSync(new URL(kind + ".webp", out), Buffer.from(url.split(",")[1], "base64"));
console.log("Wrote", Object.keys(shots).join(", "));
