/* Cold phone load of a page, then a tap on something, timing how long until
   a given element shows and listing what the tap downloaded.

     node scripts/perf/clickpath.mjs <url> "<button text>" "<css selector to wait for>" */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const [url, buttonText, waitFor] = process.argv.slice(2);
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const port = 9800 + Math.floor(Math.random() * 100);
const proc = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "clickpath-"))}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
let t; for (let i = 0; i < 60 && !t; i++) { try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page"); } catch { /* starting */ } if (!t) await new Promise((r) => setTimeout(r, 200)); }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const wait = new Map(); const reqs = new Map(); const failed = []; let mark = 0;
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id) return wait.get(m.id)?.(m);
  if (m.method === "Network.requestWillBeSent") reqs.set(m.params.requestId, { url: m.params.request.url, t: m.params.timestamp, after: mark });
  if (m.method === "Network.loadingFinished") { const r = reqs.get(m.params.requestId); if (r) r.bytes = m.params.encodedDataLength; }
  if (m.method === "Network.loadingFailed") failed.push(reqs.get(m.params.requestId)?.url + " " + m.params.errorText);
  if (m.method === "Runtime.exceptionThrown") failed.push("JS error: " + m.params.exceptionDetails.exception?.description?.split("\n")[0]);
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") failed.push("console.error: " + m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 200));
});
const cdp = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, (m) => r(m.result)); ws.send(JSON.stringify({ id: i, method, params })); });
const run = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.value;
await cdp("Network.enable"); await cdp("Runtime.enable"); await cdp("Page.enable");
await cdp("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8 });
await cdp("Emulation.setCPUThrottlingRate", { rate: 4 });
await cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
await cdp("Page.navigate", { url });
await new Promise((r) => setTimeout(r, 6000));
mark = 1;
const res = await run(`(async () => {
  const b = [...document.querySelectorAll("button, a, [role=button]")].find((x) => x.textContent.includes(${JSON.stringify(buttonText)}));
  if (!b) return { error: "no button" };
  const t0 = performance.now(); b.click();
  const frames = [];
  let last = "";
  while (performance.now() - t0 < 10000) {
    const el = document.querySelector(${JSON.stringify(waitFor)});
    const main = document.querySelector("main");
    const state = (el ? "TARGET " : "") + (main ? (main.innerText.trim().slice(0, 40).replace(/\\n/g, " | ") || "(empty main)") : "(no main)");
    if (state !== last) { frames.push(Math.round(performance.now() - t0) + "ms " + state); last = state; }
    if (el) break;
    await new Promise((r) => requestAnimationFrame(r));
  }
  return { frames };
})()`);
console.log(JSON.stringify(res, null, 1));
const after = [...reqs.values()].filter((r) => r.after && r.bytes);
console.log("downloaded after the tap:\n" + after.map((r) => `  ${String(Math.round(r.bytes / 1024)).padStart(5)} KB  ${r.url.slice(0, 110)}`).join("\n"));
if (failed.length) console.log("FAILED:\n  " + failed.join("\n  "));
ws.close(); proc.kill();
