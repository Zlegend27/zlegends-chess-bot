/* Development only: `await __smoke()` in the browser console (dev server)
   opens every page of the site in hidden frames at phone, tablet and laptop
   sizes and reports what's wrong, page by page:

   - crash      the "Something went sideways" screen
   - errors     errors thrown or logged while the page loaded
   - overflow   the page scrolls sideways (wider than the screen)
   - offscreen  visible things sticking out past the right edge
   - images     pictures that failed to load
   - tiny       buttons and links smaller than 32 px to tap
   - contrast   text that fails WCAG AA (from devA11y.js)

   The frames are real browser windows at that width, so phone layouts,
   media queries and the bottom bar are what a phone gets (touch itself
   isn't simulated). Options: __smoke({ paths: ["/play"], sizes: ["phone"],
   light: true }) for the light theme. Returns the rows; also prints them
   as a table. Not part of the site's build. */
import { contrastFailures } from "./devA11y";

const SIZES = {
  phone: [375, 812],
  small: [320, 640],
  tablet: [768, 1024],
  laptop: [1280, 800],
};
export const SMOKE_PATHS = [
  "/", "/play", "/game", "/daily", "/puzzles", "/ranked", "/rush", "/leaderboard",
  "/review", "/lessons", "/openings", "/openings/vienna-game", "/blind", "/guides",
  "/guides/how-to-read-chess-notation", "/watch", "/lobby", "/profile", "/history",
  "/avatar", "/practice", "/terms", "/privacy", "/accessibility", "/tactica",
];

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function checkOne(path, [w, h], light) {
  const frame = document.createElement("iframe");
  frame.style.cssText = `position:fixed;left:-${w + 200}px;top:0;width:${w}px;height:${h}px;border:0;visibility:hidden`;
  document.body.appendChild(frame);
  const errors = [];
  try {
    localStorage.setItem("zlegendsBot.lightTheme", JSON.stringify(!!light));
    frame.src = path;
    await new Promise((r) => { frame.onload = r; setTimeout(r, 8000); });
    const win = frame.contentWindow, doc = frame.contentDocument;
    const origError = win.console.error.bind(win.console);
    win.console.error = (...a) => { errors.push(a.map(String).join(" ").slice(0, 160)); origError(...a); };
    win.addEventListener("error", (e) => errors.push(String(e.message).slice(0, 160)));
    win.addEventListener("unhandledrejection", (e) => errors.push(String(e.reason?.message ?? e.reason).slice(0, 160)));
    await wait(2500);
    /* Settle every fade-in, so nothing is caught half-drawn. */
    const still = doc.createElement("style");
    still.textContent = "*,*::before,*::after{animation:none!important;transition:none!important}";
    doc.head.appendChild(still);
    await wait(150);

    const text = doc.body.innerText;
    const crash = /went sideways/i.test(text);
    const root = doc.scrollingElement;
    const overflow = root.scrollWidth > root.clientWidth + 1 ? `${root.scrollWidth - root.clientWidth}px` : "";
    const visible = (el) => {
      const cs = win.getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const offscreen = [...doc.querySelectorAll("button, a, input, select, textarea, img, h1, h2, p, [role=button]")]
      .filter((el) => visible(el) && !el.closest("[aria-hidden=true]") && el.getBoundingClientRect().right > w + 2)
      .slice(0, 4).map((el) => `${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute("aria-label") || el.alt || "").trim().slice(0, 24)}"`);
    const images = [...doc.images].filter((i) => i.complete && i.naturalWidth === 0 && i.src && !i.src.startsWith("data:")).map((i) => i.src.split("/").pop()).slice(0, 4);
    const tiny = [...doc.querySelectorAll("button, a[href], [role=button], select, input[type=checkbox], input[type=radio]")]
      .filter((el) => visible(el) && !el.closest("[aria-hidden=true]"))
      .filter((el) => { const r = el.getBoundingClientRect(); return r.width < 32 || r.height < 32; })
      .filter((el) => !el.closest("[role=grid], .board, .lessonBoard")) // board squares are their own size
      .slice(0, 6).map((el) => { const r = el.getBoundingClientRect(); return `"${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 18)}" ${Math.round(r.width)}x${Math.round(r.height)}`; });
    let contrast = [];
    try { contrast = contrastFailures(doc, win).slice(0, 4).map((f) => `"${String(f.text ?? f[2] ?? "").slice(0, 20)}" ${f.ratio ?? f[0]}`); } catch { /* checker can't read this page */ }
    return { path, size: `${w}x${h}`, crash: crash ? "CRASH" : "", errors: errors.slice(0, 3).join(" | "), overflow, offscreen: offscreen.join(", "), images: images.join(", "), tiny: tiny.join(", "), contrast: contrast.join(", ") };
  } finally {
    frame.remove();
  }
}

export async function smoke({ paths = SMOKE_PATHS, sizes = ["phone", "laptop"], light = false } = {}) {
  const before = localStorage.getItem("zlegendsBot.lightTheme");
  const rows = [];
  try {
    for (const path of paths) for (const s of sizes) rows.push(await checkOne(path, SIZES[s] ?? s, light));
  } finally {
    if (before == null) localStorage.removeItem("zlegendsBot.lightTheme"); else localStorage.setItem("zlegendsBot.lightTheme", before);
  }
  const problems = rows.filter((r) => r.crash || r.errors || r.overflow || r.offscreen || r.images || r.contrast);
  console.table(rows);
  console.log(`smoke: ${rows.length} checks, ${problems.length} with problems (tiny tap targets listed but not counted)`);
  return rows;
}
