/* ---------------- audio: chiptune loop + SFX ---------------- */
const TRACKS = [
  { name: "Neon Gambit", bpm: 108, bassWave: "square", arpWave: "triangle",
    bass: [45, 45, 52, 45, 48, 48, 55, 48, 43, 43, 50, 43, 47, 47, 54, 50],
    arp:  [69, 72, 76, 81, 79, 76, 72, 69, 67, 72, 76, 84, 83, 79, 76, 71],
    pad:  [57, 60, 64] },
  { name: "Pawn Storm", bpm: 132, bassWave: "square", arpWave: "square",
    bass: [38, 38, 38, 45, 41, 41, 41, 48, 36, 36, 36, 43, 40, 40, 47, 45],
    arp:  [62, 65, 69, 74, 72, 69, 65, 62, 60, 65, 69, 77, 74, 72, 69, 65],
    pad:  [50, 53, 57] },
  { name: "Endgame Drift", bpm: 84, bassWave: "triangle", arpWave: "sine",
    bass: [40, 40, 47, 40, 43, 43, 50, 43, 45, 45, 52, 45, 38, 38, 45, 43],
    arp:  [64, 67, 71, 76, 74, 71, 67, 64, 69, 72, 76, 79, 76, 74, 71, 67],
    pad:  [52, 55, 59] },
  { name: "Check by Wire", bpm: 140, bassWave: "sawtooth", arpWave: "square",
    bass: [47, 47, 54, 47, 50, 50, 57, 50, 45, 45, 52, 45, 49, 49, 56, 50],
    arp:  [71, 74, 78, 83, 81, 78, 74, 71, 69, 74, 78, 86, 85, 81, 78, 73],
    pad:  [59, 62, 66] },
  { name: "Sicilian Sunrise", bpm: 116, bassWave: "triangle", arpWave: "triangle",
    bass: [43, 43, 50, 43, 47, 47, 54, 47, 45, 45, 52, 45, 48, 48, 55, 50],
    arp:  [67, 71, 74, 79, 76, 74, 71, 67, 69, 74, 78, 86, 83, 79, 76, 72],
    pad:  [55, 59, 62] },
  { name: "Blitz Mode", bpm: 156, bassWave: "square", arpWave: "sawtooth",
    bass: [33, 33, 40, 33, 36, 36, 43, 36, 35, 35, 38, 35, 41, 41, 43, 40],
    arp:  [69, 72, 76, 81, 79, 76, 72, 69, 71, 76, 79, 84, 83, 79, 76, 72],
    pad:  [45, 48, 52] },
];

/* Sound effects have their own output, so the music volume doesn't silence
   them and they can be switched off without touching the music. */
const SFX_LEVEL = 0.6;

export function createAudio(initialTrackIdx = 0, initialVolume = 0.6, initialSfxOn = true) {
  const st = { ctx: null, master: null, sfx: null, sfxOn: initialSfxOn, playing: false, nextTime: 0, step: 0, timer: null, volume: initialVolume };
  const f = m => 440 * Math.pow(2, (m - 69) / 12);
  const ensure = () => {
    if (!st.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      st.ctx = new C();
      st.master = st.ctx.createGain();
      st.master.gain.value = st.volume;
      st.master.connect(st.ctx.destination);
      st.sfx = st.ctx.createGain();
      st.sfx.gain.value = st.sfxOn ? SFX_LEVEL : 0;
      st.sfx.connect(st.ctx.destination);
    }
    if (st.ctx.state === "suspended") st.ctx.resume();
  };
  /* A sound effect before any sound has played: starting the browser's
     audio takes about 300 ms on a computer and more on a phone, and doing
     it inside the tap froze the first move of every game for that long
     (the slowest tap on the site). The first sound waits until just after
     the screen has updated instead; the rest play at once. */
  const ready = (again) => {
    if (st.ctx) { ensure(); return true; }
    if (!st.starting) {
      st.starting = true;
      requestAnimationFrame(() => setTimeout(() => { st.starting = false; ensure(); again(); }, 0));
    }
    return false;
  };
  const voice = (freq, t, dur, type, g0, output = st.master) => {
    const o = st.ctx.createOscillator(), g = st.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(g0, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(output);
    o.start(t); o.stop(t + dur + 0.05);
  };
  /** The running AudioContext, for longer sounds made elsewhere. Call it from a tap. */
  st.context = () => { ensure(); return st.ctx; };
  st.trackIdx = ((initialTrackIdx % TRACKS.length) + TRACKS.length) % TRACKS.length;
  const cur = () => TRACKS[st.trackIdx];
  const stepDur = () => 60 / cur().bpm / 2;
  const scheduleStep = (i, t) => {
    const T = cur(), sd = stepDur();
    voice(f(T.bass[i % 16]), t, sd * 0.9, T.bassWave, 0.10);
    voice(f(T.arp[i % 16]), t, sd * 0.8, T.arpWave, 0.085);
    if (i % 32 === 0) for (const n of T.pad) voice(f(n), t, sd * 14, "sawtooth", 0.025);
  };
  const tick = () => {
    while (st.nextTime < st.ctx.currentTime + 0.28) {
      scheduleStep(st.step, st.nextTime);
      st.step++; st.nextTime += stepDur();
    }
  };
  st.toggle = () => {
    if (st.playing) {
      clearInterval(st.timer); st.timer = null; st.playing = false;
    } else {
      ensure();
      st.nextTime = st.ctx.currentTime + 0.06;
      st.timer = setInterval(tick, 90);
      st.playing = true;
    }
    return st.playing;
  };
  st.trackName = () => cur().name;
  st.trackIndex = () => st.trackIdx;
  st.trackCount = () => TRACKS.length;
  const switchTo = idx => {
    st.trackIdx = ((idx % TRACKS.length) + TRACKS.length) % TRACKS.length;
    st.step = 0;
    if (st.playing) st.nextTime = st.ctx.currentTime + 0.06;
    return st.trackName();
  };
  st.next = () => switchTo(st.trackIdx + 1);
  st.prev = () => switchTo(st.trackIdx - 1);
  /* Backgrounding a tab suspends the AudioContext and throttles/pauses
     the setInterval driving tick() -- when both come back, nextTime is
     however far behind ctx.currentTime the app was hidden for, so the
     very next tick()'s `while (nextTime < currentTime + 0.28)` loop
     would try to fire every missed step back-to-back as a burst of
     garbled notes. Call this on visibilitychange-to-visible: resumes
     the context and snaps nextTime back to "now", same as starting
     fresh, instead of "catching up". */
  st.resumeIfNeeded = () => {
    if (!st.ctx) return;
    if (st.ctx.state === "suspended") st.ctx.resume();
    if (st.playing) st.nextTime = st.ctx.currentTime + 0.06;
  };
  st.setVolume = v => { st.volume = v; if (st.master) st.master.gain.value = v; };
  st.setSfxOn = on => { st.sfxOn = on; if (st.sfx) st.sfx.gain.value = on ? SFX_LEVEL : 0; };
  st.sfxMove = () => {
    if (!ready(() => st.sfxMove())) return;
    const t = st.ctx.currentTime;
    voice(520, t, 0.07, "triangle", 0.14, st.sfx);
  };
  st.sfxCapture = () => {
    if (!ready(() => st.sfxCapture())) return;
    const t = st.ctx.currentTime;
    const o = st.ctx.createOscillator(), g = st.ctx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(880, t);
    o.frequency.exponentialRampToValueAtTime(140, t + 0.16);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g); g.connect(st.sfx);
    o.start(t); o.stop(t + 0.2);
  };
  st.sfxWrong = () => {
    if (!ready(() => st.sfxWrong())) return;
    const t = st.ctx.currentTime;
    const o = st.ctx.createOscillator(), g = st.ctx.createGain();
    o.type = "square";
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(90, t + 0.22);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    o.connect(g); g.connect(st.sfx);
    o.start(t); o.stop(t + 0.26);
  };
  /* Checkmate, timed to KingShatter: the crack creeps with small ticks, then
     the king breaks with a snap and a thud and crumbles. */
  st.sfxCheckmate = () => {
    if (!ready(() => st.sfxCheckmate())) return;
    const t = st.ctx.currentTime;
    const rate = st.ctx.sampleRate;
    const noise = st.ctx.createBuffer(1, rate * 0.5, rate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 3;
    const snap = (at, level, length) => {
      const src = st.ctx.createBufferSource(), filter = st.ctx.createBiquadFilter(), g = st.ctx.createGain();
      src.buffer = noise;
      filter.type = "highpass"; filter.frequency.value = 1400;
      g.gain.value = level;
      src.connect(filter); filter.connect(g); g.connect(st.sfx);
      src.start(at, 0, length);
    };
    [0.3, 0.45, 0.6, 0.75, 0.9, 1.02].forEach((at, i) => snap(t + at, 0.1 + i * 0.03, 0.05));
    snap(t + 1.43, 0.6, 0.5);
    const o = st.ctx.createOscillator(), g = st.ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(150, t + 1.45);
    o.frequency.exponentialRampToValueAtTime(38, t + 1.9);
    g.gain.setValueAtTime(0.0001, t + 1.44);
    g.gain.linearRampToValueAtTime(0.6, t + 1.46);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.95);
    o.connect(g); g.connect(st.sfx);
    o.start(t + 1.44); o.stop(t + 2);
    for (let i = 0; i < 9; i++) {
      voice(240 + Math.random() * 520, t + 1.55 + i * 0.075 + Math.random() * 0.04, 0.05, "square", 0.05, st.sfx);
    }
  };
  /* Puzzle Rush clock hitting zero -- two-note alarm buzz. */
  st.sfxTimeUp = () => {
    if (!ready(() => st.sfxTimeUp())) return;
    const t = st.ctx.currentTime;
    [0, 0.16].forEach(off => {
      const o = st.ctx.createOscillator(), g = st.ctx.createGain();
      o.type = "square";
      o.frequency.setValueAtTime(220, t + off);
      g.gain.setValueAtTime(0.0001, t + off);
      g.gain.linearRampToValueAtTime(0.16, t + off + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + off + 0.14);
      o.connect(g); g.connect(st.sfx);
      o.start(t + off); o.stop(t + off + 0.16);
    });
  };
  /* Rush milestone (every 50 solved) -- rising major arpeggio. */
  st.sfxWin = () => {
    if (!ready(() => st.sfxWin())) return;
    const t = st.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      voice(freq, t + i * 0.09, 0.3, "triangle", 0.16, st.sfx);
    });
  };
  return st;
}
