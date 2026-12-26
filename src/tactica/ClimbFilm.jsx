import { useEffect, useRef, useState } from "react";
import { play as playSound, setScore } from "./sound";
import { useBackLayer } from "./ui";

/* The pieces climb out of the bin and set off into the snow: a film made in
   Blender (scripts/tactica-film/climb.py), shown between the pizza monster
   and the icy lake while the lake builds behind it. The picture is silent;
   its sounds are the game's own, on these moments of it. */
const SOUNDS = [
  [0, "wind", 0.5], [0.15, "cloth2", 0.5], [0.75, "swish", 0.4], [1.12, "thud", 0.45], [1.62, "tap", 0.6], [1.87, "tap", 0.6], [2.17, "tap", 0.6],
  [2.7, "swish", 0.3], [3.0, "step", 0.4], [3.35, "step", 0.4], [3.6, "cloth1", 0.35], [3.95, "step", 0.4], [4.3, "step", 0.35], [4.6, "step", 0.4], [4.95, "step", 0.35], [5.2, "step", 0.4],
  [5.4, "wind", 0.45], [5.6, "step", 0.3], [6.05, "step", 0.3], [6.5, "step", 0.28], [6.95, "step", 0.26], [7.4, "step", 0.22], [7.85, "step", 0.18],
];
const LINE_AT = 5.6;
/** Has the film ready before it is needed. */
export const fetchClimb = () => { fetch("/tactica/film/climb.mp4").catch(() => { /* it is skipped then */ }); };

export default function ClimbFilm({ onDone }) {
  const video = useRef(null);
  const finished = useRef(false);
  const [line, setLine] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const done = () => { if (finished.current) return; finished.current = true; onDone(); };
  useBackLayer(true, done);

  useEffect(() => {
    setScore("wonder");
    let next = 0, frame = 0;
    const listen = () => {
      frame = requestAnimationFrame(listen);
      const t = video.current?.currentTime ?? 0;
      while (next < SOUNDS.length && t > 0 && SOUNDS[next][0] <= t) { playSound(SOUNDS[next][1], { volume: SOUNDS[next][2] }); next++; }
      if (t >= LINE_AT) setLine(true);
    };
    listen();
    video.current?.play().catch(done);
    /* Never stuck: if it can't load or play, the run goes on without it. */
    const give = setTimeout(() => { if (!(video.current?.currentTime > 0)) done(); }, 5000);
    const last = setTimeout(done, 20000);
    return () => { cancelAnimationFrame(frame); clearTimeout(give); clearTimeout(last); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <button type="button" className="absolute inset-0 z-30 block cursor-default appearance-none overflow-hidden border-0 bg-black p-0" onClick={() => { playSound("tap", { volume: 0.4 }); done(); }} aria-label="Skip the film">
      <video ref={video} src="/tactica/film/climb.mp4" className="absolute inset-0 block size-full object-cover" style={{ opacity: leaving ? 0 : 1, transition: "opacity 500ms ease" }} muted playsInline preload="auto" tabIndex={-1} aria-hidden="true" disablePictureInPicture
        onEnded={() => { setLeaving(true); setTimeout(done, 520); }} onError={done} />
      {line && !leaving && <span className="pointer-events-none absolute inset-x-6 bottom-[calc(10%+1.2rem)] text-center text-base italic text-[var(--tc-cream)]" style={{ textShadow: "0 2px 6px #000, 0 0 12px #000" }}>Out of the bin and into the snow.</span>}
      <span className="pointer-events-none absolute right-4 bottom-[calc(3%+env(safe-area-inset-bottom))] text-xs text-[var(--tc-cream-dim)]">Tap to skip</span>
    </button>
  );
}
