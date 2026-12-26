/* Summarizes games from rankbot-maia-sim.mjs, one table per file.

   Usage: node scripts/review-lab/rankbot-maia-report.mjs <file.jsonl> [more.jsonl ...] */
import { readFileSync } from "node:fs";

const pct = (n, of) => `${Math.round((100 * n) / (of || 1))}%`;
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] ?? 0; };
const WINNING_CP = 150;
/* A lead the player keeps for two of their own turns in a row. One turn can
   just be the middle of a trade. */
const held = (list) => Math.max(0, ...list.slice(1).map((v, i) => Math.min(v, list[i])));

function summarize(games) {
  const each = games.map((g) => ({
    ...g, lead: held(g.notes.map((n) => -n.lead)), material: held(g.notes.map((n) => n.mat)),
    aheadFor: g.notes.filter((n) => n.lead <= -WINNING_CP).length,
  }));
  const botWon = each.filter((g) => g.winner === "bot");
  const moves = each.flatMap((g) => g.notes).filter((n) => n.legal > 1);
  const gifts = moves.filter((n) => n.lead < 2000 && n.lead - n.after >= 150);
  return {
    games: each.length,
    botWon: pct(botWon.length, each.length),
    playerWon: pct(each.filter((g) => g.winner === "player").length, each.length),
    /* The player really was winning, by position and then by what they can see. */
    "ahead 1.5+": pct(each.filter((g) => g.lead >= WINNING_CP).length, each.length),
    "ahead 3+": pct(each.filter((g) => g.lead >= 300).length, each.length),
    "up 2+ points": pct(each.filter((g) => g.material >= 2).length, each.length),
    "up 5+ points": pct(each.filter((g) => g.material >= 5).length, each.length),
    /* Moves of his that left a whole piece for free with better ones around. */
    hungPerGame: (moves.filter((n) => n.hung >= 3 && n.rank !== 1).length / each.length).toFixed(1),
    /* A free piece, or a queen, he saw and left alone though it wasn't best. */
    refusedPiecePerGame: (moves.filter((n) => n.offer >= 3 && !n.took && n.rank !== 1).length / each.length).toFixed(2),
    refusedQueenPerGame: (moves.filter((n) => n.offer >= 5 && !n.took && n.rank !== 1).length / each.length).toFixed(2),
    checksPerGame: (moves.filter((n) => n.check).length / each.length).toFixed(1),
    /* The ragebait moment: winning, then lost. */
    comebacks: pct(botWon.filter((g) => g.lead >= WINNING_CP).length, each.length),
    medianBestLead: median(each.map((g) => g.lead)),
    turnsAhead: median(each.filter((g) => g.aheadFor).map((g) => g.aheadFor)),
    plies: median(each.map((g) => g.plies)),
    under20moves: pct(each.filter((g) => g.plies < 40).length, each.length),
    engineFirst: pct(moves.filter((n) => n.rank === 1).length, moves.length),
    /* How often his move is one a person would really consider. */
    humanMoves: pct(moves.filter((n) => n.human >= 0.1).length, moves.length),
    oddMoves: pct(moves.filter((n) => n.human < 0.02).length, moves.length),
    /* Moves that give away 1.5+ pawns, and how many of those no person plays. */
    giftsPerGame: (gifts.length / each.length).toFixed(1),
    oddGifts: pct(gifts.filter((n) => n.human < 0.02).length, gifts.length),
    ms: median(moves.map((n) => n.ms)),
  };
}

for (const file of process.argv.slice(2)) {
  const games = readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const table = {};
  for (const player of [...new Set(games.map((g) => g.player))].sort((a, b) => (Number(a) || 0) - (Number(b) || 0))) table[player] = summarize(games.filter((g) => g.player === player));
  table.ALL = summarize(games);
  console.log(`\n${file}`);
  const rows = Object.keys(table.ALL);
  console.table(Object.fromEntries(rows.map((r) => [r, Object.fromEntries(Object.entries(table).map(([k, v]) => [k, v[r]]))])));
}
