/* Plays the real Rank Bot (the code in src/, not a copy of its rules) against
   Maia3 as the player. Maia3 is trained on human games, so it makes the
   mistakes people of a rating make, where rankbot-sim.mjs only copies how much
   they lose. The bot predicts replies with the same model, so his traps work
   a little better here than on people. Read results as "better than", not as
   real win rates.

   Usage: node scripts/review-lab/rankbot-maia-sim.mjs <out.jsonl> <gamesPerPlayer> <processes> [srcDir] [players]
     srcDir   another checkout's src folder, to measure an older version
     players  only these, by name, separated by commas
   Needs onnxruntime-node (npm i --no-save onnxruntime-node).
   Summarize with rankbot-maia-report.mjs. */
import { spawn, fork } from "node:child_process";
import { appendFileSync, copyFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
/* `slip` is how often a player ignores the model and plays any legal move:
   Maia3 stops at 600, and real newcomers are weaker than that. */
const PLAYERS = [
  { name: "newcomer", elo: 600, slip: 0.12 },
  { name: "800", elo: 800, slip: 0 },
  { name: "1200", elo: 1200, slip: 0 },
  { name: "1600", elo: 1600, slip: 0 },
  { name: "2000", elo: 2000, slip: 0 },
  /* Stockfish held to a rating: a different kind of player, which the bot
     can't predict with his own model and which converts a lead well. */
  { name: "stockfish 1500", elo: 1500, engine: true },
  { name: "stockfish 2000", elo: 2000, engine: true },
];
const MAX_PLIES = 220;
/* A Rank Bot player has a history: each simulated one plays this many games
   in a row, so his read of them settles as it does in the app. */
const SERIES = 2;

async function bundle(srcDir) {
  const { rolldown } = await import("rolldown");
  const dir = mkdtempSync(join(tmpdir(), "rankbot-"));
  const entry = join(dir, "entry.js");
  const src = (p) => JSON.stringify(join(srcDir, p));
  writeFileSync(entry, `export * from ${src("engine/shadowBot.js")}; export { newGameState } from ${src("utils/rankBotShadow.js")};
export * from ${src("engine/chessEngine.js")}; export { uciOf } from ${src("utils/chessMoves.js")};
export { tokensFor, moveChances } from ${src("utils/maiaEncoding.js")}; export { PTS } from ${src("utils/material.js")};
export { hangingPieces } from ${src("utils/gradeGame.js")};
export { warmMaia, isMaiaReady } from ${src("engine/maiaEngine.js")};`);
  const build = await rolldown({ input: entry, platform: "node" });
  const file = join(dir, "bot.mjs");
  await build.write({ file, format: "esm", codeSplitting: false });
  for (const ext of ["js", "wasm"]) copyFileSync(join(ROOT, `public/stockfish/stockfish-18-lite-single.${ext}`), join(dir, `engine.${ext}`));
  writeFileSync(join(dir, "package.json"), '{"type":"commonjs"}');
  return { file, engine: join(dir, "engine.js") };
}

/* Stand-ins for the browser workers the bot talks to. */
function installWorkers(engineFile, predict) {
  globalThis.Worker = class {
    constructor(url) {
      this.listeners = [];
      this.maia = String(url).includes("maiaWorker");
      if (this.maia) return;
      this.proc = spawn("node", [engineFile], { stdio: ["pipe", "pipe", "ignore"] });
      let rest = "";
      this.proc.stdout.on("data", (chunk) => {
        const parts = (rest + chunk).split("\n");
        rest = parts.pop();
        for (const line of parts) for (const l of [...this.listeners]) l({ data: line.trim() });
      });
    }
    addEventListener(_, l) { this.listeners.push(l); }
    removeEventListener(_, l) { this.listeners = this.listeners.filter((x) => x !== l); }
    terminate() { this.proc?.kill(); }
    postMessage(m) {
      if (!this.maia) { this.proc.stdin.write(m + "\n"); return; }
      (m.load ? Promise.resolve(null) : predict(m)).then((chances) => this.onmessage({ data: { id: m.id, chances } }));
    }
  };
}

const sample = (chances) => {
  let r = Math.random();
  for (const [uci, c] of Object.entries(chances)) { r -= c; if (r <= 0) return uci; }
  return Object.keys(chances)[0];
};

/* An engine playing at a set rating. */
function ratedEngine(engineFile) {
  const worker = new globalThis.Worker(engineFile);
  return (fen, elo) => new Promise((done) => {
    const onLine = ({ data }) => {
      if (!data.startsWith("bestmove")) return;
      worker.removeEventListener("message", onLine);
      done(data.split(" ")[1]);
    };
    worker.addEventListener("message", onLine);
    for (const line of ["setoption name UCI_LimitStrength value true", `setoption name UCI_Elo value ${elo}`, `position fen ${fen}`, "go nodes 60000"]) worker.postMessage(line);
  });
}

async function playGame(bot, predict, engineMove, player, state, botWhite) {
  const eng = bot.createEngine();
  const material = (side) => {
    let n = 0;
    for (let i = 0; i < 64; i++) { const p = eng.pieceAt(i); if (p) n += Math.sign(p) * side * (bot.PTS[Math.abs(p)] || 0); }
    return n;
  };
  const moves = [];
  const notes = [];
  let end = null;
  while (eng.plyCount() < MAX_PLIES) {
    const legal = eng.legalMoves();
    if (!legal.length) { end = eng.inCheckNow() ? "mate" : "draw"; break; }
    if (eng.halfClock() >= 100 || eng.repetitionCount() >= 3 || eng.insufficientMaterial()) { end = "draw"; break; }
    const ply = eng.plyCount();
    const fen = eng.fen();
    const all = legal.map(bot.uciOf);
    let uci;
    if ((ply % 2 === 0) === botWhite) {
      const res = await bot.chooseShadowMove(fen, ply, state);
      uci = res.uci;
      /* How likely a person of about his level is to play this. */
      const human = await predict({ fen, selfElo: Math.max(1000, player.elo + 200), oppoElo: player.elo, ucis: all });
      const { v, mode, phase, lead, after, rank, step, totalMs, cost, playerElo } = res.note;
      /* The most he could win for free here, and whether he took it. */
      const free = bot.hangingPieces(eng);
      const offer = Math.max(0, ...Object.values(free));
      const move = eng.moveFromUci(uci);
      const took = offer > 0 && (free[bot.M120TO64[bot.mTo(move)]] ?? 0) >= offer - 1;
      eng.make(move);
      const hung = Math.max(0, ...Object.values(bot.hangingPieces(eng)));
      notes.push({ hung, offer, took, check: eng.inCheckNow(), ply, v, mode, phase, lead, after, rank, step, ms: totalMs, cost, playerElo, human: human[uci], top: Math.max(...Object.values(human)), legal: all.length,
        mat: material(botWhite ? -1 : 1) });
    } else {
      uci = player.engine ? await engineMove(fen, player.elo) : Math.random() < player.slip ? all[(Math.random() * all.length) | 0]
        : sample(await predict({ fen, selfElo: player.elo, oppoElo: player.elo + 100, ucis: all }));
      eng.make(eng.moveFromUci(uci));
    }
    moves.push(uci);
  }
  const winner = end === "mate" ? (((eng.plyCount() % 2 === 0) === botWhite) ? "player" : "bot") : end === "draw" ? "draw" : "unfinished";
  return { player: player.name, botWhite, plies: eng.plyCount(), winner, notes, moves };
}

if (process.argv[2] === "--worker") {
  const [, , , botFile, engineFile] = process.argv;
  const ort = createRequire(process.env.ORT_FROM || import.meta.url)("onnxruntime-node");
  const bot = await import(pathToFileURL(botFile));
  const model = await ort.InferenceSession.create(join(ROOT, "public/maia3/maia3-5m.fp16.onnx"), { graphOptimizationLevel: "basic", intraOpNumThreads: 1, interOpNumThreads: 1 });
  const predict = async ({ fen, selfElo, oppoElo, ucis }) => {
    const out = await model.run({
      tokens: new ort.Tensor("float32", bot.tokensFor(fen), [1, 64, 12]),
      elo_self: new ort.Tensor("float32", Float32Array.of(selfElo), [1]),
      elo_oppo: new ort.Tensor("float32", Float32Array.of(oppoElo), [1]),
    });
    return bot.moveChances(out.logits_move.data, ucis, fen);
  };
  installWorkers(engineFile, predict);
  const engineMove = ratedEngine(engineFile);
  bot.warmMaia();
  process.on("message", async (job) => {
    let state = bot.newGameState();
    for (let g = 0; g < SERIES; g++) {
      const rec = await playGame(bot, predict, engineMove, job.player, state, (g + job.n) % 2 === 0);
      appendFileSync(job.out, JSON.stringify({ ...rec, seriesGame: g }) + "\n");
      state = bot.newGameState(state);
    }
    process.send("next");
  });
  process.send("next");
} else {
  const [, , out, games = "8", processes = "4", srcDir = join(ROOT, "src"), only] = process.argv;
  const { file, engine } = await bundle(resolve(srcDir));
  const jobs = [];
  for (let n = 0; n < Math.ceil(Number(games) / SERIES); n++) for (const player of PLAYERS) if (!only || only.split(",").includes(player.name)) jobs.push({ player, n, out: resolve(out) });
  const total = jobs.length;
  let done = 0;
  await Promise.all(Array.from({ length: Number(processes) }, () => new Promise((finished, failed) => {
    const child = fork(fileURLToPath(import.meta.url), ["--worker", file, engine]);
    let busy = false;
    child.on("message", () => {
      if (busy) console.log(`${++done}/${total} players done`);
      const job = jobs.shift();
      busy = !!job;
      if (job) child.send(job); else { child.kill(); finished(); }
    });
    child.on("exit", (code) => { if (code) failed(new Error(`worker stopped with ${code}`)); });
  })));
  process.exit(0);
}
