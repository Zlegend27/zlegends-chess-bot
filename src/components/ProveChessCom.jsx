import { useEffect, useState } from "react";
import Modal from "./Modal";
import { chessComCode, verifyChessCom } from "../utils/chesscomLink";

const PROBLEMS = {
  no_code: "The code isn't showing on that profile yet. Chess.com can take up to a day to show a change, so leave it there and check again later.",
  no_player: "Chess.com has no player with that name.",
  wait: "Give it a few seconds, then check again.",
  unreachable: "Couldn't reach Chess.com just now. Try again in a minute.",
};
const TEXT = { color: "var(--white)" };

/** Proving a Chess.com account is yours: paste a code into its Location box,
 *  then check. `onProved` runs once it has worked. */
export default function ProveChessCom({ open, username, onClose, onProved }) {
  const [code, setCode] = useState(undefined); // undefined while asking, null if unavailable
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  const [proved, setProved] = useState(false);
  useEffect(() => {
    if (!open) return;
    setProblem(null); setProved(false); setCode(undefined);
    chessComCode().then(setCode);
  }, [open]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* it's on screen to copy by hand */ }
  };
  const check = async () => {
    setBusy(true); setProblem(null);
    const answer = await verifyChessCom(username);
    setBusy(false);
    if (answer === "ok") { setProved(true); onProved(); } else setProblem(PROBLEMS[answer] ?? PROBLEMS.unreachable);
  };

  return (
    <Modal open={open} onClose={onClose} closeLabel="Close" maxWidth={380} style={{ width: "min(380px, 92vw)" }}>
      <div className="boxHead">Prove it&apos;s you</div>
      {proved ? (
        <>
          <p className="m-0 text-sm" style={TEXT} role="status">Done. You can take the code off your Chess.com profile now.</p>
          <button type="button" className="btn gold" style={{ width: "100%" }} onClick={onClose}>Close</button>
        </>
      ) : code === undefined ? (
        <p className="m-0 text-sm" style={TEXT} role="status">One moment…</p>
      ) : code === null ? (
        <p className="m-0 text-sm" style={TEXT} role="alert">This isn&apos;t available right now. Try again later.</p>
      ) : (
        <>
          <ol className="m-0 flex list-decimal flex-col gap-2 pl-5 text-left text-sm leading-relaxed" style={TEXT}>
            <li>Copy this code.</li>
            <li>On Chess.com, log in as <b>{username}</b>, open <a href="https://www.chess.com/settings" target="_blank" rel="noopener noreferrer" style={{ color: "var(--cyan)" }}>Settings</a>, then Profile.</li>
            <li>Paste it into Location and save.</li>
            <li>Come back and press Check.</li>
          </ol>
          <div className="flex items-center gap-2">
            <output className="modalInput mono flex-1 text-center" style={{ fontSize: 18, letterSpacing: "0.08em" }} aria-label="Your code">{code}</output>
            <button type="button" className="btn ghost" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
          </div>
          <button type="button" className="btn gold" style={{ width: "100%" }} onClick={check} disabled={busy}>{busy ? "Checking…" : "Check"}</button>
          {problem && <p className="m-0 text-sm" role="alert" style={{ color: "var(--magenta)" }}>{problem}</p>}
        </>
      )}
    </Modal>
  );
}
