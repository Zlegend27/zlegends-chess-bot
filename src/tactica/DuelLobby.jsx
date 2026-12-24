/* Tactica's 1v1 lobby: your king and a rival's, face to face (duelStage.js),
   and one thing to do, Play. You're matched with whoever is waiting on the
   same clock, or you wait for the next person; or tap someone waiting; or
   send a friend a link. The same rules as the site's own lobby (useLobby),
   in Tactica's own room. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { TIME_CONTROLS, timeControl } from "../utils/lobby";
import { inviteLink, pendingInvite, clearPendingInvite } from "../utils/invite";
import PlayerSprite from "../components/PlayerSprite";
import { BrassButton, useLostRebuild, useBackLayer } from "./ui";
import { duelStage } from "./duelStage";
import { artSettled } from "./sets/art";
import { playMusic, stopMusic } from "./sound";

/* Room under the two kings for their names. */
const NAMES_PX = 58;
const CLOCKS = { "5+0": "5 min", "10+0": "10 min", "3+2": "3 + 2", none: "No clock" };
const waitText = (ms) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

const BackIcon = () => <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="var(--tc-gold-hi)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
/* Two pawns, one of them still to come. */
const FriendIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
    <g fill="currentColor"><circle cx="8" cy="7.5" r="3" /><path d="M6 11.2h4l1.4 6H4.6z" /><rect x="3" y="17.8" width="10" height="2.4" rx="0.8" /></g>
    <path d="M18 8v8M14 12h8" stroke="var(--tc-gold-hi)" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

/** A bar of choices, one of them raised. */
function Choice({ label, options, value, disabled, onPick }) {
  return (
    <div className="tc-choice" role="radiogroup" aria-label={label}>
      {options.map(([id, name]) => (
        <button key={String(id)} type="button" role="radio" aria-checked={value === id} disabled={disabled} onClick={() => onPick(id)}>{name}</button>
      ))}
    </div>
  );
}

export default function DuelLobby({ me, elo, lobby, found, sweetheart, onSignIn, onExit }) {
  const { connected, stuck, retry, players, seat, tcId, setTcId, ranked, setRanked, note, standUp, inviteTable, seeks, searching } = lobby;

  /* ---- The two kings ---- */
  const rootRef = useRef(null), titleRef = useRef(null), menuRef = useRef(null), namesRef = useRef(null);
  const canvasRef = useRef(null), stageRef = useRef(null), sceneRef = useRef(null);
  const { epoch, onLost } = useLostRebuild(sceneRef);
  const rival = found ? "found" : searching || (inviteTable && !inviteTable.full) ? "searching" : "empty";
  const frame = () => {
    const box = rootRef.current?.getBoundingClientRect(), title = titleRef.current?.getBoundingClientRect(), menu = menuRef.current?.getBoundingClientRect();
    if (!box || !title || !menu || !stageRef.current) return;
    const wide = menu.right < box.right - box.width * 0.3;
    const free = wide
      ? { left: menu.right - box.left, top: box.height * 0.1, right: box.width - 16, bottom: box.height * 0.86 }
      : { left: 0, top: title.bottom - box.top, right: box.width, bottom: menu.top - box.top };
    Object.assign(namesRef.current.style, { left: `${free.left}px`, width: `${free.right - free.left}px`, top: `${free.bottom - NAMES_PX}px` });
    stageRef.current.frame({ ...free, bottom: free.bottom - NAMES_PX });
  };
  useEffect(() => {
    stageRef.current = duelStage(canvasRef.current, { sweetheart, onLost });
    sceneRef.current = stageRef.current.scene;
    stageRef.current.setRival(rival);
    frame();
    return () => { stageRef.current?.dispose(); stageRef.current = sceneRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sweetheart, epoch]);
  useEffect(() => { stageRef.current?.setRival(rival); }, [rival]);
  useLayoutEffect(() => {
    const watch = new ResizeObserver(frame);
    watch.observe(rootRef.current);
    watch.observe(menuRef.current);
    return () => watch.disconnect();
  }, []);
  /* The front screen's theme carries on here. */
  useEffect(() => {
    let live = true;
    artSettled(4000).then(() => { if (live) playMusic("menu", { loop: true, volume: 0.4, fade: 1.5 }); });
    return () => { live = false; stopMusic(1); };
  }, []);

  /* ---- Waiting ---- */
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!searching) return undefined;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [searching]);
  /* Back stops looking before it leaves. */
  useBackLayer(!!seat && !found, standUp);

  /* ---- Invites ---- */
  const [invited] = useState(() => !!pendingInvite("tactica"));
  useEffect(() => {
    const code = pendingInvite("tactica");
    if (!code || !connected || !me || seat || found) return;
    clearPendingInvite();
    lobby.joinInvite(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, me, seat, found]);
  const [copied, setCopied] = useState(false);
  const inviting = !!inviteTable && !inviteTable.full;
  const link = inviting && seat.side === 0 ? inviteLink(String(inviteTable.id).slice(4), undefined, "tactica") : null;
  const sendLink = async () => {
    if (navigator.share) { navigator.share({ title: "Chess Tactica", text: "Play me at Chess Tactica", url: link }).catch(() => {}); return; }
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the link is on screen to copy by hand */ }
  };

  const other = found ? (found.white.id === me.id ? found.black : found.white) : null;
  const rivalName = other ? other.name : searching ? "Searching" : inviting ? "Your friend" : "?";
  const rivalLine = other ? other.elo ?? "Unrated" : searching ? waitText(Math.max(0, now - seat.at)) : inviting ? "Not here yet" : "";

  return (
    <div ref={rootRef} className="tc-front tc-duel-lobby">
      <canvas key={"canvas" + epoch} ref={canvasRef} className="pointer-events-none absolute inset-0 block size-full" aria-hidden="true" />
      <div className="tc-front-shade" aria-hidden="true" />
      <h1 ref={titleRef} className="tc-logo" aria-label="1v1"><span>Chess Tactica</span><b>1v1</b></h1>

      <div ref={namesRef} className="tc-duel-names">
        <div data-side="white"><b>{me ? me.name : "You"}</b><span>{me ? elo ?? "Unrated" : ""}</span></div>
        <div data-side="black" data-waiting={rival === "searching" || undefined} role="status"><b>{rivalName}</b><span>{rivalLine}</span></div>
      </div>

      <div ref={menuRef} className="tc-front-menu">
        <div className="tc-duel-panel">
          {!me ? (
            <>
              {invited && <p className="tc-duel-line">A friend is waiting for you.</p>}
              <BrassButton className="tc-duel-play" onClick={onSignIn}>Log in to play</BrassButton>
            </>
          ) : inviting ? (
            link ? (
              <>
                <p className="tc-duel-line">Send this to a friend and keep this screen open.</p>
                <input className="tc-duel-link" readOnly value={link} aria-label="Invite link" onFocus={(e) => e.target.select()} />
                <BrassButton className="tc-duel-play" onClick={sendLink}>{copied ? "Copied" : navigator.share ? "Send the link" : "Copy the link"}</BrassButton>
              </>
            ) : <p className="tc-duel-line" role="status">You&apos;re in. It starts when your friend is back on this screen.</p>
          ) : stuck && !connected ? (
            <>
              <p className="tc-duel-line" role="alert">Couldn&apos;t connect. Check your internet.</p>
              <BrassButton className="tc-duel-play" onClick={retry}>Try again</BrassButton>
            </>
          ) : (
            <>
              {note && <p className="tc-duel-line" role="status">{note}</p>}
              {seeks.length > 0 && (
                <ul className="tc-duel-waiting" aria-label="Waiting for a game">
                  {seeks.map((s) => (
                    <li key={s.table}>
                      <button type="button" disabled={!!found} onClick={() => lobby.accept(s)} aria-label={`Play ${s.player.name}, ${timeControl(s.tc).label}, ${s.ranked ? "ranked" : "casual"}`}>
                        <PlayerSprite avatar={s.player.avatar} discordUrl={s.player.discordUrl} size={38} />
                        <span><b>{s.player.name}</b>{CLOCKS[s.tc] ?? ""} · {s.ranked ? "Ranked" : "Casual"}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="tc-duel-choices">
                <Choice label="Clock" options={TIME_CONTROLS.map((t) => [t.id, CLOCKS[t.id] ?? t.label])} value={tcId} disabled={!!seat} onPick={setTcId} />
                <Choice label="Game type" options={[[false, "Casual"], [true, "Ranked"]]} value={!!ranked} disabled={!!seat} onPick={setRanked} />
              </div>
              {searching
                ? <button type="button" className="tc-plank tc-center tc-duel-cancel" onClick={standUp}>Cancel</button>
                : <BrassButton className="tc-duel-play" disabled={!connected || !!seat} onClick={lobby.seek}>{connected ? "Play" : "Connecting…"}</BrassButton>}
            </>
          )}
        </div>
        <div className="tc-dock">
          <button type="button" onClick={() => (inviting ? standUp() : onExit())}><BackIcon />Back</button>
          {me && !inviting && <button type="button" disabled={!connected || !!found} onClick={() => { standUp(); lobby.invite(); }}><FriendIcon />Invite a friend</button>}
          {me && connected && <span className="tc-duel-online"><b>{players.length}</b>Online</span>}
        </div>
      </div>
    </div>
  );
}
