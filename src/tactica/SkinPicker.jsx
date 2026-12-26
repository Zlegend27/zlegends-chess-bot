import { useState } from "react";
import { BrassButton } from "./ui";
import { SKINS, earnedSkins, howToEarn, loadLooks, saveLooks } from "./looks";
import { BOARDS } from "./pieces/skins";

/* Choosing a skin for the pieces and one for the board (looks.js), and the
   card that hands a new one over when a boss falls. The pictures come from
   scripts/tactica-portraits.mjs. */
const pawnOf = (id) => `/tactica/portraits/${id === "wood" ? "pawn" : `skin-${id}`}.webp`;

/** A corner of a board. */
function Swatch({ id }) {
  const { light, dark, frame } = BOARDS[id];
  return (
    <svg className="tc-swatch" viewBox="0 0 36 36" aria-hidden="true">
      <rect width="36" height="36" fill={frame} />
      <rect x="2" y="2" width="32" height="32" fill={light} />
      {Array.from({ length: 8 }, (_, i) => <rect key={i} x={2 + 8 * ((i % 2) * 2 + (((i / 2) | 0) % 2 ? 0 : 1))} y={2 + 8 * ((i / 2) | 0)} width="8" height="8" fill={dark} />)}
    </svg>
  );
}
const Lock = () => (
  <svg className="tc-lock" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7.5 11V8a4.5 4.5 0 0 1 9 0v3" fill="none" stroke="currentColor" strokeWidth="2.4" />
    <rect x="5" y="10.5" width="14" height="10" rx="2" fill="currentColor" />
  </svg>
);

/** `all`: every skin can be tried (the creator). `onWear(looks)` hears each choice. */
export default function SkinPicker({ all = false, onWear }) {
  const [looks, setLooks] = useState(loadLooks);
  const [earned] = useState(() => (all ? SKINS.map((s) => s.id) : earnedSkins()));
  const next = SKINS.find((s) => !earned.includes(s.id));
  const wear = (part, id) => { const now = saveLooks({ ...looks, [part]: id }); setLooks(now); onWear?.(now); };
  const row = (part, title) => (
    <div className="flex flex-col gap-1.5" role="group" aria-label={title}>
      <span className="tc-display text-sm">{title}</span>
      <div className="tc-skins">
        {SKINS.map((s) => {
          const open = earned.includes(s.id);
          return (
            <button key={s.id} type="button" className="tc-skin" disabled={!open} aria-pressed={looks[part] === s.id} aria-label={open ? s.name : `${s.name}, locked. ${howToEarn(s)}.`} onClick={() => wear(part, s.id)}>
              {part === "pieces" ? <img src={pawnOf(s.id)} alt="" width="256" height="256" decoding="async" draggable="false" /> : <Swatch id={s.id} />}
              {!open && <Lock />}
              {s.name}
            </button>
          );
        })}
      </div>
    </div>
  );
  return (
    <div className="tc-panel flex flex-col gap-3 p-3">
      {row("pieces", "Pieces")}
      {row("board", "Board")}
      {next && <p className="m-0 text-center text-sm text-[var(--tc-cream-dim)]">{howToEarn(next)} in the Chess Run to earn the {next.name} skin.</p>}
    </div>
  );
}

/** A skin just earned: put both on now, or carry on as you are.
 *  `onDone(worn)`. */
export function SkinEarned({ skin, onDone }) {
  return (
    <>
      <div className="tc-earned"><img src={pawnOf(skin.id)} alt="" width="256" height="256" /><Swatch id={skin.id} /></div>
      <p className="m-0 max-w-[30ch] text-base">{skin.name} pieces and board. Yours to keep, in regular chess too.</p>
      <BrassButton onClick={() => { saveLooks({ pieces: skin.id, board: skin.id }); onDone(true); }}>Wear it</BrassButton>
      <button type="button" className="tc-link" onClick={() => onDone(false)}>Not now</button>
    </>
  );
}
