/* How long taps take to show a response (INP's measure), the way a phone
   feels it: headless Chrome, 4x slower CPU, real touch taps on buttons
   found by their text. Prints each tap's longest event duration.
     node scripts/perf/taps.mjs <url> "<button text>" ["<next button text>" ...] */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const [url, ...taps] = process.argv.slice(2);
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const port = 9500 + Math.floor(Math.random() * 90);
const proc = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "taps-"))}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
let t; for (let i = 0; i < 60 && !t; i++) { try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page"); } catch { /* starting */ } if (!t) await new Promise((r) => setTimeout(r, 200)); }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const wait = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id) wait.get(m.id)?.(m); });
const cdp = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, (m) => r(m.result)); ws.send(JSON.stringify({ id: i, method, params })); });
const run = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.value;
await cdp("Page.enable"); await cdp("Runtime.enable");
await cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
await cdp("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `window.__ev = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__ev.push({ name: e.name, d: Math.round(e.duration), start: Math.round(e.startTime), proc: Math.round(e.processingEnd - e.processingStart) }); }).observe({ type: "event", buffered: true, durationThreshold: 16 });` });
await cdp("Page.navigate", { url });
await new Promise((r) => setTimeout(r, 5000));
await cdp("Emulation.setCPUThrottlingRate", { rate: 4 });
for (const text of taps) {
  const box = await run(`(() => { const el = [...document.querySelectorAll("button, a, [role=button]")].find((x) => x.textContent.includes(${JSON.stringify(text)}) && x.getBoundingClientRect().height > 0); if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  if (!box) { console.log(`"${text}": not found`); continue; }
  await run("window.__ev = []");
  await cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x, y: box.y }] });
  await new Promise((r) => setTimeout(r, 80));
  await cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await new Promise((r) => setTimeout(r, 3500));
  const ev = await run("window.__ev");
  const worst = ev.reduce((a, b) => (b.d > (a?.d ?? -1) ? b : a), null);
  console.log(`"${text}": ${worst ? `${worst.d} ms (${worst.name}, handlers ${worst.proc} ms)` : "under 16 ms"}`);
}
ws.close(); proc.kill();
