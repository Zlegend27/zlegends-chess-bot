import { useEffect, useRef, useState } from "react";
import PixelAvatar, { ZPAL, ZPIX } from "./PixelAvatar";

/* Home's main button: "Play Rank Bot" on a solid label, over a short strip
   of chessboard (three ranks, in the player's board colours). Zlegend2700,
   the same sprite as the greeting above it, with a tiny yellow laser gun,
   hops along the strip and zaps a piece now and then; zapped pieces come
   back. Only while it's on screen and the tab is visible; with reduced
   motion he just stands there. The label is opaque, so its text reads the
   same on every board colour and theme. */

const COLS = 8, ROWS = 3;
/* Black's pieces along the top rank, White's along the bottom; he walks the middle. */
const START = {
  0: "r", 1: "n", 6: "n", 7: "r", 2: "b", 5: "b",
  16: "P", 17: "P", 22: "P", 23: "P", 18: "N", 21: "B",
};
/* He only stands and shoots in the columns either side of the label. */
const SPOTS = [0, 1, 6, 7];

/* The site's Zlegend2700 with a small yellow laser gun in his right hand. */
const GUN_PAL = { ...ZPAL, Y: "#F5D93E", Z: "#B8901A", W: "#FFFFFF" };
const GUNNED = (() => {
  const rows = ZPIX.map((r) => [...r]);
  const put = (y, x, c) => { rows[y][x] = c; };
  for (let x = 23; x <= 28; x++) put(21, x, "p");
  put(22, 22, "p"); for (let x = 23; x <= 27; x++) put(22, x, "Y"); put(22, 28, "W");
  put(23, 22, "p"); put(23, 23, "Y"); put(23, 24, "Z"); for (let x = 25; x <= 28; x++) put(23, x, "p");
  put(24, 23, "p"); put(24, 24, "p");
  return rows.map((r) => r.join(""));
})();

const TYPE = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export default function HomeBoardButton({ boardColors, pieceImgSrc, hasLiveGame, onClick, sweetheart }) {
  const boxRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [pieces, setPieces] = useState(START);
  const [hero, setHero] = useState({ col: 0, facing: 1, moveMs: 0, hopping: false });
  const [beam, setBeam] = useState(null);
  const [burst, setBurst] = useState(null);
  const [onScreen, setOnScreen] = useState(false);
  const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const fit = () => setWidth(Math.floor(el.clientWidth));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.4 });
    io.observe(el);
    return () => { ro.disconnect(); io.disconnect(); };
  }, []);

  useEffect(() => {
    if (!onScreen || reduced || !width) return;
    let live = true;
    let at = 0;
    const board = { ...START };
    (async () => {
      await wait(1200);
      while (live) {
        if (document.hidden) { await wait(500); continue; }
        /* A piece he can reach from one of the side columns. */
        const targets = Object.keys(board).map(Number).filter((sq) => SPOTS.includes(sq % COLS));
        if (!targets.length) { Object.assign(board, START); setPieces({ ...board }); await wait(800); continue; }
        const target = targets[(Math.random() * targets.length) | 0];
        const tCol = target % COLS;
        const col = tCol <= 1 ? (tCol === 0 ? 1 : 0) : (tCol === 6 ? 7 : 6);
        const moveMs = Math.max(300, Math.abs(col - at) * 160);
        setHero({ col, facing: col > at ? 1 : col < at ? -1 : (tCol > col ? 1 : -1), moveMs, hopping: col !== at });
        await wait(moveMs);
        if (!live) return;
        at = col;
        const facing = tCol >= col ? 1 : -1;
        setHero({ col, facing, moveMs: 0, hopping: false });
        await wait(300);
        if (!live) return;
        setBeam({ col, facing, to: target });
        await wait(160);
        if (!live) return;
        setBeam(null);
        setBurst({ sq: target, id: Math.random() });
        const gone = board[target];
        delete board[target];
        setPieces({ ...board });
        /* It comes back a little later, so the strip never empties. */
        setTimeout(() => { if (!live) return; board[target] = gone; setPieces({ ...board }); }, 3200);
        await wait(1500);
      }
    })();
    return () => { live = false; };
  }, [onScreen, reduced, width]);

  const s = width / COLS;
  const height = s * ROWS;
  const spriteSize = s * 1.05;
  const centre = (sq) => ({ x: (sq % COLS) * s + s / 2, y: ((sq / COLS) | 0) * s + s / 2 });
  /* The gun's muzzle: right of centre at hand height, mirrored when he faces left. */
  const muzzle = (b) => ({ x: b.col * s + s / 2 + b.facing * spriteSize * 0.4, y: s + (s - spriteSize) / 2 + spriteSize * 0.71 });
  const label = sweetheart
    ? { bg: "var(--sh-lcard)", border: "var(--sh-lborder)", title: "var(--sh-red)", text: "var(--sh-link)" }
    : { bg: "var(--panel)", border: "var(--violet)", title: "var(--yellow)", text: "var(--white)" };

  return (
    <div ref={boxRef} className="w-full">
      <button type="button" onClick={onClick}
        className="group relative block w-full overflow-hidden rounded-2xl border-0 bg-transparent p-0 transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
        style={{ height: height || 132, boxShadow: "0 8px 22px rgba(0,0,0,0.35)" }}>
        {width > 0 && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 block">
            {Array.from({ length: COLS * ROWS }, (_, i) => {
              const light = (((i / COLS) | 0) + (i % COLS)) % 2 === 0;
              const p = pieces[i];
              return (
                <span key={i} className="absolute block" style={{ left: (i % COLS) * s, top: ((i / COLS) | 0) * s, width: s, height: s, background: light ? boardColors.light : boardColors.dark }}>
                  {p && <img src={pieceImgSrc(TYPE[p.toLowerCase()], p === p.toUpperCase())} alt="" className="block size-full p-[6%]" />}
                </span>
              );
            })}
            {burst && (
              <span key={burst.id} className="zapBurst absolute block rounded-full"
                style={{ left: centre(burst.sq).x - s * 0.6, top: centre(burst.sq).y - s * 0.6, width: s * 1.2, height: s * 1.2 }} />
            )}
            {beam && (() => {
              const a = muzzle(beam), b = centre(beam.to);
              const len = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
              return <span className="zapBeam absolute block" style={{ left: a.x, top: a.y - 2, width: len, height: 4, transform: `rotate(${ang}rad)`, transformOrigin: "0 50%" }} />;
            })()}
            <span className={"absolute block" + (hero.hopping ? " zapHop" : "")}
              style={{
                left: hero.col * s + (s - spriteSize) / 2, top: s + (s - spriteSize) / 2,
                width: spriteSize, height: spriteSize,
                transition: hero.moveMs ? `left ${hero.moveMs}ms ease-in-out` : "none",
                filter: "drop-shadow(0 2px 2px rgba(0,0,0,0.55))",
              }}>
              <span className="block" style={{ transform: `scaleX(${hero.facing})` }}>
                <PixelAvatar rows={GUNNED} pal={GUN_PAL} size={spriteSize} />
              </span>
            </span>
          </span>
        )}
        {/* The words, on their own solid label so they read on any board. */}
        <span className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5 rounded-xl border-2 px-1 py-1.5 text-center"
          style={{ width: s * 4 - 6, background: label.bg, borderColor: label.border, boxShadow: "0 4px 14px rgba(0,0,0,0.35)" }}>
          <span className="block whitespace-nowrap leading-tight tracking-wide"
            style={{ fontFamily: "var(--font-display)", color: label.title, fontStyle: "italic", fontSize: Math.max(13, s * 0.37) }}>
            {hasLiveGame ? "RESUME GAME" : "PLAY RANK BOT"}
          </span>
          <span className="block whitespace-nowrap font-bold leading-snug" style={{ color: label.text, fontSize: Math.max(9, s * 0.23) }}>
            {hasLiveGame ? "Your game is waiting" : "He plays one step above you"}
          </span>
        </span>
      </button>
    </div>
  );
}
