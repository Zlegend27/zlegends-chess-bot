import { useEffect, useRef, useState } from "react";
import Modal from "./Modal";
import { FILM_H, FILM_W, makeFilm } from "../replay/film";
import { makeSound } from "../replay/sound";
import { track } from "../utils/track";
import { reloadIfStaleBuild } from "../utils/staleBuild";

const SITE = "https://www.zlegend2700.com";
/* A phone shares the file straight to an app; a computer saves it. */
const onPhone = () => window.matchMedia("(pointer: coarse)").matches;
const canShareFile = (file) => { try { return onPhone() && !!navigator.canShare?.({ files: [file] }); } catch { return false; } };

/* A lost game's heartbreak replay: it plays at once, and the video to post
   gets made while it does (replay/record.js). `story` comes from
   replay/heartbreak.js. Loaded when it's first opened. */
export default function HeartbreakReplay({ story, moves, color, pieceSrc, boardColors, soundOn, audioCtx, onClose }) {
  const canvasRef = useRef(null);
  const playRef = useRef(null);
  const [film, setFilm] = useState(null);
  const [ended, setEnded] = useState(false);
  const [progress, setProgress] = useState(0);
  /* The finished video, false if this browser can't make one, null until then. */
  const [video, setVideo] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    let raf = 0, source = null;
    (async () => {
      const made = await makeFilm({ story, moves, color, pieceSrc, boardColors });
      if (!made) throw new Error("the game doesn't replay");
      const sound = await makeSound(made.cues, made.length);
      if (abort.signal.aborted) return;
      const g = canvasRef.current.getContext("2d");
      playRef.current = () => {
        cancelAnimationFrame(raf);
        try { source?.stop(); } catch { /* already over */ }
        setEnded(false);
        if (soundOn && sound && audioCtx) {
          source = audioCtx.createBufferSource();
          source.buffer = sound; source.connect(audioCtx.destination); source.start();
        }
        const started = performance.now();
        const frame = () => {
          const t = (performance.now() - started) / 1000;
          made.draw(g, Math.min(t, made.length - 0.01));
          if (t < made.length) raf = requestAnimationFrame(frame); else setEnded(true);
        };
        frame();
      };
      setFilm(made);
      playRef.current();
      try {
        const { makeVideo } = await import("../replay/record");
        const file = await makeVideo(made, sound, { audioCtx, signal: abort.signal, onProgress: (p) => setProgress(Math.floor(p * 20) * 5) });
        if (!abort.signal.aborted) setVideo(file ?? false);
      } catch (e) {
        if (abort.signal.aborted) return;
        console.warn("[replay] no video", e);
        setVideo(false);
      }
    })().catch((e) => { if (!abort.signal.aborted) { reloadIfStaleBuild(e); setFailed(true); } });
    return () => { abort.abort(); cancelAnimationFrame(raf); try { source?.stop(); } catch { /* never started */ } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = () => {
    const url = URL.createObjectURL(video);
    const a = document.createElement("a");
    a.href = url; a.download = `zlegend2700-${video.name}`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  const share = async () => {
    const sheet = canShareFile(video);
    track("share", { kind: "heartbreak", how: sheet ? "sheet" : "save" });
    if (!sheet) { save(); return; }
    try {
      await navigator.share({ files: [video], text: `I was winning on move ${story.moveNumber}. ${SITE}` });
    } catch (e) {
      if (e?.name !== "AbortError") save();
    }
  };

  return (
    <Modal open onClose={onClose} closeLabel="Close the replay" className="replayBox" maxWidth={400}>
      {failed ? <p className="m-0 text-sm" role="alert">The replay didn&apos;t load. Close this and try again.</p> : (
        <>
          <button type="button" className="replayStage" onClick={() => ended && playRef.current?.()} aria-label={ended ? "Watch again" : "Heartbreak replay"}>
            <canvas ref={canvasRef} width={FILM_W * 2 / 3} height={FILM_H * 2 / 3} role="img" aria-label={`You were winning on move ${story.moveNumber}. Zlegend2700 won by checkmate.`} />
            {film && ended && <span className="replayAgain" aria-hidden="true">Watch again</span>}
          </button>
          {video !== false && (
            <button type="button" className="btn gold" style={{ width: "100%" }} disabled={!video} onClick={share}>
              {!video ? `Making your video ${progress}%` : canShareFile(video) ? "Share video" : "Save video"}
            </button>
          )}
        </>
      )}
    </Modal>
  );
}
