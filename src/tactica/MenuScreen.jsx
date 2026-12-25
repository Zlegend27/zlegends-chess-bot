import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { menuStage, loadWorld } from "./menuStage";
import { artSettled } from "./sets/art";
import { BOND_KINDS, KIND_NAMES, LOOKS, MAX_LEVEL, loadBonds, levelsOf, progress } from "./bonds";
import { Portrait, useLostRebuild, useBackLayer, SoundSettings, ConfirmMovesSetting, CogIcon } from "./ui";
import { playMusic, stopMusic } from "./sound";
import { loadSetting } from "../utils/storage";
import SkinPicker from "./SkinPicker";
import { wearLooks } from "./looks";
import { loadStory, saveStory, bondsOpen, redEyes, isHard, hardLocked, canSwitchHard, setHardSwitch, resetBond } from "./story";

/* Chess Tactica's front screen: your six characters lined up in the world
   your run has reached (menuStage.js), the title, the Chess Run
   as the one gold tile, and the other modes under it, each with its character. Bonds,
   Memories, Settings and Exit are the small row at the bottom. On a wide
   screen the menu stands on the left and the characters on the right. */
const MODES = [
  { id: "blitz", name: "Puzzle Rush", kind: "knight" },
  { id: "regular", name: "Regular Chess", kind: "king" },
  { id: "tutorial", name: "Tutorial", kind: "pawn" },
];
/* Regular Chess opens its own three. */
const REGULAR = [
  { id: "versus", name: "1v1", kind: "queen" },
  { id: "bot", name: "Play the bots", kind: "rook" },
  { id: "self", name: "Play with yourself", kind: "bishop" },
];

/* Your pieces, their skins and bonds: a pawn, half cream and half gold. */
function PiecesIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3a4 4 0 0 0-2.6 7H8v2h2c0 2.6-.9 4.4-2.7 5.7V19H12z" fill="currentColor" />
      <path d="M12 3a4 4 0 0 1 2.6 7H16v2h-2c0 2.6.9 4.4 2.7 5.7V19H12z" fill="var(--tc-gold-hi)" />
      <path d="M6 20h12v1.8H6z" fill="currentColor" />
    </svg>
  );
}
/* The two pages about your pieces. */
function PiecesTabs({ page, onPage }) {
  return (
    <div className="flex gap-2" role="group" aria-label="Pieces">
      {[["skins", "Skins"], ["bonds", "Bonds"]].map(([id, name]) => (
        <button key={id} type="button" className="tc-plank tc-center tc-small flex-1" aria-pressed={page === id} onClick={() => onPage(id)}>{name}</button>
      ))}
    </div>
  );
}
/* Memories: a ghostly pawn inside an arrow turning back in time. */
function MemoryIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4.6 12a7.4 7.4 0 1 0 2.2-5.25" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M3.6 3.9v4.2h4.2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <g fill="var(--tc-gold-hi)" opacity="0.8">
        <circle cx="12" cy="9.3" r="2" />
        <path d="M10.3 11.6h3.4l1 4.1h-5.4z" />
        <rect x="8.8" y="15.9" width="6.4" height="1.6" rx="0.6" />
      </g>
    </svg>
  );
}

function BackIcon() {
  return <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="var(--tc-gold-hi)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function ExitIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 4h8.5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H10" stroke="currentColor" />
      <path d="M14.5 12H4.5M8.5 8l-4 4 4 4" stroke="var(--tc-gold-hi)" />
    </svg>
  );
}

/* Three modes side by side, each behind its character. */
function Tiles({ modes, best, onPick }) {
  return (
    <div className="tc-tiles">
      {modes.map((m) => (
        <button key={m.id} type="button" className="tc-tile" onClick={() => onPick(m.id)}>
          <Portrait kind={m.kind} />
          <span className="tc-tile-name">{m.name}</span>
          {m.id === "blitz" && best ? <span className="tc-tile-best">Best {best}</span> : null}
        </button>
      ))}
    </div>
  );
}

export default function MenuScreen({ creator = false, onPick, onExit, onOpening, blitzBest, sweetheart }) {
  const canvasRef = useRef(null);
  const [page, setPage] = useState("modes"); // modes | regular | skins | bonds | settings
  const [story, setStory] = useState(loadStory);
  const change = (next) => setStory(saveStory(next));
  /* The furthest world reached in the run (0 is the bin). */
  const [reached] = useState(() => Number(loadSetting("tacticaRunReached", 0)) || 0);
  const [confirmReset, setConfirmReset] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  /* Settings, Bonds and Regular Chess close with their Back button, a tap
     anywhere above them, Escape or the phone's Back. */
  const closePage = () => { setConfirmReset(false); setCreditsOpen(false); setPage("modes"); };
  useBackLayer(page !== "modes", closePage);
  const [bonds] = useState(loadBonds);
  /* The front screen's theme: "Woodland Fantasy" by Matthew Pablo (CC BY
     3.0, public/tactica/music/menu.mp3), looping. */
  useEffect(() => {
    /* The track is 2.5 MB: it waits for the scene's art (skies, textures)
       so it doesn't slow the first picture on a phone's connection. Once
       downloaded it's kept, so coming back to the menu starts it at once. */
    let live = true;
    /* A tick first, so the scene (built by a later effect) has asked for its art. */
    new Promise((r) => setTimeout(r, 0)).then(() => artSettled(4000)).then(() => { if (live) playMusic("menu", { loop: true, volume: 0.4, fade: 1.5 }); });
    return () => { live = false; stopMusic(1); };
  }, []);

  /* If the phone drops the 3D, rebuild on a fresh canvas (useLostRebuild). */
  const sceneRef = useRef(null), stageRef = useRef(null);
  const rootRef = useRef(null), titleRef = useRef(null), menuRef = useRef(null), skinsRef = useRef(null);
  const { epoch, onLost } = useLostRebuild(sceneRef);
  const storyRef = useRef(story);
  storyRef.current = story;
  /* The characters show their bonds, and red eyes in hard mode. */
  const dressCast = () => {
    sceneRef.current?.setBonds(bondsOpen(storyRef.current) ? levelsOf(bonds) : {});
    sceneRef.current?.setRedEyes(redEyes(storyRef.current));
    if (sceneRef.current) wearLooks(sceneRef.current);
  };
  /* The characters stand in the part of the screen the menu leaves open. */
  const frameRef = useRef(null);
  frameRef.current = () => {
    const box = rootRef.current?.getBoundingClientRect(), title = titleRef.current?.getBoundingClientRect(), menu = (skinsRef.current ?? menuRef.current)?.getBoundingClientRect();
    if (!box || !title || !menu || !stageRef.current) return;
    const wide = menu.right < box.right - box.width * 0.3;
    stageRef.current.frame(wide
      ? { left: menu.right - box.left, top: box.height * 0.1, right: box.width - 16, bottom: box.height * 0.92 }
      : { left: 0, top: skinsRef.current ? 12 : title.bottom - box.top, right: box.width, bottom: menu.top - box.top });
  };
  useEffect(() => {
    let gone = false;
    loadWorld(reached).then((dressWorld) => {
      if (gone) return;
      stageRef.current = menuStage(canvasRef.current, dressWorld, { sweetheart, onLost });
      sceneRef.current = stageRef.current.scene;
      dressCast();
      frameRef.current();
    });
    return () => { gone = true; stageRef.current?.dispose(); stageRef.current = sceneRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sweetheart, reached, epoch]);
  useEffect(dressCast, [story, bonds]);
  /* The characters move up into the room the skins leave them, and back. */
  useLayoutEffect(() => { frameRef.current(); }, [page]);
  useLayoutEffect(() => {
    const watch = new ResizeObserver(() => frameRef.current());
    watch.observe(rootRef.current);
    return () => watch.disconnect();
  }, []);

  return (
    <div ref={rootRef} className="tc-front" data-page={page}>
      <div key={"canvas" + epoch} ref={canvasRef} className="pointer-events-none absolute inset-0 block size-full" aria-hidden="true" />
      <div className="tc-front-shade" aria-hidden="true" />
      <h1 ref={titleRef} className="tc-logo" aria-label="Chess Tactica"><span>Chess</span><b>Tactica</b></h1>
      {page !== "modes" && (
        <button type="button" aria-label="Close" tabIndex={-1} className="absolute inset-0 z-[1] block cursor-default appearance-none border-0 bg-transparent p-0" onClick={closePage} />
      )}
      {/* The front menu stays in place (unseen) under the other pages, so the
          characters don't move when one opens. */}
      <div ref={menuRef} className="tc-front-menu">
        {page === "regular" ? (
          <nav aria-label="Regular Chess" className="tc-front-modes">
            <h2 className="tc-title tc-front-heading">Regular Chess</h2>
            <Tiles modes={REGULAR} onPick={onPick} />
          </nav>
        ) : (
          <nav aria-label="Tactica modes" className="tc-front-modes">
            <button type="button" className="tc-tile tc-run" onClick={() => onPick("run")}>
              <span className="tc-run-cast"><Portrait kind="rook" /><Portrait kind="queen" /><Portrait kind="bishop" /></span>
              <span className="tc-tile-name">Chess Run</span>
            </button>
            <Tiles modes={MODES} best={blitzBest} onPick={(id) => (id === "regular" ? setPage("regular") : onPick(id))} />
          </nav>
        )}
        <div className="tc-dock">
          {page === "regular" ? <button type="button" onClick={closePage}><BackIcon />Back</button> : (
            <>
              <button type="button" onClick={() => setPage("skins")}><PiecesIcon />Pieces</button>
              {/* Memories: famous games played with ghost pieces. */}
              <button type="button" onClick={() => onPick("memories")}><MemoryIcon />Memories</button>
              <button type="button" onClick={() => setPage("settings")}><CogIcon size={24} />Settings</button>
              <button type="button" onClick={onExit}><ExitIcon />Exit</button>
            </>
          )}
        </div>
      </div>
      {page === "settings" ? (
        <section aria-labelledby="tacticaSettingsTitle" className="tc-sheet">
          <h2 id="tacticaSettingsTitle" className="tc-title m-0 text-2xl">Settings</h2>
          <div className="tc-panel flex flex-col gap-4 p-4">
            <SoundSettings />
            <ConfirmMovesSetting />
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <span className="tc-display text-sm">Hard mode</span>
                <button
                  type="button" className="tc-plank tc-center tc-small" style={{ width: 96 }}
                  aria-pressed={isHard(story)}
                  disabled={hardLocked(story) || !canSwitchHard(reached)}
                  onClick={() => change(setHardSwitch(story, !story.hardSwitch))}
                >{isHard(story) ? "On" : "Off"}</button>
              </div>
              <p className="m-0 text-xs text-[var(--tc-cream-dim)]">
                {hardLocked(story)
                  ? "You refused the bond, so hard mode stays on until you beat the run or ask the question again."
                  : canSwitchHard(reached)
                    ? "Harder puzzles on every floor, no rewards, and the pieces' eyes glow red."
                    : "Unlocks when you reach the second world."}
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="tc-display text-sm">The bond</span>
              <p className="m-0 text-xs text-[var(--tc-cream-dim)]">
                {story.bond === "yes" ? "You are bonded with the pieces." : story.bond === "refused" ? "You refused the pieces. They haven't forgotten." : "The pieces haven't asked you yet."}
              </p>
              {confirmReset ? (
                <div className="flex gap-2">
                  <button type="button" className="tc-plank tc-center tc-small flex-1" onClick={() => { change(resetBond(story)); onOpening(); }}>Yes, ask me again</button>
                  <button type="button" className="tc-plank tc-center tc-small flex-1" onClick={() => setConfirmReset(false)}>Cancel</button>
                </div>
              ) : (
                <button type="button" className="tc-plank tc-center tc-small" onClick={() => setConfirmReset(true)}>Ask the bond question again</button>
              )}
              {confirmReset && <p className="m-0 text-xs text-[var(--tc-cream-dim)]">The opening plays again and you answer afresh. Your bond levels are kept.</p>}
            </div>
            <button type="button" className="tc-plank tc-center tc-small" onClick={onOpening}>Watch the opening</button>
            {/* The credits stay folded away until asked for. */}
            <div className="flex flex-col gap-1.5">
              <button type="button" className="tc-link self-start" aria-expanded={creditsOpen} aria-controls="tacticaCredits" onClick={() => setCreditsOpen((o) => !o)}>{creditsOpen ? "Hide credits" : "Credits"}</button>
              {creditsOpen && <p id="tacticaCredits" className="m-0 text-xs text-[var(--tc-cream-dim)]">
                Characters and bosses: made for this game.
                Textures, skies and props: Poly Haven and ambientCG, public domain.
                Music: &ldquo;Woodland Fantasy&rdquo;, &ldquo;Wasteland Overdrive&rdquo;, &ldquo;Snowland&rdquo;, &ldquo;Dark Descent (Extended Cut)&rdquo;, &ldquo;Blackmoor Colossus&rdquo; and &ldquo;Welcome to Com-Mecha&rdquo; by Matthew Pablo (www.matthewpablo.com), CC BY 3.0, re-encoded smaller; &ldquo;Imminent Threat&rdquo; by Matthew Pablo, CC BY-SA 3.0, cut to its action part (the cut is CC BY-SA 3.0 too); &ldquo;HellDrake&rdquo; by Centurion_of_war, CC BY 4.0; &ldquo;Unfriendly Fire&rdquo; (electronic and orchestral), &ldquo;Deus Ex Tempus&rdquo; and &ldquo;Taking Poison&rdquo; by Trevor Lentz, CC BY-SA 3.0; &ldquo;The Boss Approaches&rdquo; by Umplix, CC0, outro trimmed. All from OpenGameArt.org. In the opening: &ldquo;Vanguard&rdquo; by Scott Buckley (www.scottbuckley.com.au), CC BY 4.0, edited to the film.
              </p>}
            </div>
          </div>
          <button type="button" className="tc-plank tc-center tc-small" onClick={closePage}>Back</button>
        </section>
      ) : page === "skins" ? (
        /* Low enough that the characters behind show each skin as it is picked. */
        <section ref={skinsRef} aria-label="Skins" className="tc-sheet">
          <PiecesTabs page={page} onPage={setPage} />
          <SkinPicker all={creator} onWear={(looks) => { if (sceneRef.current) wearLooks(sceneRef.current, looks); }} />
          <button type="button" className="tc-plank tc-center tc-small" onClick={closePage}>Back</button>
        </section>
      ) : page === "bonds" ? (
        <section aria-label="Bonds" className="tc-sheet">
          <PiecesTabs page={page} onPage={setPage} />
          <div>
            <p className="m-0 text-sm text-[var(--tc-cream-dim)]">{bondsOpen(story)
              ? "Every correct puzzle move grows that character\u2019s bond. Captures and finishing moves grow it more."
              : "You refused the bond, so none of these can grow until you beat the run or ask the question again in Settings."}</p>
          </div>
          <ul className="tc-panel m-0 flex list-none flex-col gap-3 p-4">
            {BOND_KINDS.map((kind) => {
              const { level, into, need } = progress(bonds[kind] ?? 0);
              const maxed = level >= MAX_LEVEL;
              return (
                <li key={kind} className="flex items-center gap-3">
                  <Portrait kind={kind} />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="tc-display text-sm">{KIND_NAMES[kind]}</span>
                      <span className="text-xs text-[var(--tc-cream-dim)]">Bond {level}{maxed ? " · max" : ""}</span>
                    </div>
                    <div
                      className="tc-bar"
                      role="progressbar"
                      aria-label={`${KIND_NAMES[kind]} bond progress`}
                      aria-valuemin={0}
                      aria-valuemax={maxed ? 1 : need}
                      aria-valuenow={maxed ? 1 : into}
                    >
                      <i style={{ width: maxed ? "100%" : `${(into / need) * 100}%`, background: "linear-gradient(var(--tc-gold-hi), var(--tc-gold))" }} />
                    </div>
                    <span className="text-xs text-[var(--tc-cream-dim)]">
                      {maxed ? LOOKS[level - 1] : `${need - into} XP to bond ${level + 1}: ${LOOKS[level].toLowerCase()}`}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
          <button type="button" className="tc-plank tc-center tc-small" onClick={closePage}>Back</button>
        </section>
      ) : null}
    </div>
  );
}
