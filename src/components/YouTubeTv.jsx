import { useEffect, useRef, useState } from "react";
import { fetchLatestShort } from "../utils/latestShort";
import { track } from "../utils/track";

/* The TV on Home plays your newest Short while it sits near the middle of
   the screen, and pauses when it's scrolled away. Browsers only let a video
   start with sound after the player has tapped something, so the first tap
   on the TV turns sound on for the rest of the visit. Until then it plays
   muted, and the hover label says "Tap for sound".

   The YouTube player is heavy, so it's only loaded once the TV is close to
   the screen. The thumbnail covers the screen until the player reports that
   the video is actually playing, so nothing flashes black. */
const DWELL_MS = 2000;
const PRELOAD_MARGIN = "400px 0px";
/* The player (about 1 MB of YouTube's code) waits until the visitor first
   touches, scrolls or types, or this long, so it never competes with the
   site itself on the first seconds of a visit. */
const HOLD_PLAYER_MS = 5000;

/* The TV is drawn straight on, in a 200 by 250 grid. The screen is taller
   than it is wide, so more of a vertical Short fits on it. */
const VIEW = { w: 200, h: 250 };
const SCREEN = { x: 40, y: 52, w: 120, h: 170 };
const SCREEN_PCT = {
  left: `${(SCREEN.x / VIEW.w) * 100}%`,
  top: `${(SCREEN.y / VIEW.h) * 100}%`,
  width: `${(SCREEN.w / VIEW.w) * 100}%`,
  height: `${(SCREEN.h / VIEW.h) * 100}%`,
};

const BODY = "#8B2FC9";
const SHADE = "#3B1E7A";
const LIGHT = "#A654E0";
const BEZEL = "#2A1450";

/* The Short is vertical (9:16). The player and the thumbnail both fill a 9:16
   frame sized to cover the screen, so they line up exactly and the swap from
   thumbnail to video doesn't jump. Overflow is cropped. */
const FRAME_STYLE = {
  position: "absolute",
  left: "50%",
  top: "50%",
  transform: "translate(-50%, -50%)",
  width: "max(100cqw, calc(100cqh * 9 / 16))",
  height: "max(100cqh, calc(100cqw * 16 / 9))",
  border: 0,
  pointerEvents: "none",
};

function TvBody() {
  return (
    <svg viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} className="block h-auto w-full select-none" aria-hidden="true" shapeRendering="crispEdges">
      <path d="M75 28 L56 6 M125 28 L144 6" stroke={SHADE} strokeWidth="4" strokeLinecap="round" fill="none" />
      <circle cx="56" cy="5" r="5" fill={SHADE} />
      <circle cx="144" cy="5" r="5" fill={SHADE} />
      <rect x="6" y="26" width="188" height="218" rx="14" fill={SHADE} />
      <rect x="10" y="30" width="180" height="210" rx="12" fill={BODY} />
      <rect x="14" y="34" width="172" height="6" rx="3" fill={LIGHT} />
      <rect x={SCREEN.x - 8} y={SCREEN.y - 8} width={SCREEN.w + 16} height={SCREEN.h + 16} rx="10" fill={BEZEL} />
      <rect x={SCREEN.x} y={SCREEN.y} width={SCREEN.w} height={SCREEN.h} fill="#000" />
      <circle cx="180" cy="80" r="5" fill={SHADE} />
      <circle cx="180" cy="100" r="5" fill={SHADE} />
      <rect x="80" y="232" width="40" height="4" rx="2" fill={SHADE} />
    </svg>
  );
}

export default function YouTubeTv() {
  const [video, setVideo] = useState(null);
  const [checked, setChecked] = useState(false);
  const [near, setNear] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const boxRef = useRef(null);
  const frameRef = useRef(null);
  const timerRef = useRef(null);
  const soundRef = useRef(false);
  const playingRef = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);
  /* The comment box under the TV. YouTube can't take a comment from another
     site, or open a video with one typed in, so Send copies it and opens
     the Short (the YouTube app on a phone) for them to paste. */
  const [comment, setComment] = useState("");
  const [copied, setCopied] = useState(false);
  const sendComment = (e) => {
    e.preventDefault();
    const text = comment.trim();
    if (text) navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {});
    track("short_comment", { typed: !!text });
    window.open(`https://www.youtube.com/shorts/${video.id}`, "_blank", "noopener,noreferrer");
  };
  const wantRef = useRef("pause");
  const applyRef = useRef(null);

  useEffect(() => {
    let live = true;
    fetchLatestShort().then((v) => { if (live) { setVideo(v); setChecked(true); } });
    return () => { live = false; };
  }, []);

  /* Load the player only once the TV is about to come on screen, and not
     before the visitor has done something (or HOLD_PLAYER_MS has passed). */
  useEffect(() => {
    if (!video || !boxRef.current) return;
    let io = null;
    const events = ["pointerdown", "keydown", "wheel", "scroll"];
    const arm = () => {
      if (io || !boxRef.current) return;
      for (const ev of events) window.removeEventListener(ev, arm);
      io = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) { setNear(true); io.disconnect(); }
      }, { rootMargin: PRELOAD_MARGIN });
      io.observe(boxRef.current);
    };
    for (const ev of events) window.addEventListener(ev, arm, { passive: true });
    const timer = setTimeout(arm, HOLD_PLAYER_MS);
    return () => {
      clearTimeout(timer);
      for (const ev of events) window.removeEventListener(ev, arm);
      io?.disconnect();
    };
  }, [video]);

  useEffect(() => {
    if (!video || !boxRef.current) return;
    const send = (func) => frameRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: "command", func, args: "" }), "*");
    /* Sends whatever the TV currently wants. Before the player has loaded,
       the frame's onLoad calls this again. */
    const apply = () => {
      if (!frameRef.current) return;
      if (wantRef.current === "play") {
        if (soundRef.current) send("unMute");
        send("playVideo");
      } else {
        send("pauseVideo");
      }
    };
    applyRef.current = apply;
    const playNow = () => {
      if (soundRef.current || navigator.userActivation?.hasBeenActive) {
        soundRef.current = true;
        setSoundOn(true);
      }
      wantRef.current = "play";
      apply();
    };
    const stop = () => {
      clearTimeout(timerRef.current);
      timerRef.current = null;
      wantRef.current = "pause";
      apply();
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        if (!timerRef.current) timerRef.current = setTimeout(playNow, DWELL_MS);
      } else {
        stop();
      }
    }, { rootMargin: "-40% 0px -40% 0px" });
    observer.observe(boxRef.current);
    const onVisibility = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", onVisibility);
    /* YouTube reports its state once it's been asked to listen. The thumbnail
       only comes off when it reports that the video is actually playing. */
    const onMessage = (e) => {
      if (e.source !== frameRef.current?.contentWindow || typeof e.data !== "string") return;
      try {
        const data = JSON.parse(e.data);
        if (data.event === "infoDelivery" && typeof data.info?.playerState === "number") {
          const on = data.info.playerState === 1;
          playingRef.current = on;
          setIsPlaying(on);
          if (on) setPlaying(true);
        }
      } catch { /* not a player message */ }
    };
    window.addEventListener("message", onMessage);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("message", onMessage);
      clearTimeout(timerRef.current);
      applyRef.current = null;
    };
  }, [video]);

  /* A tap plays with sound, or pauses if it's already playing. A tap is the
     one gesture every browser accepts for sound. */
  const tap = () => {
    clearTimeout(timerRef.current);
    timerRef.current = null;
    if (playingRef.current) {
      wantRef.current = "pause";
      applyRef.current?.();
      return;
    }
    soundRef.current = true;
    setSoundOn(true);
    wantRef.current = "play";
    applyRef.current?.();
  };

  const onFrameLoad = () => {
    frameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*");
    /* The player needs a moment after its frame loads before it takes commands. */
    setTimeout(() => applyRef.current?.(), 600);
  };

  const src = video && `https://www.youtube-nocookie.com/embed/${video.id}?enablejsapi=1&mute=1&playsinline=1&controls=0&rel=0&modestbranding=1&origin=${encodeURIComponent(window.location.origin)}`;

  return (
    <div className="flex flex-col items-center gap-2">
      <div ref={boxRef} className="group relative w-[200px] sm:w-[280px] max-w-[88vw] transition hover:-translate-y-0.5">
        <TvBody />
        <div className="absolute overflow-hidden bg-black" style={{ ...SCREEN_PCT, containerType: "size" }}>
          {video ? (
            <>
              {near && (
                <iframe
                  ref={frameRef}
                  src={src}
                  title={video.title || "Latest YouTube Short"}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  onLoad={onFrameLoad}
                  style={FRAME_STYLE}
                />
              )}
              <img
                src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`}
                alt=""
                aria-hidden="true"
                // eslint-disable-next-line react/no-unknown-property -- Preact passes the attribute through as written
                fetchpriority="high"
                style={FRAME_STYLE}
                className={`object-cover transition-opacity duration-300 ${playing ? "opacity-0" : "opacity-100"}`}
              />
              <button
                type="button"
                aria-label={isPlaying ? "Pause your latest Short" : "Play your latest Short with sound"}
                onClick={tap}
                className="absolute inset-0 cursor-pointer border-0 bg-transparent focus-visible:outline-none"
              >
                <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center text-2xl text-white opacity-0 transition-opacity drop-shadow group-hover:opacity-100">
                  {isPlaying ? "❚❚" : "▶"}
                </span>
                {!soundOn && (
                  <span className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/70 px-3 py-1 text-[11px] font-bold text-white opacity-0 transition-opacity group-hover:opacity-100">
                    Tap for sound
                  </span>
                )}
              </button>
            </>
          ) : (
            <div className={"flex size-full items-center justify-center p-2 text-center text-[11px] text-[#D8CBD4]"}>
              {checked ? "Latest Short unavailable right now" : "Loading…"}
            </div>
          )}
        </div>
      </div>
      {video && (
        <form onSubmit={sendComment} className="flex w-[300px] max-w-[88vw] flex-col items-stretch gap-1">
          <span className="flex gap-2">
            <label htmlFor="tvComment" className="sr-only">Comment on this Short</label>
            <input id="tvComment" value={comment} onChange={(e) => { setComment(e.target.value); setCopied(false); }}
              placeholder="Add a comment…" maxLength={500} autoComplete="off" enterKeyHint="send"
              className="modalInput" style={{ flex: 1, minWidth: 0, fontSize: 16 }} />
            <button type="submit" className="btn ghost tvSend" aria-label={comment.trim() ? "Copy my comment and open the Short on YouTube" : "Open the Short on YouTube"}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2.01 21 23 12 2.01 3 2 10l15 2-15 2z" /></svg>
            </button>
          </span>
          {copied && <span role="status" className="text-center text-[11px] font-bold text-cyan">Copied! On YouTube, open the comments, press and hold the box, then tap Paste.</span>}
        </form>
      )}
    </div>
  );
}
