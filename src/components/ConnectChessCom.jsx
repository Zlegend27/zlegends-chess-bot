import { useEffect, useRef, useState } from "react";
import Modal from "./Modal";
import AccountAvatar from "./AccountAvatar";
import VerifiedMark from "./VerifiedMark";
import { chessComCode, safePicture, verifyChessCom } from "../utils/chesscomLink";
import { cleanUsername, fetchAccountStats, fetchChessComPlayer } from "../utils/gameImport";

const PROBLEMS = {
  no_code: "The code isn't showing on that profile yet. Chess.com can take up to a day to show a change, so leave it there and check again later.",
  no_player: "Chess.com has no player with that name.",
  wait: "Give it a few seconds, then check again.",
  unreachable: "Couldn't reach Chess.com just now. Try again in a minute.",
};
const TEXT = { color: "var(--white)" };
const WIDE = { width: "100%" };
const TITLES = { find: "Connect Chess.com", confirm: "Connect Chess.com", connected: "Connected", verify: "Get verified", verified: "Verified" };

/** Connecting a Chess.com account: type the username, see that it's you,
 *  Connect. Then, if they want, prove it: paste a code into the profile's
 *  Location box, which only its owner can do. `player` is the connected
 *  account ({ username, avatar }), which opens this at the proof step.
 *  `onConnect` saves the link and resolves to whether that worked;
 *  `onVerified` runs once the proof has. Proving needs a log-in. */
export default function ConnectChessCom({ open, player: linked, signedIn, onClose, onConnect, onVerified, onSignIn }) {
  const [step, setStep] = useState("find");
  const [typed, setTyped] = useState("");
  const [found, setFound] = useState(null); // { username, avatar, ratings }
  const [code, setCode] = useState(undefined); // undefined while asking, null if unavailable
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  /* Bumped whenever it opens or closes, so a late answer is dropped. */
  const visit = useRef(0);

  const goVerify = () => {
    const now = visit.current;
    setProblem(null); setCode(undefined); setStep("verify");
    chessComCode().then((c) => { if (now === visit.current) setCode(c); });
  };
  useEffect(() => {
    visit.current++;
    if (!open) return;
    setBusy(false); setProblem(null); setTyped(""); setFound(null);
    if (linked) goVerify(); else setStep("find");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const find = async (e) => {
    e.preventDefault();
    const name = cleanUsername(typed);
    if (!name) { setProblem("That doesn't look like a Chess.com username."); return; }
    const now = visit.current;
    setBusy(true); setProblem(null);
    const stats = await fetchAccountStats("chesscom", name);
    const p = stats.error ? null : await fetchChessComPlayer(name);
    if (now !== visit.current) return;
    setBusy(false);
    if (!p) { setProblem(stats.error || PROBLEMS.unreachable); return; }
    setFound({ ...p, ratings: [...(stats.ratings ?? [])].filter((r) => r.games).sort((a, b) => b.games - a.games).slice(0, 2) });
    setStep("confirm");
  };
  const connect = async () => {
    const now = visit.current;
    setBusy(true); setProblem(null);
    const ok = await onConnect({ username: found.username, avatar: found.avatar });
    if (now !== visit.current) return;
    setBusy(false);
    if (ok) setStep("connected"); else setProblem("Couldn't connect. Try again in a moment.");
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* it's on screen to copy by hand */ }
  };
  const who = found ?? linked;
  const check = async () => {
    const now = visit.current;
    setBusy(true); setProblem(null);
    const answer = await verifyChessCom(who.username);
    if (answer === "ok") onVerified(who.username);
    if (now !== visit.current) return;
    setBusy(false);
    if (answer === "ok") setStep("verified"); else setProblem(PROBLEMS[answer] ?? PROBLEMS.unreachable);
  };

  const card = who && (
    <div className="flex flex-col items-center gap-2 text-center">
      <span className="relative">
        <AccountAvatar profile={{ name: who.username, avatarUrl: safePicture(who.avatar) }} size={96} />
        {step === "verified" && <VerifiedMark size={30} className="absolute bottom-0 right-0" />}
      </span>
      <div className="max-w-full truncate text-xl font-bold" style={TEXT}>{who.username}</div>
      {found?.ratings.length > 0 && step === "confirm" && <div className="text-sm" style={{ color: "var(--dim)" }}>{found.ratings.map((r) => `${r.rating} ${r.label}`).join(" · ")}</div>}
    </div>
  );

  return (
    <Modal open={open} onClose={onClose} closeLabel="Close" maxWidth={380} style={{ width: "min(380px, 92vw)" }}>
      <div className="boxHead">{TITLES[step]}</div>
      {step === "find" && (
        <form className="flex flex-col gap-3" onSubmit={find}>
          <label htmlFor="connect-name" className="m-0 text-sm" style={TEXT}>Your Chess.com username</label>
          <input id="connect-name" type="text" value={typed} onChange={(e) => { setTyped(e.target.value); setProblem(null); }} autoFocus autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="modalInput" />
          <button type="submit" className="btn gold" style={WIDE} disabled={busy || !typed.trim()}>{busy ? "Looking…" : "Next"}</button>
        </form>
      )}
      {step === "confirm" && (
        <>
          {card}
          <button type="button" className="btn gold" style={WIDE} onClick={connect} disabled={busy}>{busy ? "Connecting…" : "Connect"}</button>
          <button type="button" className="btn ghost" style={WIDE} onClick={() => { setProblem(null); setStep("find"); }}>Not me</button>
        </>
      )}
      {step === "connected" && (
        <>
          {card}
          <p className="m-0 text-center text-sm" style={TEXT} role="status">
            {signedIn ? "Get verified to show other players your picture." : "Log in to keep it on every device."}
          </p>
          {signedIn
            ? <button type="button" className="btn gold" style={WIDE} onClick={goVerify}>Get verified</button>
            : <button type="button" className="btn gold" style={WIDE} onClick={() => { onClose(); onSignIn(); }}>Log in</button>}
          <button type="button" className="btn ghost" style={WIDE} onClick={onClose}>Later</button>
        </>
      )}
      {step === "verify" && (code === undefined ? (
        <p className="m-0 text-sm" style={TEXT} role="status">One moment…</p>
      ) : code === null ? (
        <p className="m-0 text-sm" style={TEXT} role="alert">This isn&apos;t available right now. Try again later.</p>
      ) : (
        <>
          <ol className="m-0 flex list-decimal flex-col gap-2 pl-5 text-left text-sm leading-relaxed" style={TEXT}>
            <li>Copy this code.</li>
            <li>On Chess.com, log in as <b>{who?.username}</b>, open <a href="https://www.chess.com/settings" target="_blank" rel="noopener noreferrer" style={{ color: "var(--cyan)" }}>Settings</a>, then Profile.</li>
            <li>Paste it into Location and save.</li>
            <li>Come back and press Check.</li>
          </ol>
          <div className="flex items-center gap-2">
            <output className="modalInput mono flex-1 text-center" style={{ fontSize: 18, letterSpacing: "0.08em" }} aria-label="Your code">{code}</output>
            <button type="button" className="btn ghost" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
          </div>
          <button type="button" className="btn gold" style={WIDE} onClick={check} disabled={busy}>{busy ? "Checking…" : "Check"}</button>
        </>
      ))}
      {step === "verified" && (
        <>
          {card}
          <p className="m-0 text-center text-sm" style={TEXT} role="status">You can take the code off your Chess.com profile now.</p>
          <button type="button" className="btn gold" style={WIDE} onClick={onClose}>Done</button>
        </>
      )}
      {problem && <p className="m-0 text-sm" role="alert" style={{ color: "var(--magenta)" }}>{problem}</p>}
    </Modal>
  );
}
