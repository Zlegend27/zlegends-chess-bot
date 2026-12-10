/* A CPU profile of one tap (after tapping the earlier ones), on a 4x slower
   CPU: which functions the time went to. Best on the dev server, whose code
   keeps its names.
     node scripts/perf/tapprofile.mjs <url> "<tap>" ["<tap>" ...]  (profiles the last) */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const [url, ...taps] = process.argv.slice(2);
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const port = 9400 + Math.floor(Math.random() * 90);
const proc = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "prof-"))}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
let t; for (let i = 0; i < 60 && !t; i++) { try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page"); } catch { /* starting */ } if (!t) await new Promise((r) => setTimeout(r, 200)); }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const wait = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id) wait.get(m.id)?.(m); });
const cdp = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, (m) => r(m.result)); ws.send(JSON.stringify({ id: i, method, params })); });
const run = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.value;
await cdp("Page.enable"); await cdp("Runtime.enable"); await cdp("Profiler.enable");
await cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
await cdp("Page.navigate", { url });
await new Promise((r) => setTimeout(r, 6000));
const tap = (text) => run(`(() => { const el = [...document.querySelectorAll("button, a, [role=button]")].find((x) => x.textContent.includes(${JSON.stringify(text)})); if (!el) return false; el.click(); return true; })()`);
for (const text of taps.slice(0, -1)) { await tap(text); await new Promise((r) => setTimeout(r, 2500)); }
/* EXPERIMENT_CSS: extra CSS added before the tap, to test what costs time. */
if (process.env.EXPERIMENT_CSS) await run(`(() => { const s = document.createElement("style"); s.textContent = ${JSON.stringify(process.env.EXPERIMENT_CSS ?? "")}; document.head.appendChild(s); })()`);
await cdp("Emulation.setCPUThrottlingRate", { rate: 4 });
await cdp("Profiler.setSamplingInterval", { interval: 200 });
await cdp("Profiler.start");
const t0 = Date.now();
const found = await tap(taps.at(-1));
await run("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");
const took = Date.now() - t0;
const { profile } = await cdp("Profiler.stop");
console.log(`tap "${taps.at(-1)}" found=${found}, click to second frame: ${took} ms`);
/* Self time per function, from the samples. */
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const self = new Map();
const dt = profile.timeDeltas;
profile.samples.forEach((sid, i) => {
  const n = byId.get(sid); const f = n.callFrame;
  const key = `${f.functionName || "(anon)"}  ${f.url.split("/").pop().split("?")[0]}:${f.lineNumber + 1}`;
  self.set(key, (self.get(key) || 0) + (dt[i] || 0) / 1000);
});
[...self].sort((a, b) => b[1] - a[1]).slice(0, 18).forEach(([k, ms]) => console.log(`${ms.toFixed(0).padStart(6)} ms  ${k}`));
ws.close(); proc.kill();
