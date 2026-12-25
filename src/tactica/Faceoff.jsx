/* The moment before a 1v1: the two sides slam in from either edge, king
   against king, and split apart again over the board. The game's 3D is built
   while they cover the screen (`onCovered`), so nobody sees it load, and they
   part at its first picture ("tactica-frame", scene.js). */
import { useEffect, useRef, useState } from "react";
import { timeControl, UNRATED_ELO } from "../utils/lobby";
import PlayerSprite from "../components/PlayerSprite";
import { play as playSound, buzz } from "./sound";

const SLAM_MS = 420, SHOW_MS = 2100, WAIT_MS = 7000, PART_MS = 520;

export default function Faceoff({ match, meId, onCovered, onDone }) {
  const [parting, setParting] = useState(false);
  const calls = useRef({});
  calls.current = { onCovered, onDone };
  useEffect(() => {
    const start = performance.now();
    const timers = [];
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    let parted = false;
    const part = () => {
      if (parted) return;
      parted = true;
      later(() => { setParting(true); playSound("swish", { volume: 0.8 }); later(() => calls.current.onDone(), PART_MS); }, Math.max(0, SHOW_MS - (performance.now() - start)));
    };
    playSound("swish", { volume: 0.7 });
    later(() => {
      playSound("punchHeavy", { volume: 0.9 });
      playSound("metal", { volume: 0.7, delay: 0.03 });
      buzz(60);
      window.addEventListener("tactica-frame", part, { once: true });
      calls.current.onCovered();
    }, SLAM_MS);
    later(part, WAIT_MS);
    return () => { timers.forEach(clearTimeout); window.removeEventListener("tactica-frame", part); };
  }, []);

  /* You're always on the near side: the bottom, or the left on a wide screen. */
  const mine = match.white.id === meId ? "white" : "black", theirs = mine === "white" ? "black" : "white";
  const side = (colour, place) => {
    const p = match[colour];
    return (
      <div className="tc-face" data-side={colour} data-place={place}>
        <div className="tc-face-field"><img src={`/tactica/portraits/versus-${colour}.webp`} alt="" width="640" height="640" draggable="false" /></div>
        <div className="tc-face-name">
          <PlayerSprite avatar={p.avatar} discordUrl={p.discordUrl} size={52} />
          <span><b>{place === "near" ? "You" : p.name}</b>{p.elo ?? UNRATED_ELO}</span>
        </div>
      </div>
    );
  };
  return (
    <div className="tc-faceoff" data-parting={parting || undefined} role="status" aria-label={`You against ${match[theirs].name}. You play ${mine === "white" ? "White" : "Black"}.`}>
      {side(theirs, "far")}
      {side(mine, "near")}
      <div className="tc-face-vs" aria-hidden="true"><b>VS</b><span>{match.ranked ? "Ranked" : "Casual"} · {timeControl(match.tc).label}</span></div>
    </div>
  );
}
