/* How the site looks on big screens: opens pages (and tap-through flows)
   at desktop sizes in headless Chrome and reports how much of the screen
   the content uses, how big the board is, and the body text size, with a
   screenshot of each.
     node scripts/perf/desktopcheck.mjs [base] [out-dir]
   Defaults: http://localhost:5173 and a temp folder. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const base = process.argv[2] || "http://localhost:5173";
const outDir = process.argv[3] || fs.mkdtempSync(path.join(os.tmpdir(), "desktop-"));
/* SIZES=1366x768,1920x1080 to choose; the default covers a common laptop,
   1080p and 1440p. */
const SIZES = (process.env.SIZES || "1366x768,1920x1080,2560x1440").split(",").map((x) => x.split("x").map(Number));
const PAGES = [
  ["/", []], ["/play", []], ["/puzzles", []], ["/lessons", []], ["/review", []],
  ["/practice", ["Normal board"]], ["/lessons", ["How to play", "How the pieces move"]], ["/game", []],
  ["/ranked", []], ["/rush", []], ["/openings", []], ["/lobby", []], ["/blind", []], ["/guides", []],
];
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p));
const port = 9300 + Math.floor(Math.random() * 90);
const proc = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), "dchk-"))}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
let t; for (let i = 0; i < 60 && !t; i++) { try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === "page"); } catch { /* starting */ } if (!t) await new Promise((r) => setTimeout(r, 200)); }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const wait = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id) wait.get(m.id)?.(m); });
const cdp = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, (m) => r(m.result)); ws.send(JSON.stringify({ id: i, method, params })); });
const run = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.value;
await cdp("Page.enable"); await cdp("Runtime.enable");

for (const [w, h] of SIZES) {
  await cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  for (const [p, steps] of PAGES) {
    await cdp("Page.navigate", { url: base + p });
    await new Promise((r) => setTimeout(r, 3500));
    for (const step of steps) {
      await run(`(() => { const el = [...document.querySelectorAll("button, a, [role=button]")].find((x) => x.textContent.includes(${JSON.stringify(step)})); el?.click(); })()`);
      await new Promise((r) => setTimeout(r, 1500));
    }
    const m = await run(`(() => {
      const main = document.querySelector("main") || document.body;
      let L = Infinity, R = -Infinity, B = 0;
      for (const el of main.querySelectorAll("*")) {
        const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
        if (!r.width || !r.height || cs.visibility === "hidden" || el.closest("canvas, [aria-hidden=true], .starField") || cs.position === "fixed") continue;
        if (r.width > innerWidth * 0.98) continue; // full-width backgrounds
        L = Math.min(L, r.left); R = Math.max(R, r.right); B = Math.max(B, r.bottom);
      }
      const board = document.querySelector(".board, .kBoard, canvas");
      const b = board?.getBoundingClientRect();
      const p = [...main.querySelectorAll("p, li, span")].find((x) => x.textContent.trim().length > 30);
      const hdr = document.querySelector("header");
      return { content: Math.round(R - L), contentPct: Math.round(100 * (R - L) / innerWidth), usedHeightPct: Math.round(100 * Math.min(B, innerHeight) / innerHeight),
        board: b ? Math.round(b.width) : null, boardPctHeight: b ? Math.round(100 * b.height / innerHeight) : null,
        text: p ? getComputedStyle(p).fontSize : null, header: hdr ? Math.round(hdr.getBoundingClientRect().height) : null,
        sideways: document.documentElement.scrollWidth > innerWidth + 1, boardBelow: b ? Math.round(b.bottom - innerHeight) : null };
    })()`);
    const name = `${w}x${h}${p.replace(/\//g, "_") || "_home"}${steps.length ? "_" + steps.join("-").replace(/\W+/g, "") : ""}.png`;
    const shot = await cdp("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(outDir, name), Buffer.from(shot.data, "base64"));
    console.log(`${w}x${h} ${(p + (steps.length ? " > " + steps.join(" > ") : "")).padEnd(34)} content ${String(m.content).padStart(5)}px (${m.contentPct}%), height used ${m.usedHeightPct}%, board ${m.board ?? "-"}px (${m.boardPctHeight ?? "-"}% of height), text ${m.text}, header ${m.header}${m.sideways ? "  !! SCROLLS SIDEWAYS" : ""}${m.boardBelow > 0 ? "  !! board runs " + m.boardBelow + "px below the screen" : ""}`);
  }
}
console.log("screenshots:", outDir);
ws.close(); proc.kill();
