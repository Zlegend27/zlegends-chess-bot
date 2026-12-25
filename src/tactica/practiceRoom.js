/* A 1v1 room with nobody real in it, for trying the 1v1 on a test link or in
   local development, where there is no second person to play (and no way to
   log in). It answers like the Supabase client the lobby and the game talk
   to (channel, presence, broadcast), with a few made-up players: some wait
   for a game, one takes yours after a few seconds, and they play their moves
   with the site's own engine. Never on the live site: VersusMode only loads
   it when `practiceRoomOn` is true, which there is fixed to false. */
import { createEngine } from "../engine/chessEngine";
import { moveBySan } from "../utils/chessMoves";
import { DEFAULT_AVATAR } from "../utils/avatar";
import { isSeekTable, isInviteTable, seekTableId } from "../utils/lobby";

const JOIN_MS = 4500, THINK_MS = 900;
const person = (id, name, elo, look, rest) => ({ id: `test-${id}`, name, elo, avatar: { ...DEFAULT_AVATAR, ...look }, discordUrl: null, joinedAt: 0, playing: null, seat: null, tc: "10+0", ranked: false, ...rest });

export const PRACTICE_ME = { id: "test-you00000", name: "You", avatar: { ...DEFAULT_AVATAR, shirt: 5, hairStyle: 2 }, discordUrl: null };
const crowd = () => [
  person("mira0000", "Mira", 1084, { hairStyle: 1, hair: 4, shirt: 4 }, { tc: "5+0", ranked: true, seat: { table: seekTableId(), side: 0, at: Date.now() - 40_000 } }),
  person("theo0000", "Theo", 962, { skin: 3, hairStyle: 4, shirt: 6 }, { tc: "3+2", seat: { table: seekTableId(), side: 0, at: Date.now() - 20_000 } }),
  person("sana0000", "Sana", 1210, { skin: 2, hairStyle: 5, shirt: 3 }, { playing: "x" }),
];
const RIVAL = person("juno0000", "Juno", 1016, { skin: 0, hairStyle: 1, hair: 5, shirt: 1, extra: 1 }, {});

/** Stands in for the Supabase client. */
export function practiceRoom() {
  const client = {
    /* The game being played, set by VersusMode: tells the rival its colour. */
    match: null,
    channel(name, { config }) {
      const ears = [];
      const timers = new Set();
      const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
      const hear = (type, event, payload) => ears.forEach((e) => { if (e.type === type && e.event === event) e.fn({ payload }); });
      const people = new Map();
      const present = (p) => { people.set(p.id, p); hear("presence", "sync"); };
      const lobby = !name.startsWith("match-");
      const rival = lobby ? null : [...crowd(), RIVAL].find((p) => name.includes(p.id.slice(0, 8)) && p.id !== config.presence.key) ?? RIVAL;

      /* ---- The other side of a game ---- */
      let eng = createEngine(), ply = 0, started = false, lost = false;
      const reply = () => later(() => {
        if (!eng.legalMoves().length) return;
        const move = eng.search(250, 0.12)?.move;
        if (!move) return;
        const san = eng.sanOf(move);
        eng.make(move);
        hear("broadcast", "move", { ply: ply++, san, clocks: null });
      }, THINK_MS + Math.random() * 1200);
      const answers = {
        move: ({ ply: at, san }) => { const m = at === ply ? moveBySan(eng, san) : undefined; if (m === undefined) { lost = true; channel.send({ event: "sync-request" }); return; } eng.make(m); ply++; reply(); },
        /* After a refresh the game is only on the player's side: ask for it. */
        "sync-request": () => hear("broadcast", "sync-request"),
        sync: ({ moves, result }) => {
          if (started && !lost) return;
          started = true; lost = false;
          eng = createEngine(); ply = 0;
          for (const san of moves) { const m = moveBySan(eng, san); if (m === undefined) return; eng.make(m); ply++; }
          const theirs = (client.match?.white.id === rival.id) === (ply % 2 === 0);
          if (!result && theirs) reply();
        },
        "draw-offer": () => later(() => hear("broadcast", "draw-decline"), 1200),
        rematch: () => later(() => hear("broadcast", "rematch"), 900),
      };

      const channel = {
        on(type, { event }, fn) { ears.push({ type, event, fn }); return channel; },
        subscribe(fn) { later(() => { fn("SUBSCRIBED"); if (lobby) crowd().forEach(present); else later(() => present(rival), 250); }, 350); return channel; },
        presenceState: () => Object.fromEntries([...people].map(([id, p]) => [id, [p]])),
        track(p) {
          const before = people.get(p.id)?.seat?.table;
          present(p);
          const table = p.seat?.table;
          if (lobby && table && table !== before && p.seat.side === 0 && !p.playing && (isSeekTable(table) || isInviteTable(table))) {
            later(() => { if (people.get(p.id)?.seat?.table === table) present({ ...RIVAL, tc: p.tc, ranked: p.ranked, seat: { table, side: 1, at: Date.now() } }); }, JOIN_MS);
          }
          if (lobby && !table) { people.delete(RIVAL.id); hear("presence", "sync"); }
        },
        send({ event, payload }) { if (!lobby) answers[event]?.(payload ?? {}); },
        close() { timers.forEach(clearTimeout); },
      };
      return channel;
    },
    removeChannel(channel) { channel.close(); },
  };
  return client;
}
