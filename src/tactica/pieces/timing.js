/* How long each attack takes on screen. The attack clips were drawn at their
   own speeds (1.5 to 3.6 seconds, the blow landing anywhere from 0.6 to
   1.95), so every capture had a different, slow rhythm. Here each one is
   played to the same beat: a short wind-up (`lead`), the blow held for a
   moment (`hold`), then a quick follow-through (`tail`), in ms. The clips
   themselves are untouched; only the speed they play at changes.

   `hit` and `end` are times in the clip: when the blow lands (see also
   ATTACK_CUES in sound.js) and where the clip stops. Heavier characters get
   slightly longer beats. */
export const BEATS = {
  pawn: { hit: 0.6, end: 1.5, lead: 300, hold: 70, tail: 250 },
  knight: { hit: 1.18, end: 1.9, lead: 430, hold: 110, tail: 280 },
  bishop: { hit: 0.9, end: 2.0, lead: 360, hold: 80, tail: 400 },
  rook: { hit: 1.7, end: 2.8, lead: 450, hold: 100, tail: 350 },
  queen: { hit: 0.8, end: 2.5, lead: 340, hold: 70, tail: 480 },
  king: { hit: 1.95, end: 3.6, lead: 480, hold: 110, tail: 460 },
};

/* Puzzle Rush plays the same beats in this fraction of the time. */
const QUICK = 0.55;

/* The blow that punishes a wrong move ("punish") comes in slower and stops
   on the hit, so you see what took your piece. */
const WEIGHT = { punish: { lead: 1.25, hold: 3 } };

/** The beat of `kind`'s attack at a pace ("full" or "quick"), with the
 *  extra weight of a special blow if it is one. */
export function beatOf(kind, pace = "full", weight = null) {
  const b = BEATS[kind], k = pace === "full" ? 1 : QUICK, w = WEIGHT[weight] ?? { lead: 1, hold: 1 };
  return { hit: b.hit, end: b.end, lead: b.lead * k * w.lead, hold: b.hold * k * w.hold, tail: b.tail * k };
}

/** How fast the clip plays (1 = as drawn) at `t` seconds into it. */
export const speedAt = (beat, t) => (t < beat.hit ? (beat.hit * 1000) / beat.lead : ((beat.end - beat.hit) * 1000) / beat.tail);

/** The whole attack on screen, in ms. */
export const attackMs = (kind, pace) => { const b = beatOf(kind, pace); return b.lead + b.hold + b.tail; };
