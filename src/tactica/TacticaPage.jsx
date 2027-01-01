import { Component, useEffect, useRef, useState } from "react";
import { savedLiveMatch } from "../pvp/savedMatch";
import { pendingInvite } from "../utils/invite";
import { restoredSeat } from "../utils/lobby";
import { useNoZoom } from "../hooks/useNoZoom";
import { backLayer } from "./ui";
import { loadSetting, saveSetting } from "../utils/storage";
import { noteTacticaChange } from "./accountSync.js";
import { track } from "../utils/track";
import MenuScreen from "./MenuScreen";
import TutorialMode from "./TutorialMode";
import BlitzMode from "./BlitzMode";
import RunMode from "./RunMode";
import BotMode from "./BotMode";
import VersusMode from "./VersusMode";
import MemoryMode from "./MemoryMode";
import TacticaLoading, { useVeil } from "./TacticaLoading";
import OpeningFilm from "./opening/OpeningFilm";
import { loadStory, saveStory, afterOpening } from "./story";
import { unlock, play, setFlies } from "./sound";
import { dropRenderer } from "./stageRenderer";
import "./tactica.css";

/* Chess Tactica: a menu over the bin, and the modes it opens. Everything
   sits inside .tactica, which carries the game's own carved wood and brass
   look (tactica.css). Sound starts on the first touch (phones require it);
   wooden buttons knock, brass ones click, and the bin's flies buzz past
   now and then. */
/* `player` ({ session, profile, displayName, avatar, onSignIn }) is who
   plays 1v1. `start` opens one mode directly (the site's Puzzles tab opens
   "blitz"); leaving that mode then leaves Tactica, back to where it came
   from, instead of stopping at Tactica's own menu.

   The opening plays the first time Tactica's menu would be shown, and leads
   into the Tutorial. After that it never plays by itself: Settings has a
   button to watch it again, which comes back to the menu. It can always be skipped, a first visit too (players
   arriving from a link want to play). It is never put in front of a run. */
/* If the 3D can't start (the phone ran out of graphics memory, or too many
   tabs hold 3D views), Tactica says so in its own words with a way out,
   instead of the whole site's error screen. */
class TacticaGuard extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) {
    track("tactica_error", { message: String(error?.message ?? error).slice(0, 200) });
    if (import.meta.env.DEV) console.error("Tactica crashed:", error);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="tactica">
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center" style={{ background: "radial-gradient(circle at 50% 40%, #2a1a10, #0c0806)" }}>
          <h2 className="tc-title m-0 text-2xl">The board wouldn't open</h2>
          <p className="m-0 max-w-xs text-sm text-[var(--tc-cream-dim)]">Chess Tactica's 3D couldn't start on this device just now. Closing other tabs or apps and trying again usually fixes it.</p>
          <button type="button" className="tc-plank tc-center tc-small" style={{ width: 200 }} onClick={() => window.location.reload()}>Try again</button>
          <button type="button" className="tc-plank tc-center tc-small" style={{ width: 200 }} onClick={this.props.onExit}>Leave Chess Tactica</button>
        </div>
      </div>
    );
  }
}

export default function TacticaPage(props) {
  return <TacticaGuard onExit={props.onExit}><TacticaPageInner {...props} /></TacticaGuard>;
}

function TacticaPageInner({ pieceImgSrc, sweetheart, player, start = null, onExit, onLeaderboard = null, onRegisterBack = null }) {
  /* A 1v1 game still on (a refresh mid-game) goes straight back to it, and
     so does a friend's invite, or one of mine still open. */
  const [screen, setScreen] = useState(() => (savedLiveMatch("tacticaPvpActive", "tacticaPvpMatch") || pendingInvite("tactica") || restoredSeat(loadSetting("tacticaPvpActiveSeat", null)) ? "versus" : start ?? (loadStory().seen ? "menu" : "opening")));
  /* Whether the opening on screen is the first visit's own (it leads into
     the Tutorial), or one asked for from the menu (it leads back there). */
  const firstVisit = useRef(screen === "opening");
  /* Every change of mode goes through the loading screen (TacticaLoading). */
  /* How long players really wait, on their own phones (query 10b in
     supabase/stats.sql): `first` is the wait that includes the download. */
  const waits = useRef(0);
  const veil = useVeil({ onUp: (ms) => track("tactica_load", { mode: screen, ms, first: !waits.current++, width: window.innerWidth }) });
  const goTo = (next) => veil.go(() => setScreen(next), next === "opening");
  /* First load: the screen is already up; it comes down with the first picture. */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { veil.arm(screen === "opening"); }, []);
  /* Skipped on a first visit: straight to the menu (Tutorial is there).
     Watched on a first visit: the Tutorial. */
  const openingDone = (answer) => {
    saveStory(afterOpening(loadStory(), answer));
    const next = firstVisit.current && answer !== null ? "tutorial" : "menu";
    firstVisit.current = false;
    goTo(next);
  };
  const [blitzBest, setBlitzBest] = useState(() => loadSetting("tacticaBlitzBest", 0));
  const toMenu = () => goTo("menu");
  const leave = (mode) => (start === mode ? onExit : toMenu);
  /* A best never goes down: the account's best can arrive after this page
     opened (a sign-in), and a lower score used to overwrite it. */
  const recordBest = (score) => { const best = Math.max(score, loadSetting("tacticaBlitzBest", 0)); setBlitzBest(best); saveSetting("tacticaBlitzBest", best); noteTacticaChange(); };
  const [runBest, setRunBest] = useState(() => loadSetting("tacticaRunBest", 0));
  const recordRunBest = (score) => { const best = Math.max(score, loadSetting("tacticaRunBest", 0)); setRunBest(best); saveSetting("tacticaRunBest", best); noteTacticaChange(); };
  useEffect(() => {
    const reload = () => { setBlitzBest(loadSetting("tacticaBlitzBest", 0)); setRunBest(loadSetting("tacticaRunBest", 0)); };
    window.addEventListener("zl:tactica-synced", reload);
    return () => window.removeEventListener("zl:tactica-synced", reload);
  }, []);

  useEffect(() => { if (screen !== "menu") track("tactica_mode", { mode: screen }); }, [screen]);
  useEffect(() => {
    setFlies(true);
    /* The screen on show hands its 3D view back just after this. */
    return () => { setFlies(false); setTimeout(dropRenderer, 0); };
  }, []);

  /* Every touch unlocks sound; buttons make their own sound as they sink. */
  const onPointerDown = (e) => {
    unlock();
    const button = e.target.closest?.("button");
    if (!button || button.disabled) return;
    if (button.matches(".tc-brass, .tc-run")) play("brass", { volume: 0.7 });
    else if (button.matches(".tc-plank, .tc-round, .tc-tile, .tc-dock button")) play("plank", { volume: 0.35 });
    else if (button.classList.contains("tc-frame")) play("tap", { volume: 0.4 });
  };

  /* Back and Escape: the open overlay or screen steps back first (each
     registers itself with useBackLayer, ui.jsx); with none, a mode goes to
     Tactica's menu (or back where it was opened from), and the menu leaves
     Tactica. The phone's Back used to leave Tactica from anywhere, even in
     the middle of a run. */
  const stepBack = useRef(null);
  stepBack.current = () => {
    if (backLayer()) return "stay";
    if (screen !== "menu" && !(start && screen === start)) { goTo("menu"); return "stay"; }
    onExit();
    return "moved";
  };
  /* No zoom in Tactica, anywhere on the screen (hooks/useNoZoom.js). */
  useNoZoom();
  useEffect(() => {
    onRegisterBack?.(() => stepBack.current());
    const onKey = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      /* Escape never leaves Tactica itself; only the phone's Back does. */
      if (backLayer()) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => { onRegisterBack?.(null); window.removeEventListener("keydown", onKey); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  let page;
  if (screen === "opening") page = <OpeningFilm skippable onDone={openingDone} />;
  else if (screen === "tutorial") page = <TutorialMode pieceImgSrc={pieceImgSrc} sweetheart={sweetheart} onExit={toMenu} />;
  else if (screen === "run") page = <RunMode creator={player?.session?.user?.app_metadata?.role === "creator"} pieceImgSrc={pieceImgSrc} sweetheart={sweetheart} best={runBest} onBest={recordRunBest} displayName={player?.displayName} onLeaderboard={onLeaderboard ? () => onLeaderboard("run") : null} onExit={toMenu} />;
  else if (screen === "memories") page = <MemoryMode onExit={toMenu} />;
  else if (screen === "bot") page = <BotMode pieceImgSrc={pieceImgSrc} sweetheart={sweetheart} onExit={toMenu} />;
  else if (screen === "self") page = <BotMode key="self" self pieceImgSrc={pieceImgSrc} sweetheart={sweetheart} onExit={leave("self")} />;
  else if (screen === "versus") page = <VersusMode {...player} pieceImgSrc={pieceImgSrc} sweetheart={sweetheart} onExit={toMenu} />;
  else if (screen === "blitz") page = <BlitzMode pieceImgSrc={pieceImgSrc} sweetheart={sweetheart} best={blitzBest} displayName={player?.displayName} onBest={recordBest} onExit={leave("blitz")} exitLabel={start === "blitz" ? "Back to Puzzles" : undefined} />;
  else page = <MenuScreen creator={player?.session?.user?.app_metadata?.role === "creator"} onPick={goTo} onOpening={() => { firstVisit.current = false; goTo("opening"); }} onExit={onExit} blitzBest={blitzBest} sweetheart={sweetheart} />;
  /* The loading screen covers each mode while its 3D world builds (the
     opening film is drawn flat, so it needs none). */
  return (
    <div className="tactica" style={{ position: "relative" }} onPointerDownCapture={onPointerDown} onClickCapture={unlock} onTouchEndCapture={unlock}>
      {page}
      <TacticaLoading visible={veil.visible} />
    </div>
  );
}
