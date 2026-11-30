import { useEffect, useRef, useState } from "react";
import MiniBoard from "./MiniBoard";
import PixelAvatar from "./PixelAvatar";

/* Home's main button: a chess board, flat, that is itself "Play Rank Bot".
   A tiny Zlegend2700 walks along the empty ranks either side of the words
   and zaps pieces off the board with a laser, then the board resets. Only
   while the board is on screen and the tab is visible; with reduced motion
   he just stands there. Nothing here does any chess: it's a picture. */

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR";
const startSquares = () => START.split("/").flatMap((row) => [...row].flatMap((c) => (/\d/.test(c) ? Array(Number(c)).fill(null) : [c])));
const fenOf = (sq) => {
  const rows = [];
  for (let r = 0; r < 8; r++) {
    let row = "", gap = 0;
    for (let c = 0; c < 8; c++) {
      const p = sq[r * 8 + c];
      if (p) { if (gap) row += gap; gap = 0; row += p; } else gap++;
    }
    rows.push(row + (gap || ""));
  }
  return rows.join("/") + " w - - 0 1";
};

/* Zlegend2700, small and facing right: spiky green hair, the gold band, his
   blue face, the purple hoodie and a laser gun. Two frames for walking. */
const SPRITE_PAL = { o: "#160a26", h: "#7fdc6a", H: "#4fae4a", g: "#f2c14a", f: "#4fb4d4", F: "#3a8fae", w: "#ffffff", k: "#160a26", p: "#8B2FC9", P: "#5a1d8a", s: "#2a1450", G: "#9aa3b5", c: "#3EE7F5" };
const BODY = [
  "...o.o.o........",
  "..ohohoho.......",
  ".ohhhhhhho......",
  ".oHgggggHo......",
  ".offfffffo......",
  ".offwkffwko.....",
  ".offfffffo......",
  "..oFFFFFo.......",
  ".oppppppo.......",
  "opppppppoGGGGGc.",
  "oPpppppPoGGo....",
  ".oppppppo.......",
];
const FRAMES = [
  [...BODY, ".oPPooPPo.......", ".opo..opo.......", ".oso..oso.......", "................"],
  [...BODY, "..oPPPPo........", "..opooopo.......", "..oso.oso.......", "................"],
];

/* He walks the empty rank in front of each army: rank 6 to zap Black, rank 3 to zap White. */
const LANES = [{ row: 2, targets: [0, 1] }, { row: 5, targets: [6, 7] }];
const ZAPS_PER_ROUND = 6;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export default function HomeBoardButton({ boardColors, pieceImgSrc, hasLiveGame, onClick }) {
  const boxRef = useRef(null);
  const [size, setSize] = useState(0);
  const [squares, setSquares] = useState(startSquares);
  const [hero, setHero] = useState({ col: 3, row: 5, facing: 1, frame: 0, moveMs: 0 });
  const [beam, setBeam] = useState(null);
  const [burst, setBurst] = useState(null);
  const [onScreen, setOnScreen] = useState(false);
  const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  /* The board is as wide as the space it has, up to 380 px. */
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const fit = () => setSize(Math.min(380, Math.floor(el.clientWidth)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    return () => { ro.disconnect(); io.disconnect(); };
  }, []);

  /* The show: walk, turn, zap, repeat; reset the board every few zaps. */
  useEffect(() => {
    if (!onScreen || reduced || !size) return;
    let live = true;
    const board = { sq: startSquares() };
    let at = { col: 3, row: 5 };
    (async () => {
      await wait(900);
      let zaps = 0, lane = 0;
      while (live) {
        if (document.hidden) { await wait(500); continue; }
        const { row, targets } = LANES[lane];
        const choices = [];
        for (const r of targets) for (let c = 0; c < 8; c++) if (board.sq[r * 8 + c]) choices.push(r * 8 + c);
        if (!choices.length || zaps >= ZAPS_PER_ROUND) {
          await wait(900);
          if (!live) return;
          board.sq = startSquares();
          setSquares(board.sq);
          zaps = 0;
          await wait(900);
          continue;
        }
        const target = choices[(Math.random() * choices.length) | 0];
        const tCol = target % 8;
        /* Stand a square or two to the side of the target, on his lane. */
        const side = tCol <= 1 ? 1 : tCol >= 6 ? -1 : (Math.random() < 0.5 ? -1 : 1);
        const col = Math.max(0, Math.min(7, tCol + side * (1 + ((Math.random() * 2) | 0))));
        const dist = Math.abs(col - at.col) + Math.abs(row - at.row);
        const moveMs = Math.max(250, dist * 170);
        const facing = col > at.col ? 1 : col < at.col ? -1 : (tCol >= col ? 1 : -1);
        setHero({ col, row, facing, frame: 0, moveMs });
        /* Legs move while he walks. */
        for (let t = 0, f = 0; t < moveMs; t += 140, f ^= 1) {
          setHero((h) => ({ ...h, frame: f ^ 1 }));
          await wait(140);
          if (!live) return;
        }
        at = { col, row };
        setHero((h) => ({ ...h, frame: 0, facing: tCol >= col ? 1 : -1, moveMs: 0 }));
        await wait(260);
        if (!live) return;
        setBeam({ fromCol: col, fromRow: row, to: target, facing: tCol >= col ? 1 : -1 });
        await wait(170);
        if (!live) return;
        setBeam(null);
        setBurst({ sq: target, id: Math.random() });
        board.sq = board.sq.map((p, i) => (i === target ? null : p));
        setSquares(board.sq);
        zaps++;
        lane ^= 1;
        await wait(950);
      }
    })();
    return () => { live = false; };
  }, [onScreen, reduced, size]);

  const s = size / 8;
  const spriteSize = s * 0.95;
  /* Where his gun is, and the middle of a square, in pixels. */
  const gunAt = (b) => ({ x: b.fromCol * s + s / 2 + b.facing * spriteSize * 0.42, y: b.fromRow * s + s * 0.42 });
  const centre = (sq) => ({ x: (sq % 8) * s + s / 2, y: ((sq / 8) | 0) * s + s / 2 });

  return (
    <div ref={boxRef} className="w-full">
      <button type="button" onClick={onClick} aria-label={hasLiveGame ? "Resume your game" : "Play Rank Bot"}
        className="group relative mx-auto block rounded-lg border-0 bg-transparent p-0 transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
        style={{ width: size || "100%", height: size || 0, boxShadow: "0 12px 28px rgba(0,0,0,0.45)" }}>
        {size > 0 && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 block overflow-hidden rounded-lg">
            <MiniBoard fen={fenOf(squares)} colors={boardColors} pieceImgSrc={pieceImgSrc} size={size} flipped={false} label="" />

            {burst && (
              <span key={burst.id} className="zapBurst absolute block rounded-full"
                style={{ left: centre(burst.sq).x - s * 0.6, top: centre(burst.sq).y - s * 0.6, width: s * 1.2, height: s * 1.2 }} />
            )}
            {beam && (() => {
              const a = gunAt(beam), b = centre(beam.to);
              const len = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
              return <span className="zapBeam absolute block" style={{ left: a.x, top: a.y - 2, width: len, height: 4, transform: `rotate(${ang}rad)`, transformOrigin: "0 50%" }} />;
            })()}

            <span className="absolute block"
              style={{
                left: hero.col * s + (s - spriteSize) / 2, top: hero.row * s + (s - spriteSize) / 2 - s * 0.08,
                width: spriteSize, height: spriteSize,
                transition: hero.moveMs ? `left ${hero.moveMs}ms linear, top ${hero.moveMs}ms linear` : "none",
                transform: `scaleX(${hero.facing})`, filter: "drop-shadow(0 2px 1px rgba(0,0,0,0.6))",
              }}>
              <PixelAvatar rows={FRAMES[hero.frame]} pal={SPRITE_PAL} size={spriteSize} />
            </span>

            {/* The words, on the two empty middle ranks. */}
            <span className="absolute inset-x-0 flex flex-col items-center justify-center gap-1 px-3 text-center" style={{ top: 3 * s, height: 2 * s }}>
              <span className="block tracking-wide"
                style={{ fontFamily: "var(--font-display)", fontSize: Math.max(20, s * 0.62), color: "var(--yellow)", fontStyle: "italic", textShadow: "0 2px 0 #000, 0 0 14px rgba(0,0,0,0.9)" }}>
                {hasLiveGame ? "RESUME GAME" : "PLAY RANK BOT"}
              </span>
              <span className="block text-xs font-bold" style={{ color: "var(--white)", textShadow: "0 1px 2px #000, 0 0 10px rgba(0,0,0,0.95)" }}>
                {hasLiveGame ? "Your game is waiting." : "He finds your level, then plays one step above it."}
              </span>
            </span>
          </span>
        )}
      </button>
    </div>
  );
}
