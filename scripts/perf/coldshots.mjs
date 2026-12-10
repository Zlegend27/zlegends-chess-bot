/* Phone screenshots of a cold page load at given moments (same throttling as
   coldload.mjs), to compare the loading shell with the app that replaces it.
     node scripts/perf/coldshots.mjs <url> <out-dir> [ms ...] */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
const [url, outDir, ...times] = process.argv.slice(2);
const at = times.length ? times.map(Number) : [500, 2500];
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const port = 9600 + Math.floor(Math.random() * 90);
const proc = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "shots-"))}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
let t; for (let i = 0; i < 60 && !t; i++) { try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page"); } catch { /* starting */ } if (!t) await new Promise((r) => setTimeout(r, 200)); }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const wait = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id) wait.get(m.id)?.(m); });
const cdp = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, (m) => r(m.result)); ws.send(JSON.stringify({ id: i, method, params })); });
await cdp("Network.enable"); await cdp("Page.enable");
await cdp("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8 });
await cdp("Emulation.setCPUThrottlingRate", { rate: 4 });
await cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
fs.mkdirSync(outDir, { recursive: true });
const start = Date.now();
await cdp("Page.navigate", { url });
for (const ms of at) {
  await new Promise((r) => setTimeout(r, Math.max(0, ms - (Date.now() - start))));
  const shot = await cdp("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(outDir, `${ms}ms.png`), Buffer.from(shot.data, "base64"));
}
console.log("written", at.map((m) => `${m}ms.png`).join(" "));
ws.close(); proc.kill();
