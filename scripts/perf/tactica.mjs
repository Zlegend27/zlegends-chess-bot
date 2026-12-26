/* What every part of Chess Tactica costs, so two versions can be compared:
   for each screen, the draws and triangles of a frame, the time the page's
   own code takes for one, what is on the graphics card, and what was
   downloaded to get there.

     npx vite --port 5180
     node scripts/perf/tactica.mjs http://localhost:5180 out.json [screen ...]

   A frame's time on this computer's graphics chip says little about a phone,
   so frames are stepped by hand and only the page's own work is timed.
   Needs Playwright (npx playwright install chromium; not in package.json). */
import { createRequire } from "node:module";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");

const [site, out, ...only] = process.argv.slice(2);
const FRAMES = 60;

const click = (page, text) => page.getByText(text, { exact: true }).first().click();
const settled = (page) => page.waitForFunction(() => window.__tcScene?.opened && !window.__tcScene.waiting, null, { timeout: 120000 });
const run = async (page, floor) => {
  await click(page, "Chess Run");
  await page.waitForFunction(() => window.__run?.state.stage === "intro");
  await settled(page);
  await page.evaluate((f) => window.__run.floor(f), floor);
  for (let i = 0; i < 400; i++) {
    const s = await page.evaluate(() => ({ ...window.__run.state, puzzle: !!window.__run.puzzle }));
    if (s.stage === "playing" && !s.busy && s.puzzle) return;
    if (s.stage === "arrive") await page.mouse.click(195, 420);
    if (s.stage === "story" || s.stage === "bossCard") await page.getByRole("button", { name: "Continue" }).first().click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(250);
  }
  throw new Error("the floor never opened");
};
const bot = (i) => async (page) => {
  await page.evaluate((n) => { localStorage.setItem("zlegendsBot.tacticaBotIdx", n); localStorage.setItem("zlegendsBot.tacticaBotColour", '"white"'); }, i);
  await click(page, "Regular Chess");
  await click(page, "Play the bots");
  await page.waitForFunction(() => window.__bot?.stage === "setup");
  await settled(page);
  await page.getByRole("button", { name: /^(Start the game|Play)$/ }).first().click();
  await page.waitForFunction(() => window.__bot?.stage === "playing");
};
const memory = (title) => async (page) => {
  await click(page, "Memories");
  await click(page, title);
  await settled(page);
  await click(page, "Remember it");
};
const SCREENS = {
  "menu": async () => {},
  "run bin": (p) => run(p, 4), "run bin boss": (p) => run(p, 10),
  "run ice": (p) => run(p, 14), "run ice boss": (p) => run(p, 20),
  "run volcano": (p) => run(p, 24), "run volcano boss": (p) => run(p, 30),
  "run demon": (p) => run(p, 34), "run demon boss": (p) => run(p, 40),
  "rush": async (p) => { await click(p, "Puzzle Rush"); await p.waitForFunction(() => window.__blitz); await settled(p); await p.evaluate(() => window.__blitz.start()); await p.waitForTimeout(4500); },
  "bot dumb": bot(4), "bot 1000": bot(0), "bot 1500": bot(1), "bot 2000": bot(2), "bot engine": bot(3),
  "self": async (p) => { await click(p, "Regular Chess"); await click(p, "Play with yourself"); await p.waitForFunction(() => window.__bot?.stage === "playing"); },
  "memory opera": memory("The Opera Game"), "memory reti": memory("The King Who Walked Two Roads"),
  "memory immortal": memory("The Immortal Game"), "memory century": memory("The Game of the Century"),
  "tutorial": async (p) => { await click(p, "Tutorial"); await p.waitForTimeout(1500); if (await p.getByText("Skip").count()) await click(p, "Skip"); },
};

const results = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : {};
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--js-flags=--expose-gc"] });
for (const [name, go] of Object.entries(SCREENS)) {
  if (only.length && !only.includes(name)) continue;
  /* A phone's shape at 1.5x, where the game uses a phone's finishing passes. */
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1.5 });
  await context.addInitScript((name) => {
    if (sessionStorage.ready) return;
    sessionStorage.ready = 1;
    const set = (k, v) => localStorage.setItem("zlegendsBot." + k, JSON.stringify(v));
    set("tacticaStory", { seen: true, bond: "yes", hardSwitch: false, beaten: true });
    set("tacticaRunReached", name === "menu" ? 0 : 3); set("tacticaRunGuided", true); set("tacticaRunBest", 5);
  }, name);
  const page = await context.newPage(), errors = [], files = new Map();
  page.setDefaultTimeout(40000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/status of 403/.test(m.text())) errors.push(m.text().slice(0, 160)); });
  page.on("response", async (r) => { if (r.url().includes("/tactica/")) { const b = await r.body().catch(() => null); if (b) files.set(new URL(r.url()).pathname, b.length); } });
  try {
    await page.goto(site + "/tactica", { waitUntil: "domcontentloaded" });
    await settled(page);
    const menuFiles = new Set(files.keys());
    await go(page);
    await settled(page);
    await page.waitForTimeout(2500);
    const r = await page.evaluate(async (FRAMES) => {
      const S = window.__tcScene, info = S.renderer.info, gl = S.renderer.getContext(), px = new Uint8Array(4);
      const raf = window.requestAnimationFrame;
      window.requestAnimationFrame = () => 0;
      S.continuous = true; S.adaptResolution = () => {};
      info.autoReset = false;
      let now = performance.now() + 1000; const ms = []; let draws = 0, triangles = 0, most = 0;
      for (let i = 0; i < FRAMES + 20; i++) {
        info.reset(); now += 16.7;
        const t = performance.now(); S.loop(now); const took = performance.now() - t;
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        if (i >= 20) { ms.push(took); draws += info.render.calls; triangles += info.render.triangles; most = Math.max(most, info.render.calls); }
        if (i % 10 === 9) await new Promise((r) => setTimeout(r, 0));
      }
      let pixels = 0; const seen = new Set();
      S.scene.traverse((o) => { for (const m of [o.material].flat()) if (m) for (const k in m) { const x = m[k]; if (x?.isTexture && x.image && !seen.has(x.source.uuid)) { seen.add(x.source.uuid); pixels += (x.image.width || 0) * (x.image.height || 0) * (x.generateMipmaps ? 4 / 3 : 1); } } });
      info.autoReset = true; window.requestAnimationFrame = raf; raf(S.loop);
      window.gc?.();
      ms.sort((a, b) => a - b);
      return { draws: Math.round(draws / FRAMES), mostDraws: most, triangles: Math.round(triangles / FRAMES), jsMs: +ms[ms.length >> 1].toFixed(2), jsMs95: +ms[Math.floor(ms.length * 0.95)].toFixed(2), programs: info.programs.length, geometries: info.memory.geometries, textures: info.memory.textures, textureMB: Math.round((pixels * 4) / 1048576), heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576), pieces: S.pieces.size };
    }, FRAMES);
    r.downloadMB = +([...files.values()].reduce((a, b) => a + b, 0) / 1048576).toFixed(2);
    r.afterMenuMB = +([...files].filter(([k]) => !menuFiles.has(k)).reduce((a, [, b]) => a + b, 0) / 1048576).toFixed(2);
    if (errors.length) r.errors = errors;
    results[name] = r;
  } catch (e) { results[name] = { failed: e.message.split("\n")[0], errors }; }
  console.log(name, JSON.stringify(results[name]));
  writeFileSync(out, JSON.stringify(results, null, 1));
  await context.close();
}
await browser.close();
