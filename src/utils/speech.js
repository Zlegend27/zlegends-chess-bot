/* ================================================================
   Blind Chess — browser speech services.

   Thin wrappers over the Web Speech API (free, on-device/browser
   provided — deliberately no paid cloud STT/TTS; see the blind-mode
   design discussion). Both degrade gracefully: recognition reports
   supported:false on browsers without it (Firefox), and speak()
   resolves immediately if speechSynthesis is missing, so BlindMode
   can always fall back to its text input.
   ================================================================ */

/* ---------------- voice selection ----------------
   The browser's DEFAULT voice is usually its most robotic one. Most
   browsers also ship far better voices for free — Edge's "Natural"
   voices and Chrome's network-backed "Google" voices are dramatically
   more human — so rank what's installed and auto-pick the best. */

function scoreVoice(v) {
  if (!/^en([-_]|$)/i.test(v.lang)) return -1;
  let s = 0;
  const name = v.name.toLowerCase();
  if (name.includes("natural") || name.includes("neural")) s += 40;
  if (name.includes("google")) s += 20;
  if (name.includes("online")) s += 8;
  if (!v.localService) s += 4;      // network voices are usually the good ones
  if (/^en-US/i.test(v.lang)) s += 2;
  return s;
}

/** Voices load asynchronously in Chrome — resolves once they exist
 *  (or with [] on browsers with no voices at all). */
export function loadVoices() {
  const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
  if (!synth) return Promise.resolve([]);
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => resolve(synth.getVoices());
    synth.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 1500); // some browsers never fire the event
  });
}

export function rankEnglishVoices(voices) {
  return voices
    .map(v => ({ voice: v, score: scoreVoice(v) }))
    .filter(x => x.score >= 0)
    .sort((a, b) => b.score - a.score)
    .map(x => x.voice);
}

/* Chrome bug: network voices go silent partway through utterances longer
   than ~200 characters (and synthesis stalls entirely after ~15s). Board
   reads easily exceed that, so split into sentence-sized chunks — each
   chunk is its own utterance, spoken back to back. */
function chunkForSpeech(text, maxLen = 180) {
  const sentences = text.split(/(?<=[.?!])\s+/);
  const chunks = [];
  let cur = "";
  for (const s of sentences) {
    if (cur && cur.length + s.length + 1 > maxLen) { chunks.push(cur); cur = s; }
    else cur = cur ? cur + " " + s : s;
    /* a single monster sentence still needs splitting — break on commas */
    while (cur.length > maxLen) {
      const cut = cur.lastIndexOf(", ", maxLen);
      if (cut < 40) break;
      chunks.push(cur.slice(0, cut + 1));
      cur = cur.slice(cut + 2);
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

/** TTS with a strict queue — announcements must never talk over each
 *  other ("Knight takes f6, check" arriving mid-"Your move" would be
 *  unintelligible without a board to glance at). */
export function createSpeaker() {
  const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
  let queue = Promise.resolve();
  let enabled = true;
  let voice = null;   // null = browser default until pickBestVoice resolves
  /* Bumped by cancel() so an in-flight chunk loop (see speakOne) notices
     and stops advancing to the next chunk instead of talking through a
     cancellation — this is what let "cancel" only mute the CURRENT
     sentence of a multi-sentence announcement while the rest played on
     regardless (e.g. after closing the panel mid board-read). */
  let cancelToken = 0;
  let primed = false;

  if (synth) loadVoices().then(vs => { if (!voice) voice = rankEnglishVoices(vs)[0] || null; });

  const speakChunk = (text) => new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.rate = 1.0;
    u.onend = resolve;
    u.onerror = resolve;
    /* Chrome sometimes drops the onend event (esp. after cancel()). The
       mic stays off until the speech queue drains, so a lost onend would
       otherwise deafen the app permanently — this generous length-based
       timeout guarantees the queue always drains. */
    setTimeout(resolve, 2000 + text.length * 120);
    /* speak() can throw synchronously on mobile when the audio session
       is in a bad state (e.g. right after backgrounding). Uncaught, that
       throw would reject this promise -- and since speak() below chains
       onto `queue` with a bare .then(), a single rejection would
       permanently poison every future announcement for the rest of the
       session (a rejected promise's .then(fn) skips fn forever after).
       That silent, permanent "the coach just stopped talking" bug is
       exactly what a bad synth.speak() call would have caused. */
    try { synth.speak(u); } catch { resolve(); }
  });

  const speakOne = async (text, myToken) => {
    if (!synth || !enabled || myToken !== cancelToken) return;
    for (const chunk of chunkForSpeech(text)) {
      if (myToken !== cancelToken) return;
      await speakChunk(chunk);
      if (myToken !== cancelToken) return;
    }
  };

  return {
    supported: !!synth,
    /** Queues text; returned promise resolves when THIS utterance ends. */
    speak(text) {
      /* .catch keeps one failed utterance from wedging every later one:
         without it, a rejected link in the chain makes every subsequent
         .then(() => speakOne(...)) silently skip forever. */
      /* The token is taken now, not when its turn comes: a sentence still
         waiting when the player cancels must not start up afterwards and
         talk into the open microphone. */
      const token = cancelToken;
      queue = queue.then(() => speakOne(text, token)).catch(() => {});
      return queue;
    },
    cancel() {
      cancelToken++;
      queue = Promise.resolve();
      if (synth) synth.cancel();
    },
    setEnabled(on) {
      enabled = on;
      if (!on && synth) { cancelToken++; synth.cancel(); }
    },
    setVoice(v) { voice = v || null; },
    /** Call straight from a tap (Start, a mic tap): iPhone only lets a page
     *  speak once speech has been started by a tap, and a sentence queued
     *  a moment later doesn't count. A silent utterance unlocks it. */
    prime() {
      if (!synth || primed) return;
      try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; synth.speak(u); primed = true; } catch { /* nothing to unlock */ }
    },
    get voiceName() { return voice ? voice.name : null; },
    get speaking() { return !!synth && synth.speaking; },
  };
}

/* How long to wait after the last word. "knight to…" gets time to finish;
   words that already name a move don't. */
const PAUSE_DONE = 900;
const PAUSE_MORE = 2600;
/* After asking the browser for its final answer, before using the words
   it had so far. */
const FINAL_WAIT = 900;
/* No listen lasts longer than this. iPhones can otherwise stay on. */
const LONGEST_LISTEN = 15000;

/** All the results so far as one phrase, with the browser's other guesses
 *  for the last part. Chrome on Android repeats the whole phrase in each
 *  new result ("knight", "knight to f3"), so a repeat replaces the one
 *  before it instead of being added on. */
export function readResults(results) {
  let before = "";
  let last = "";
  for (let i = 0; i < results.length; i++) {
    const t = (results[i][0]?.transcript || "").trim();
    if (!t) continue;
    if (last && !t.toLowerCase().startsWith(last.toLowerCase())) before = `${before} ${last}`.trim();
    last = t;
  }
  const lastResult = results[results.length - 1];
  const guesses = [];
  for (let i = 0; i < (lastResult?.length || 0); i++) {
    const alt = lastResult[i];
    const text = `${before} ${i === 0 ? last : (alt.transcript || "").trim()}`.trim();
    if (text && !guesses.some((g) => g.text.toLowerCase() === text.toLowerCase())) guesses.push({ text, confidence: alt.confidence || 0 });
  }
  return guesses;
}

/** Speech recognition tuned for short move utterances: one phrase per
 *  session, caller restarts between turns (this is also what lets the
 *  conversation layer keep the mic off while TTS plays, so the bot
 *  doesn't hear itself).
 *
 *  onResult(text, confidence, guesses) fires once per listen, with every
 *  guess the browser made; onInterim(text) as the words come in; isDone(text)
 *  says the words so far are already a whole answer. */
export function createRecognizer({ onResult, onInterim, onStart, onEnd, onError, isDone } = {}) {
  const Ctor = typeof window !== "undefined"
    ? (window.SpeechRecognition || window.webkitSpeechRecognition)
    : null;
  if (!Ctor) {
    return { supported: false, start() {}, stop() {}, get active() { return false; }, get blocked() { return false; } };
  }
  /* Permission denials must stop the start/onend/restart loop dead —
     retrying a blocked mic spins forever and hides the problem. The
     caller is told once via onError and start() refuses until reset. */
  let blocked = false;
  let session = null;

  /* Each listen gets its own recognizer. Reusing one meant a tap while the
     last listen was still closing down threw an error, and nothing
     happened. Events from an old listen are ignored. */
  const begin = () => {
    const rec = new Ctor();
    rec.lang = "en-US";
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    const me = { rec, guesses: [], delivered: false, failed: false, timers: {} };
    session = me;
    const current = () => session === me;
    const clear = () => { for (const t of Object.values(me.timers)) clearTimeout(t); me.timers = {}; };
    const after = (name, ms, fn) => { clearTimeout(me.timers[name]); me.timers[name] = setTimeout(() => { if (current()) fn(); }, ms); };
    const close = () => {
      clear();
      if (!current()) return;
      session = null;
      try { rec.abort(); } catch { /* already closed */ }
      if (onEnd) onEnd();
    };
    const deliver = () => {
      if (me.delivered || !me.guesses.length) return;
      me.delivered = true;
      const { guesses } = me;
      close();
      if (onResult) onResult(guesses[0].text, guesses[0].confidence, guesses);
    };
    /* Ask for the final answer (it comes with better guesses), and use
       what's there if none comes: iPhones often never send one. */
    const settle = () => {
      try { rec.stop(); } catch { /* already stopping */ }
      after("final", FINAL_WAIT, deliver);
    };
    rec.onstart = () => { if (current() && onStart) onStart(); };
    rec.onresult = (e) => {
      if (!current() || me.delivered) return;
      const guesses = readResults(e.results);
      if (!guesses.length) return;
      me.guesses = guesses;
      const last = e.results[e.results.length - 1];
      /* Chrome on Android marks half-finished words final, with no score. */
      if (last.isFinal && guesses[0].confidence > 0) { deliver(); return; }
      if (onInterim) onInterim(guesses[0].text);
      after("pause", last.isFinal || isDone?.(guesses[0].text) ? PAUSE_DONE : PAUSE_MORE, settle);
    };
    rec.onend = () => {
      if (!current()) return;
      if (me.guesses.length) { deliver(); return; }
      close();
      /* Ended without a word and without saying why. */
      if (!me.failed && onError) onError("no-speech");
    };
    rec.onerror = (e) => {
      if (!current() || e.error === "aborted") return;
      /* The words so far still count if the browser gave up after them. */
      if (e.error === "no-speech" && me.guesses.length) { deliver(); return; }
      if (e.error === "not-allowed" || e.error === "service-not-allowed") blocked = true;
      me.failed = true;
      close();
      if (onError) onError(e.error);
    };
    after("longest", LONGEST_LISTEN, () => (me.guesses.length ? settle() : (close(), onError?.("no-speech"))));
    try { rec.start(); } catch { close(); if (onError) onError("start-failed"); }
  };

  return {
    supported: true,
    start() {
      if (session || blocked) return;
      begin();
    },
    /** Stops at once and forgets what was heard. */
    stop() {
      const old = session;
      if (!old) return;
      session = null;
      for (const t of Object.values(old.timers)) clearTimeout(t);
      try { old.rec.abort(); } catch { /* not running */ }
      if (onEnd) onEnd();
    },
    /** Done talking: use what was heard so far. */
    finish() {
      const now = session;
      if (!now) return;
      if (!now.guesses.length) { this.stop(); return; }
      now.rec.stop?.();
      clearTimeout(now.timers.pause);
      now.timers.pause = setTimeout(() => { if (session === now) now.rec.onend?.(); }, FINAL_WAIT);
    },
    /** Clears a remembered permission block (e.g. after the user grants
     *  mic access and toggles the mic back on). */
    resetBlock() { blocked = false; },
    get active() { return !!session; },
    get blocked() { return blocked; },
  };
}

/** Explicitly requests mic permission via getUserMedia — unlike
 *  SpeechRecognition.start(), this reliably raises the browser's
 *  permission prompt from a click, and reports denial as a real error
 *  instead of a silent "not-allowed" loop. The track is released
 *  immediately; only the permission grant matters. */
export async function requestMicPermission() {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    return { ok: false, reason: "unsupported" };
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    for (const track of stream.getTracks()) track.stop();
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: e.name === "NotAllowedError" ? "denied" : (e.name || "error") };
  }
}
