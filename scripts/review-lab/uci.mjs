/* The app's own Stockfish build as a child process, for the lab scripts.
   Copy public/stockfish into data/engine first, with a package.json there
   saying {"type":"commonjs"}. */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { MATE } from "../../src/engine/chessEngine.js";

const ENGINE = fileURLToPath(new URL("./data/engine/stockfish-18-lite-single.js", import.meta.url));

export function startEngine(options = []) {
  const proc = spawn("node", [ENGINE], { stdio: ["pipe", "pipe", "ignore"] });
  let buffer = "";
  let onLine = null;
  proc.stdout.on("data", (chunk) => {
    buffer += chunk;
    let i;
    while ((i = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, i).trim();
      buffer = buffer.slice(i + 1);
      onLine?.(line);
    }
  });
  const send = (cmd) => proc.stdin.write(cmd + "\n");
  send("uci");
  options.forEach(send);
  return {
    /** The top line's score at a fixed search size, side to move's view. */
    score: (fen, nodes) => new Promise((resolve) => {
      let score = 0;
      onLine = (line) => {
        const m = line.startsWith("info") && / score (cp|mate) (-?\d+)/.exec(line);
        if (m) score = m[1] === "cp" ? Number(m[2]) : Math.sign(Number(m[2])) * (MATE - Math.abs(Number(m[2])) * 2);
        else if (line.startsWith("bestmove")) { onLine = null; resolve(score); }
      };
      send(`position fen ${fen}`);
      send(`go nodes ${nodes}`);
    }),
    stop: () => proc.kill(),
  };
}
