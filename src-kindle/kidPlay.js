/* Play a grown-up: a live game between the tablet (the kid) and one grown-up
   on any other device (a phone or laptop opening Kinnda's link with
   ?play=<room code>). Owner's design, 2026-12-15: only ever the two of them,
   no lock beyond a room code that isn't shared around.

   Moves travel over Supabase Realtime broadcast on the channel
   "kinnda-<code>" (policies: supabase/015_kinnda_play.sql). Nothing is
   stored on the server: the game lives on the two devices, and whichever
   copy changed last wins when they meet again (each change bumps `ver`).
   The tablet signs nothing in and keeps no Supabase session. */
import { useCallback, useEffect, useRef, useState } from "react";

const URL_ = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
let clientPromise = null;
function client() {
  if (!URL_ || !KEY) return Promise.resolve(null);
  if (!clientPromise) {
    clientPromise = import("@supabase/supabase-js").then(({ createClient }) => createClient(URL_, KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    }));
  }
  return clientPromise;
}

const ROOM_KEY = "kinnda.playRoom";
/* No 0/O or 1/I/L, so a code read off the tablet can't be mistyped. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** The tablet's room code: made once, then always the same, so the grown-up
 *  can bookmark the link. */
export function tabletRoomCode() {
  let code = null;
  try { code = localStorage.getItem(ROOM_KEY); } catch { /* storage unavailable */ }
  if (!code) {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    code = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
    try { localStorage.setItem(ROOM_KEY, code); } catch { /* storage unavailable */ }
  }
  return code;
}

/** A room code from the address (?play=abc123), cleaned up, or null. */
export function codeFromUrl(search = typeof location === "undefined" ? "" : location.search) {
  const raw = new URLSearchParams(search).get("play");
  const code = (raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return code.length >= 4 ? code : null;
}

export const grownUpLink = (code) => `${location.origin}/?play=${code}`;

const fresh = (code, role) => ({ code, gameId: 1, kidColor: 1, moves: [], ver: 0, by: role });

/** Whether `incoming` should replace `mine`: it changed later, or (a tie,
 *  both changed at once) the grown-up's copy wins. */
export function isNewer(incoming, mine, role) {
  if (!incoming || !Array.isArray(incoming.moves) || incoming.code !== mine.code) return false;
  if (incoming.ver !== mine.ver) return incoming.ver > mine.ver;
  return role === "kid" && incoming.by === "grownup" && JSON.stringify(incoming) !== JSON.stringify(mine);
}

/** The shared game for `role` ("kid" | "grownup") in room `code`.
 *  `conn`: "connecting" | "ready" | "error" | "unavailable" (not set up on
 *  this site). `otherHere`: the other device is on the page now.
 *  `update(fn)`: change the game (fn gets the current one) and send it. */
export function useKidPlay({ role, code }) {
  const storeKey = `kinnda.play.${role}`;
  const [game, setGame] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) || "null");
      if (saved && saved.code === code && Array.isArray(saved.moves)) return saved;
    } catch { /* storage unavailable */ }
    return fresh(code, role);
  });
  const gameRef = useRef(game);
  gameRef.current = game;
  const [conn, setConn] = useState("connecting");
  const [otherHere, setOtherHere] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const chanRef = useRef(null);

  useEffect(() => {
    try { localStorage.setItem(storeKey, JSON.stringify(game)); } catch { /* storage unavailable */ }
  }, [storeKey, game]);

  const send = useCallback((event, payload = {}) => {
    chanRef.current?.send({ type: "broadcast", event, payload });
  }, []);

  useEffect(() => {
    let alive = true;
    let sb = null;
    let ch = null;
    setConn("connecting");
    const other = role === "kid" ? "grownup" : "kid";
    client().then((s) => {
      if (!alive) return;
      if (!s) { setConn("unavailable"); return; }
      sb = s;
      /* Private first (the rule for this room in 015); a site that hasn't
         run it yet, with public access still on, falls back to public. */
      const open = (isPrivate) => {
        ch = s.channel(`kinnda-${code}`, { config: { private: isPrivate, broadcast: { self: false }, presence: { key: role } } });
        chanRef.current = ch;
        ch.on("broadcast", { event: "state" }, ({ payload }) => {
          if (isNewer(payload, gameRef.current, role)) { gameRef.current = payload; setGame(payload); }
        })
          .on("broadcast", { event: "sync-request" }, () => send("state", gameRef.current))
          .on("presence", { event: "sync" }, () => setOtherHere(Object.keys(ch.presenceState()).includes(other)));
        ch.subscribe((status, err) => {
          if (!alive) return;
          /* For whoever looks in the console: why a room wouldn't open. */
          if (err) console.warn("Play a grown-up:", isPrivate ? "private" : "public", status, err.message || err);
          if (status === "SUBSCRIBED") {
            setConn("ready");
            ch.track({ role });
            send("sync-request");
            send("state", gameRef.current);
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            if (isPrivate) { s.removeChannel(ch); open(false); } else setConn("error");
          }
        });
      };
      open(true);
    }).catch(() => { if (alive) setConn("error"); });
    return () => {
      alive = false;
      if (sb && ch) sb.removeChannel(ch);
      chanRef.current = null;
      setOtherHere(false);
    };
  }, [code, role, send, attempt]);

  const update = useCallback((fn) => {
    const cur = gameRef.current;
    const next = { ...fn(cur), code, ver: cur.ver + 1, by: role };
    gameRef.current = next;
    setGame(next);
    send("state", next);
  }, [code, role, send]);

  return { game, conn, otherHere, update, retry: () => setAttempt((n) => n + 1) };
}
