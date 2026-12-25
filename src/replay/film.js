/* Draws a heartbreak replay (see heartbreak.js) on a canvas, one moment at a
   time: the player's lead, how it went, and Zlegend2700 firing his laser gun
   at the king on the move that ended the game. Upright, for phones, and laid
   out so TikTok's own buttons don't cover the board. The same `t` always
   draws the same picture, so the preview and the saved video match. */
import { ZGUN, ZGUN_PAL } from "../components/PixelAvatar";
import { boardsFor, leadAt, timelineFor } from "./heartbreak";

export const FILM_W = 1080, FILM_H = 1920;
const BOARD = { x: 90, y: 560, size: 900 };
const CELL = BOARD.size / 8;
const BAR = { x: 90, y: 1486, w: 900, h: 56 };
const HERO = 2.6 * CELL;
/* The gun's muzzle on his sprite, as a share of its width and height. */
const MUZZLE = { x: 0.9, y: 0.7 };
const INK = "#0E0620", WHITE = "#F4EFFF", YELLOW = "#F5D93E", CYAN = "#3EE7F5", MAGENTA = "#D94BF0", PANEL = "#1D1038", VIOLET = "#8B2FC9";
const DISPLAY = "'Arial Black', Impact, 'Haettenschweiler', sans-serif";
const BODY = "'Trebuchet MS', 'Segoe UI', sans-serif";
const PIECES = [1, 2, 3, 4, 5, 6];
const SITE = "zlegend2700.com";

const clamp = (v) => Math.max(0, Math.min(1, v));
const share = (t, from, to) => clamp((t - from) / (to - from));
const smooth = (k) => k * k * (3 - 2 * k);
const pop = (k) => 1 + 0.35 * (1 - smooth(k)) ** 2;

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error("picture didn't load"));
  img.src = src;
});
const layer = (w, h, draw) => {
  const c = document.createElement("canvas");
  c.width = Math.round(w); c.height = Math.round(h);
  draw(c.getContext("2d"));
  return c;
};
const sprite = (rows, pal, size) => layer(size, size, (g) => {
  const px = size / rows.length;
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(x * px, y * px, px + 0.5, px + 0.5); } }));
});

function backdrop({ light, dark }) {
  return layer(FILM_W, FILM_H, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, FILM_H);
    sky.addColorStop(0, "#1A0B33"); sky.addColorStop(0.5, "#2A1257"); sky.addColorStop(1, INK);
    g.fillStyle = sky; g.fillRect(0, 0, FILM_W, FILM_H);
    /* Stars in fixed places, so every frame has the same sky. */
    g.fillStyle = WHITE;
    for (let i = 0; i < 90; i++) {
      g.globalAlpha = 0.15 + ((i * 37) % 60) / 100;
      const r = 1.5 + (i % 3);
      g.fillRect((i * 397) % FILM_W, (i * 719) % FILM_H, r, r);
    }
    g.globalAlpha = 1;
    g.fillStyle = VIOLET; g.fillRect(BOARD.x - 8, BOARD.y - 8, BOARD.size + 16, BOARD.size + 16);
    for (let i = 0; i < 64; i++) {
      const c = i % 8, r = (i / 8) | 0;
      g.fillStyle = (c + r) % 2 === 0 ? light : dark;
      g.fillRect(BOARD.x + c * CELL, BOARD.y + r * CELL, CELL, CELL);
    }
  });
}

/** Gets everything loaded and returns { length, draw(ctx, t), cues }, or null
 *  if the game doesn't replay. `pieceSrc(type, isWhite)` gives a piece's
 *  picture, `boardColors` the player's { light, dark }. */
export async function makeFilm({ story, moves, color, pieceSrc, boardColors }) {
  const played = boardsFor(moves);
  if (!played) return null;
  const { boards, squares } = played;
  const time = timelineFor(story, moves);
  const [angry, happy, ...pictures] = await Promise.all([
    loadImage("/bot-angry.webp"), loadImage("/bot-happy.webp"),
    ...PIECES.flatMap((type) => [loadImage(pieceSrc(type, true)), loadImage(pieceSrc(type, false))]),
  ]);
  const size = Math.round(CELL * 0.88);
  const pieceArt = {};
  PIECES.forEach((type, i) => [1, -1].forEach((side, j) => {
    const img = pictures[i * 2 + j];
    /* Some sets' pictures aren't square: keep their shape. */
    const w = img.naturalWidth || 1, h = img.naturalHeight || 1, k = size / Math.max(w, h);
    pieceArt[type * side] = layer(size, size, (g) => g.drawImage(img, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k));
  }));
  const sky = backdrop(boardColors);
  const hero = sprite(ZGUN, ZGUN_PAL, Math.round(HERO));
  const flipped = color === -1;
  const spot = (sq) => {
    const f = sq % 8, r = (sq / 8) | 0;
    return { x: BOARD.x + (flipped ? 7 - f : f) * CELL, y: BOARD.y + (flipped ? r : 7 - r) * CELL };
  };

  const last = moves.length - 1;
  const kingAt = spot(boards[moves.length].indexOf(6 * color));
  const target = { x: kingAt.x + CELL / 2, y: kingAt.y + CELL / 2 };
  /* He lands on whichever side of the king has more room, facing it. */
  const facing = target.x > FILM_W / 2 ? 1 : -1;
  const heroX = Math.max(30 + HERO / 2, Math.min(FILM_W - 30 - HERO / 2, target.x - facing * (HERO / 2 + 2.1 * CELL)));
  const heroY = target.y - (MUZZLE.y - 0.5) * HERO;
  const muzzle = { x: heroX + facing * (MUZZLE.x - 0.5) * HERO, y: target.y };
  const { finish } = time;

  const drawPiece = (g, piece, at, alpha = 1) => {
    if (!piece) return;
    g.globalAlpha = alpha;
    g.drawImage(pieceArt[piece], at.x + (CELL - size) / 2, at.y + (CELL - size) / 2);
    g.globalAlpha = 1;
  };
  const text = (g, words, x, y, px, fill, { font = DISPLAY, style = "italic 900", width = 960, align = "center" } = {}) => {
    g.font = `${style} ${px}px ${font}`;
    const k = Math.min(1, width / g.measureText(words).width);
    if (k < 1) g.font = `${style} ${px * k}px ${font}`;
    g.textAlign = align; g.textBaseline = "middle"; g.lineJoin = "round";
    g.lineWidth = px * k * 0.2; g.strokeStyle = INK; g.strokeText(words, x, y);
    g.fillStyle = fill; g.fillText(words, x, y);
  };
  const stamp = (g, words, y, px, fill, k) => {
    g.save();
    g.globalAlpha = clamp(k * 3);
    g.translate(FILM_W / 2, y); g.scale(pop(k), pop(k));
    text(g, words, 0, 0, px, fill);
    g.restore();
  };

  /* Where the game is at `t`: half-moves done, and the move under way. */
  const stateAt = (t) => {
    if (t >= time.last) return { ply: last, moving: last, k: share(t, time.last, finish.slide) };
    let ply = story.good;
    for (const s of time.steps) {
      if (t < s.t0) break;
      if (s.kind === "skip") ply = Math.min(s.to, s.from + Math.floor(share(t, s.t0, s.t1) * (s.to - s.from)));
      else if (t < s.t1) return { ply: s.index, moving: s.index, k: share(t, s.t0, s.t0 + 0.28) };
      else ply = s.index + 1;
    }
    return { ply, moving: null, k: 0, skipping: time.steps.some((s) => s.kind === "skip" && t >= s.t0 && t < s.t1) };
  };

  const drawBoard = (g, t) => {
    const { ply, moving, k } = stateAt(t);
    const arrived = moving != null && k >= 1;
    const board = boards[arrived ? ply + 1 : ply];
    const lit = moving ?? ply - 1;
    if (lit >= 0) {
      g.fillStyle = YELLOW; g.globalAlpha = 0.45;
      for (const sq of [squares[lit].from, squares[lit].to]) { const at = spot(sq); g.fillRect(at.x, at.y, CELL, CELL); }
      g.globalAlpha = 1;
    }
    const sliding = moving != null && !arrived;
    const kingGone = t >= finish.mate;
    board.forEach((piece, sq) => {
      if (sliding && sq === squares[moving].from) return;
      if (kingGone && piece === 6 * color) return;
      drawPiece(g, piece, spot(sq));
    });
    if (sliding) {
      const a = spot(squares[moving].from), b = spot(squares[moving].to), e = smooth(k);
      drawPiece(g, board[squares[moving].from], { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e });
    }
    if (kingGone) {
      /* The king in nine pieces, thrown away from the beam. */
      const since = t - finish.mate, img = pieceArt[6 * color], n = 3, part = size / n;
      const left = kingAt.x + (CELL - size) / 2, top = kingAt.y + (CELL - size) / 2;
      g.globalAlpha = 1 - share(since, 0.6, 1.1);
      for (let i = 0; i < n * n; i++) {
        const c = i % n, r = (i / n) | 0;
        const vx = facing * 90 + (c - 1) * 190, vy = (r - 1) * 170 - 300 - ((i * 53) % 90);
        g.save();
        g.translate(left + (c + 0.5) * part + vx * since, top + (r + 0.5) * part + vy * since + 900 * since * since);
        g.rotate((((i * 31) % 13) - 6) * since);
        g.drawImage(img, c * part, r * part, part, part, -part / 2, -part / 2, part, part);
        g.restore();
      }
      g.globalAlpha = 1;
    }
  };

  /* Who's winning, along the bottom of the board: the player's share is on
     the left. */
  const drawBar = (g, t) => {
    const { ply } = stateAt(t);
    const lead = t >= time.last ? -2000 : leadAt(story.points, ply);
    let from = leadAt(story.points, Math.max(story.good + 1, ply - 1));
    if (t < time.steps[0].t0) from = story.lead;
    const shown = t < time.steps[0].t0 + 0.2 ? story.lead : lead;
    const mine = (cp) => 0.5 + Math.atan(cp / 250) / Math.PI;
    const step = time.steps.filter((s) => t >= s.t0).at(-1);
    const k = t >= time.last ? share(t, time.last, finish.slide) : step ? smooth(share(t, step.t0, step.t0 + 0.4)) : 1;
    const part = Math.max(0.03, Math.min(0.97, mine(from) + (mine(shown) - mine(from)) * k));
    g.fillStyle = MAGENTA; g.fillRect(BAR.x, BAR.y, BAR.w, BAR.h);
    g.fillStyle = CYAN; g.fillRect(BAR.x, BAR.y, BAR.w * part, BAR.h);
    text(g, "Me", BAR.x + 18, BAR.y + BAR.h / 2 + 2, 34, WHITE, { align: "left" });
    text(g, "Him", BAR.x + BAR.w - 18, BAR.y + BAR.h / 2 + 2, 34, WHITE, { align: "right" });
  };

  const drawHim = (g, t) => {
    const turned = time.slipAt != null ? t >= time.slipAt + 0.35 : t >= time.steps[0].t1 + 0.4;
    const line = t < time.steps[0].t1 ? "Enjoy this part." : t >= time.last ? "Bye." : turned ? "And there it goes." : "Hmm.";
    const box = { x: 90, y: 336, w: 290, h: 194 };
    g.fillStyle = PANEL; g.fillRect(box.x, box.y, box.w, box.h);
    g.lineWidth = 6; g.strokeStyle = turned ? CYAN : "#F05348"; g.strokeRect(box.x, box.y, box.w, box.h);
    const img = turned ? happy : angry;
    const k = Math.min(box.w / img.naturalWidth, box.h / img.naturalHeight);
    const w = img.naturalWidth * k, h = img.naturalHeight * k;
    g.drawImage(img, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h);
    text(g, "ZLEGEND2700", box.x + box.w + 34, box.y + 56, 50, MAGENTA, { align: "left", width: 570 });
    text(g, line, box.x + box.w + 34, box.y + 130, 48, WHITE, { align: "left", width: 570, font: BODY, style: "bold" });
  };

  const drawCaption = (g, t) => {
    if (t >= finish.mate + 0.15) { stamp(g, "Checkmate.", 210, 120, YELLOW, share(t, finish.mate + 0.15, finish.mate + 0.4)); return; }
    const slipShown = time.slipAt != null && t >= time.slipAt;
    const turnAt = slipShown ? time.slipAt : time.steps[0].t1 + 0.1;
    if (t < turnAt || (time.slipAt != null && !slipShown)) {
      stamp(g, "I was winning.", 185, 108, YELLOW, share(t, -0.2, 0.3));
      text(g, `Move ${story.moveNumber}`, FILM_W / 2, 280, 46, WHITE, { font: BODY, style: "bold" });
      return;
    }
    const k = share(t, turnAt, turnAt + 0.25);
    const jump = time.steps.at(-1).index - 1 === last - 2 ? time.steps.at(-3) : null;
    const later = jump?.kind === "skip" ? Math.round((jump.to - jump.from) / 2) : 0;
    if (later >= 3 && t >= jump.t0) { stamp(g, `${later} moves later`, 210, 100, YELLOW, share(t, jump.t0, jump.t0 + 0.25)); return; }
    if (slipShown) stamp(g, `Then I played ${moves[story.slip]}`, 210, 100, YELLOW, k);
    else stamp(g, "Then he woke up.", 210, 100, YELLOW, k);
  };

  const drawFinish = (g, t) => {
    if (t < finish.jump) return;
    const k = share(t, finish.jump, finish.land), e = smooth(k);
    const from = { x: 235, y: 430 };
    const x = from.x + (heroX - from.x) * e, y = from.y + (heroY - from.y) * e - Math.sin(k * Math.PI) * 190;
    const kick = t >= finish.fire ? Math.exp(-(t - finish.fire) * 9) * 26 : 0;
    if (t >= finish.fire && t < finish.beamEnd) {
      const on = share(t, finish.fire, finish.fire + 0.1), fade = 1 - share(t, finish.beamEnd - 0.12, finish.beamEnd);
      const tip = muzzle.x + (target.x - muzzle.x) * on;
      g.lineCap = "round";
      for (const [width, fill, alpha] of [[64, YELLOW, 0.3], [34, YELLOW, 0.85], [14, "#FFFFFF", 1]]) {
        g.globalAlpha = alpha * fade; g.strokeStyle = fill; g.lineWidth = width;
        g.beginPath(); g.moveTo(muzzle.x, muzzle.y); g.lineTo(tip, target.y); g.stroke();
      }
      g.globalAlpha = 1;
    }
    if (t >= finish.mate) {
      const b = share(t, finish.mate, finish.mate + 0.45);
      if (b < 1) {
        g.globalAlpha = 1 - b; g.strokeStyle = YELLOW; g.lineWidth = 30 * (1 - b) + 4;
        g.beginPath(); g.arc(target.x, target.y, 40 + 230 * b, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
      }
    }
    g.save();
    g.translate(x - facing * kick, y); g.scale(facing, 1);
    g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 18; g.shadowOffsetY = 8;
    g.drawImage(hero, -HERO / 2, -HERO / 2, HERO, HERO);
    g.restore();
  };

  const drawCard = (g, t) => {
    const k = share(t, finish.card, finish.card + 0.25);
    if (!k) return;
    g.globalAlpha = 0.9 * k; g.fillStyle = INK; g.fillRect(0, 0, FILM_W, FILM_H); g.globalAlpha = k;
    const w = 860, h = w * (happy.naturalHeight / happy.naturalWidth);
    g.drawImage(happy, (FILM_W - w) / 2, 480, w, h);
    g.globalAlpha = 1;
    stamp(g, "Can you beat him?", 1190, 104, YELLOW, k);
    g.globalAlpha = k;
    text(g, SITE, FILM_W / 2, 1320, 70, WHITE, { font: BODY, style: "bold" });
    g.globalAlpha = 1;
  };

  return {
    length: time.length,
    draw(g, t) {
      /* The canvas can be any size of the same shape. */
      const scale = g.canvas.width / FILM_W;
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.drawImage(sky, 0, 0);
      const shake = t >= finish.mate ? Math.exp(-(t - finish.mate) * 7) * 22 : 0;
      g.save();
      g.translate(Math.sin(t * 90) * shake, Math.cos(t * 70) * shake);
      drawBoard(g, t);
      drawBar(g, t);
      drawHim(g, t);
      drawFinish(g, t);
      g.restore();
      drawCaption(g, t);
      drawCard(g, t);
    },
    /* What to hear, and when (sound.js). */
    cues: [
      ...time.steps.flatMap((s) => (s.kind === "skip"
        ? [{ at: s.t0, sound: "skip", length: s.t1 - s.t0 }]
        : [{ at: s.t0 + 0.2, sound: moves[s.index].includes("x") ? "capture" : "move" }])),
      ...(time.slipAt != null ? [{ at: time.slipAt + 0.3, sound: "wrong" }] : []),
      { at: time.last + 0.28, sound: moves[last].includes("x") ? "capture" : "move" },
      { at: finish.jump, sound: "jump" }, { at: finish.fire, sound: "laser" }, { at: finish.mate, sound: "boom" },
      { at: finish.card, sound: "card" },
    ],
  };
}
