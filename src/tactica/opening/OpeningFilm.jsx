import { useEffect, useRef, useState } from "react";
import { filmSound, setFlies, stopMusic, setScore } from "../sound";
import { BrassButton, useBackLayer } from "../ui";

/* The opening: a film made in Blender with the game's own characters
   (scripts/tactica-film), 16 seconds to the question and under 20 with the
   answer. Four clips in public/tactica/film, stacked: the film, the group
   waiting (it loops while the question is up), and one for each ending.
   They have no sound of their own; it plays through the game's audio (see
   filmSound), so the game's volume settings work.

   It opens on a title and Begin (phones only allow sound after a tap).
   `onDone(answer)` gets "yes", "refused" (no, twice), or null if skipped;
   Skip is offered when `skippable`. */
const CLIPS = ["film", "hold", "yes", "refused"];
const WITH_SOUND = ["film", "yes", "refused"];
/* How long the pieces' last line stays up after the refusal. */
const LAST_LINE_MS = 1300;

export default function OpeningFilm({ onDone, skippable = false }) {
  /* title, film, ask (then again, after a first no), yes or refused. */
  const [phase, setPhase] = useState("title");
  const videos = useRef({});
  const sounds = useRef({});
  const doneRef = useRef(false);
  const finish = (answer) => { if (doneRef.current) return; doneRef.current = true; onDone?.(answer); };
  useBackLayer(skippable, () => finish(null));

  useEffect(() => {
    setFlies(false);
    stopMusic(0.6);
    setScore(null);
    const mine = (sounds.current = Object.fromEntries(WITH_SOUND.map((name) => [name, filmSound(name)])));
    return () => { for (const s of Object.values(mine)) s.stop(0.6); setFlies(true); };
  }, []);

  /* Never stuck: if an ending can't play, the game goes on anyway. */
  useEffect(() => {
    if (phase !== "yes" && phase !== "refused") return undefined;
    const t = setTimeout(() => finish(phase), 7000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const start = (name) => {
    const v = videos.current[name];
    v.currentTime = 0;
    return v.play();
  };
  const begin = () => {
    setPhase("film");
    /* A film that can't play still leaves the question. */
    start("film").catch(() => setPhase((p) => (p === "film" ? "ask" : p)));
  };
  const ended = (name) => {
    if (name === "film") { setPhase("ask"); start("hold").catch(() => { /* the film's last picture stays */ }); }
    if (name === "yes") finish("yes");
    if (name === "refused") setTimeout(() => finish("refused"), LAST_LINE_MS);
  };
  const answer = (yes) => {
    if (!yes && phase === "ask") { setPhase("again"); return; }
    const ending = yes ? "yes" : "refused";
    sounds.current.film.stop(0.25);
    setPhase(ending);
    start(ending).catch(() => finish(ending));
  };

  const asking = phase === "ask" || phase === "again";
  const showing = { film: phase !== "title", hold: asking || phase === "yes" || phase === "refused", yes: phase === "yes", refused: phase === "refused" };
  return (
    <div className="tc-film relative mx-auto w-full overflow-hidden" data-phase={phase}>
      {CLIPS.map((name) => (
        <video
          key={name}
          ref={(el) => { videos.current[name] = el; }}
          src={`/tactica/film/${name}.mp4`}
          className="absolute inset-0 block size-full object-cover"
          style={{ opacity: showing[name] ? 1 : 0 }}
          muted playsInline preload="auto" loop={name === "hold"} tabIndex={-1} aria-hidden="true" disablePictureInPicture
          onPlaying={(e) => { const v = e.currentTarget; sounds.current[name]?.stop(0.03); sounds.current[name]?.play(() => v.currentTime); }}
          onWaiting={() => sounds.current[name]?.stop()}
          onPause={(e) => { if (!e.currentTarget.ended) sounds.current[name]?.stop(); }}
          onEnded={() => ended(name)}
          onError={() => { if (name === phase) ended(name); }}
        />
      ))}
      {phase === "title" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 p-6 text-center" style={{ background: "radial-gradient(circle at 50% 40%, #2a1a10, #0c0806)" }}>
          <h1 className="tc-title m-0 leading-tight" style={{ fontSize: "clamp(24px, 8.5vw, 34px)" }}>Chess Tactica</h1>
          <BrassButton onClick={begin}>Begin</BrassButton>
          {skippable && <button type="button" className="tc-link" onClick={() => finish(null)}>Skip the opening</button>}
        </div>
      )}
      {phase === "film" && skippable && (
        <button type="button" className="tc-link absolute top-3 right-3 z-10" onClick={() => finish(null)}>Skip</button>
      )}
      {asking && (
        <div className="tc-film-ask absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 px-6 pt-16 text-center">
          <h2 className="tc-title m-0 text-[21px] leading-tight" aria-live="polite">{phase === "again" ? "Please… will you bond with us?" : "Will you bond with us?"}</h2>
          <div className="flex gap-3">
            <button type="button" className="tc-plank tc-center tc-small" style={{ width: 120 }} onClick={() => answer(true)}>Yes</button>
            <button type="button" className="tc-plank tc-center tc-small" style={{ width: 120 }} onClick={() => answer(false)}>No</button>
          </div>
        </div>
      )}
      {phase === "refused" && (
        <p className="tc-film-ask pointer-events-none absolute inset-x-0 bottom-0 m-0 px-6 pt-16 text-center text-base italic text-[var(--tc-cream)]">Then we will see what you are made of.</p>
      )}
    </div>
  );
}
