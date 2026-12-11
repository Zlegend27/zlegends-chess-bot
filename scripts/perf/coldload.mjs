/* Cold-load check, the way a first-time phone visitor sees the site: the
   installed Chrome, headless, with a fresh profile (nothing cached), a
   4x slower CPU and a fast-4G connection. For each page it reports when the
   real app replaced the loading shell, what was downloaded before that, and
   anything that failed.

     node scripts/perf/coldload.mjs [base] [path ...]
     node scripts/perf/coldload.mjs https://www.zlegend2700.com / /lessons /practice */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const [base = "https://www.zlegend2700.com", ...paths] = process.argv.slice(2);
const PAGES = paths.length ? paths : ["/", "/play", "/lessons", "/puzzles", "/review", "/practice"];
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));

async function open(port) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "coldload-"));
  const proc = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
  let t; for (let i = 0; i < 60 && !t; i++) { try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page"); } catch { /* starting */ } if (!t) await new Promise((r) => setTimeout(r, 200)); }
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener("open", r));
  let id = 0; const wait = new Map(), handlers = [];
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id) wait.get(m.id)?.(m); else handlers.forEach((h) => h(m)); });
  const cdp = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, (m) => r(m.result)); ws.send(JSON.stringify({ id: i, method, params })); });
  return { cdp, on: (h) => handlers.push(h), close: () => { ws.close(); proc.kill(); } };
}

for (const p of PAGES) {
  const b = await open(9400 + Math.floor(Math.random() * 400));
  const reqs = new Map(); const failed = [];
  b.on((m) => {
    if (m.method === "Network.requestWillBeSent") reqs.set(m.params.requestId, { url: m.params.request.url, t: m.params.timestamp });
    if (m.method === "Network.loadingFinished") { const r = reqs.get(m.params.requestId); if (r) { r.bytes = m.params.encodedDataLength; r.done = m.params.timestamp; } }
    if (m.method === "Network.loadingFailed") failed.push(reqs.get(m.params.requestId)?.url + " " + m.params.errorText);
    if (m.method === "Runtime.exceptionThrown") failed.push("JS error: " + m.params.exceptionDetails.exception?.description?.split("\n")[0]);
  });
  await b.cdp("Network.enable"); await b.cdp("Runtime.enable"); await b.cdp("Page.enable");
  await b.cdp("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8 });
  await b.cdp("Emulation.setCPUThrottlingRate", { rate: 4 });
  await b.cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
  /* Marks the moment the shell is replaced by the app, and the moment the
     shell's text first became visible. */
  await b.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `
    window.__t = {}; const t0 = performance.now();
    new MutationObserver(() => { if (!window.__t.app && document.getElementById("root") && !document.getElementById("shell")) window.__t.app = Math.round(performance.now() - t0); }).observe(document, { subtree: true, childList: true });
    const seen = () => { const s = document.querySelector("#shell .seoText"); if (s && !window.__t.shellText && getComputedStyle(s).visibility !== "hidden" && +getComputedStyle(s).opacity > 0) window.__t.shellText = Math.round(performance.now() - t0); if (!window.__t.app) requestAnimationFrame(seen); };
    requestAnimationFrame(seen);
    window.__t.long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration > 80) window.__t.long.push(Math.round(e.startTime) + "+" + Math.round(e.duration)); }).observe({ type: "longtask", buffered: true });
    new MutationObserver(() => { if (!window.__t.cardIn && document.querySelector(".cardName")) window.__t.cardIn = Math.round(performance.now() - t0); }).observe(document, { subtree: true, childList: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__t.lcp = Math.round(e.startTime); window.__t.lcpEl = e.element ? (e.element.tagName + "." + String(e.element.className).split(" ")[0] + (e.url ? " " + e.url.split("/").pop() : "")).slice(0, 60) : ""; } }).observe({ type: "largest-contentful-paint", buffered: true });
  ` });
  const start = Date.now();
  await b.cdp("Page.navigate", { url: base + p });
  await new Promise((r) => setTimeout(r, 12000));
  const t = (await b.cdp("Runtime.evaluate", { expression: "JSON.stringify(window.__t)", returnByValue: true })).result.value;
  const list = [...reqs.values()].filter((r) => r.bytes);
  const t0 = Math.min(...list.map((r) => r.t));
  const kb = (n) => Math.round(n / 1024);
  const total = list.reduce((s, r) => s + r.bytes, 0);
  const big = list.sort((a, b) => b.bytes - a.bytes).slice(0, Number(process.env.TOP || 8)).map((r) => `   ${String(kb(r.bytes)).padStart(5)} KB  at ${Math.round((r.t - t0) * 1000)}ms  ${r.url.replace(base, "").slice(0, 90)}`);
  console.log(`\n${p}  ${t}  ${list.length} requests, ${kb(total)} KB over the wire`);
  console.log(big.join("\n"));
  if (failed.length) console.log("  FAILED:\n   " + failed.slice(0, 10).join("\n   "));
  b.close();
  void start;
}
