/* What a first-time phone visitor sees, frame by frame, while a page loads
   (same throttling as coldload.mjs): every change of what's on screen.
     node scripts/perf/coldframes.mjs <url> */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
const [url] = process.argv.slice(2);
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const port = 9700 + Math.floor(Math.random() * 90);
const proc = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "frames-"))}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
let t; for (let i = 0; i < 60 && !t; i++) { try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page"); } catch { /* starting */ } if (!t) await new Promise((r) => setTimeout(r, 200)); }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const wait = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id) wait.get(m.id)?.(m); });
const cdp = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, (m) => r(m.result)); ws.send(JSON.stringify({ id: i, method, params })); });
await cdp("Network.enable"); await cdp("Runtime.enable"); await cdp("Page.enable");
await cdp("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8 });
await cdp("Emulation.setCPUThrottlingRate", { rate: 4 });
await cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
/* Runs in the page: records each change of what's shown, once per frame. */
function recorder() {
  window.__frames = []; const t0 = performance.now(); let last = "";
  const flat = (s) => s.split(/[\n\t ]+/).join(" ").trim();
  const vis = (el) => { if (!el) return false; const cs = getComputedStyle(el); return cs.visibility !== "hidden" && cs.display !== "none" && +cs.opacity > 0.05; };
  const tick = () => {
    const shell = document.getElementById("shell");
    const main = document.querySelector("main");
    const hdr = document.querySelector("header");
    const s = shell ? "SHELL" + (vis(shell.querySelector(".seoText")) ? "+text" : "")
      : "APP header:" + (hdr ? flat(hdr.innerText).slice(0, 20) || "(icons)" : "none") + " | main:" + (main ? flat(main.innerText).slice(0, 45) || ("(empty) " + main.innerHTML.slice(0, 260)) : "none") + " | h:" + document.documentElement.scrollHeight;
    if (s !== last) { window.__frames.push(Math.round(performance.now() - t0) + "ms " + s); last = s; }
    if (performance.now() - t0 < 6000) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `(${recorder})()` });
await cdp("Page.navigate", { url });
await new Promise((r) => setTimeout(r, 8000));
const out = await cdp("Runtime.evaluate", { expression: "JSON.stringify(window.__frames)", returnByValue: true });
const frames = JSON.parse(out.result.value);
/* Typing bubbles change every frame: show the first changes, then the last. */
console.log(frames.slice(0, 6).join("\n") + (frames.length > 6 ? `\n... ${frames.length - 6} more changes (typing), last: ${frames.at(-1)}` : ""));
ws.close(); proc.kill();
