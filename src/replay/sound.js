/* The heartbreak replay's sound, made into one recording up front so the
   preview and the saved video play the same thing. No files: a few synth
   sounds in the style of the site's own (audio/chiptune.js). */
const RATE = 48000;

function tone(ctx, at, { from, to = from, length, type = "triangle", level }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + length);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(level, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  o.connect(g); g.connect(ctx.destination);
  o.start(at); o.stop(at + length + 0.02);
}

function crash(ctx, at, length, level) {
  const buffer = ctx.createBuffer(1, Math.round(RATE * length), RATE);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = buffer; g.gain.value = level;
  src.connect(g); g.connect(ctx.destination);
  src.start(at);
}

const SOUNDS = {
  move: (ctx, at) => tone(ctx, at, { from: 520, length: 0.09, level: 0.35 }),
  capture: (ctx, at) => tone(ctx, at, { from: 880, to: 140, length: 0.18, type: "sawtooth", level: 0.25 }),
  wrong: (ctx, at) => tone(ctx, at, { from: 220, to: 90, length: 0.4, type: "square", level: 0.2 }),
  skip: (ctx, at, { length }) => { for (let i = 0; i < 8; i++) tone(ctx, at + (i * length) / 8, { from: 380 + i * 45, length: 0.05, level: 0.18 }); },
  jump: (ctx, at) => tone(ctx, at, { from: 220, to: 760, length: 0.3, type: "square", level: 0.14 }),
  laser: (ctx, at) => {
    tone(ctx, at, { from: 2400, to: 160, length: 0.36, type: "sawtooth", level: 0.32 });
    tone(ctx, at, { from: 1300, to: 90, length: 0.4, type: "square", level: 0.16 });
  },
  boom: (ctx, at) => { crash(ctx, at, 0.8, 0.4); tone(ctx, at, { from: 150, to: 36, length: 0.7, type: "sine", level: 0.5 }); },
  card: (ctx, at) => [392, 523.25, 659.25].forEach((f, i) => tone(ctx, at + i * 0.11, { from: f, length: 0.4, level: 0.25 })),
};

/** The whole soundtrack as an AudioBuffer, or null where that isn't possible. */
export async function makeSound(cues, length) {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Offline) return null;
  try {
    const ctx = new Offline(2, Math.ceil(RATE * length), RATE);
    for (const cue of cues) SOUNDS[cue.sound](ctx, cue.at, cue);
    return await ctx.startRendering();
  } catch {
    return null;
  }
}
