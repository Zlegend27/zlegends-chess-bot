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
   as a table. Not part of the site's build.

   Some checks go further than opening a page: { path, steps } taps the
   buttons or links whose text contains each step, in turn, then checks
   what's on screen (SMOKE_FLOWS: every How to play chapter, Puzzle Rank,
   Play with yourself's set-up...). A page can open fine and still crash
   one tap in: How to play's piece drills did, and only a flow catches it.
   __smoke({ flows: false }) skips them.

   Flows marked `board` also make a real move on the board, three ways:
   tap-tap and drag with touch at phone size, and drag with a mouse at
   desktop size (the "moves" column). Dragging on How to play's board was
   missing for a long time because nothing ever tried it.

   Sizes: phone, small, tablet, laptop, desktop (1920x1080), big
   (2560x1440). The default checks phone, laptop and desktop; at desktop
   sizes a board under half the window's height is reported as "small". */
import { contrastFailures } from "./devA11y";
import { LESSONS } from "../data/lessons";

const SIZES = {
  phone: [375, 812],
  small: [320, 640],
  tablet: [768, 1024],
  laptop: [1280, 800],
  desktop: [1920, 1080],
  big: [2560, 1440],
};
export const SMOKE_PATHS = [
  "/", "/play", "/game", "/daily", "/puzzles", "/ranked", "/rush", "/leaderboard",
  "/review", "/lessons", "/openings", "/openings/vienna-game", "/blind", "/guides",
  "/guides/how-to-read-chess-notation", "/watch", "/lobby", "/profile", "/history",
  "/avatar", "/practice", "/terms", "/privacy", "/accessibility", "/tactica",
];

/* Tap-through checks: [label, path, ...button texts]. */
export const SMOKE_FLOWS = [
  ...LESSONS.find((l) => l.id === "how-to-play").chapters.map((c) => ({ label: `How to play: ${c.title}`, path: "/lessons", steps: ["How to play", c.title], board: ["stars", "puzzle"].includes(c.beats[0].type) })),
  { label: "Opening Trainer", path: "/lessons", steps: ["Opening Trainer"] },
  { label: "Openings Library: Italian", path: "/openings", steps: ["Italian Game"] },
  { label: "Puzzle Rank", path: "/puzzles", steps: ["Puzzle Rank"], board: true },
  { label: "Puzzle Rush", path: "/rush", steps: ["Start"], board: true },
  { label: "Daily puzzle", path: "/daily", board: true },
  { label: "Play with yourself", path: "/practice", steps: ["Normal board"], board: true },
  { label: "Play with yourself: set up", path: "/practice", steps: ["Normal board", "Set up"] },
  { label: "Bot game", path: "/game", board: true },
  { label: "Rank Bot game", path: "/play", steps: ["Play vs Bot", "Rank Bot"] },
];

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* Make one move on the page's board: find a piece that shows move dots
   when tapped, then move it to its first dot by tapping (tap, tap) or by
   dragging. Events go to the square under the pointer, as a real finger
   or mouse would send them. Returns "" if it moved, else what went wrong.
   A puzzle can take a wrong move back before the board is redrawn, so the
   puzzle answering ("Not quite", "Correct") also counts as the move going
   through. */
async function tryMove(doc, win, how, kind) {
  const board = doc.querySelector(".board");
  const cells = () => [...doc.querySelectorAll(".board [role=gridcell]")];
  if (!board || cells().length !== 64) return "no board";
  const mid = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  const at = (p) => cells().find((c) => { const r = c.getBoundingClientRect(); return p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom; }) || board;
  const fire = (type, p, el = at(p)) => el.dispatchEvent(new win.PointerEvent(type, { bubbles: true, cancelable: true, clientX: p.x, clientY: p.y, pointerType: kind, button: 0, buttons: type === "pointerup" ? 0 : 1, isPrimary: true, pointerId: 5 }));
  const click = (p, el = at(p)) => el.dispatchEvent(new win.MouseEvent("click", { bubbles: true, cancelable: true, clientX: p.x, clientY: p.y }));
  const tap = async (el) => { const p = mid(el); fire("pointerdown", p, el); fire("pointerup", p, el); click(p, el); await wait(250); };
  const look = () => cells().map((c) => c.querySelector("img")?.getAttribute("src") || "").join("|");
  /* Page text without the board's own labels and without digits (clocks tick). */
  const words = () => { const m = doc.querySelector("main") || doc.body; return m.innerText.replace(/[\d:]/g, ""); };
  let from = -1, to = -1;
  for (let i = 0; i < 64 && from < 0; i++) {
    const c = cells()[i];
    if (!c.querySelector("img")) continue;
    await tap(c);
    const dot = doc.querySelector(".board .dot");
    if (dot) { from = i; to = cells().indexOf(dot.closest("[role=gridcell]")); if (how === "drag") await tap(cells()[i]); }
  }
  if (from < 0 || to < 0) return "no piece showed moves";
  const before = look(), wordsBefore = words();
  const answered = () => words() !== wordsBefore;
  if (how === "tap") await tap(cells()[to]);
  else {
    const A = mid(cells()[from]), B = mid(cells()[to]);
    fire("pointerdown", A);
    for (let k = 1; k <= 8; k++) { fire("pointermove", { x: A.x + (B.x - A.x) * k / 8, y: A.y + (B.y - A.y) * k / 8 }); await wait(30); }
    const ghost = [...doc.querySelectorAll("img")].some((im) => !im.closest("[role=gridcell]") && /absolute|fixed/.test(win.getComputedStyle(im).position) && im.getBoundingClientRect().width > 10);
    fire("pointerup", B);
    click(B, board); // a click after a drag lands on the board, not a square
    await wait(250);
    if (!ghost) return look() === before && !answered() ? "no piece followed the pointer; didn't move" : "moved, but no piece followed the pointer";
  }
  return look() === before && !answered() ? "didn't move" : "";
}

async function checkOne(target, [w, h], light, move) {
  const { path, steps = [], label } = typeof target === "string" ? { path: target } : target;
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
    for (const step of steps) {
      const hit = [...doc.querySelectorAll("button, a, [role=button]")].find((el) => el.textContent.includes(step) && !el.disabled);
      if (!hit) { errors.push(`step not found: "${step}"`); break; }
      hit.click();
      await wait(1200);
    }
    /* Settle every fade-in, so nothing is caught half-drawn. */
    const still = doc.createElement("style");
    still.textContent = "*,*::before,*::after{animation:none!important;transition:none!important}";
    doc.head.appendChild(still);
    await wait(150);

    let moves = "";
    if (move) { const why = await tryMove(doc, win, move.how, move.kind); moves = `${move.kind} ${move.how}: ${why ? "FAILED, " + why : "ok"}`; }
    const boardEl = doc.querySelector(".board");
    const br = boardEl?.getBoundingClientRect();
    const boardSize = !br || !br.width ? "" : br.bottom > h + 2 ? `runs ${Math.round(br.bottom - h)}px below the window` : w >= 1600 && br.width < h * 0.5 ? `small (${Math.round(br.width)}px)` : "";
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
    return { path: label ?? path, size: `${w}x${h}`, crash: crash ? "CRASH" : "", errors: errors.slice(0, 3).join(" | "), moves, board: boardSize, overflow, offscreen: offscreen.join(", "), images: images.join(", "), tiny: tiny.join(", "), contrast: contrast.join(", ") };
  } finally {
    frame.remove();
  }
}

export async function smoke({ paths = SMOKE_PATHS, sizes = ["phone", "laptop", "desktop"], light = false, flows = true } = {}) {
  const before = localStorage.getItem("zlegendsBot.lightTheme");
  const rows = [];
  try {
    for (const path of paths) for (const s of sizes) rows.push(await checkOne(path, SIZES[s] ?? s, light));
    /* Flows at phone size; those with a board also try a move by touch
       (tap and drag) and by mouse at desktop size. */
    if (flows) for (const flow of SMOKE_FLOWS) {
      if (!flow.board) { rows.push(await checkOne(flow, SIZES.phone, light)); continue; }
      rows.push(await checkOne(flow, SIZES.phone, light, { how: "tap", kind: "touch" }));
      rows.push(await checkOne(flow, SIZES.phone, light, { how: "drag", kind: "touch" }));
      rows.push(await checkOne(flow, SIZES.desktop, light, { how: "drag", kind: "mouse" }));
    }
  } finally {
    if (before == null) localStorage.removeItem("zlegendsBot.lightTheme"); else localStorage.setItem("zlegendsBot.lightTheme", before);
  }
  const problems = rows.filter((r) => r.crash || r.errors || /FAILED/.test(r.moves) || r.board || r.overflow || r.offscreen || r.images || r.contrast);
  console.table(rows);
  console.log(`smoke: ${rows.length} checks, ${problems.length} with problems (tiny tap targets listed but not counted)`);
  return rows;
}
