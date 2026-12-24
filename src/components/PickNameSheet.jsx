import { useEffect, useRef, useState } from "react";
import Modal from "./Modal";
import { nameIsClean } from "../utils/cleanName";

/* Asked once after logging in, for an account that has never picked a name.
   Other players only ever see a picked name: without one they see
   "Anonymous", never the name from Google or Discord or part of an email. */
export default function PickNameSheet({ open, onSave, onSkip }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState(null);
  const inputRef = useRef(null);
  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);
  const name = draft.trim();

  const save = (e) => {
    e.preventDefault();
    if (!name) return;
    if (!nameIsClean(name)) { setError("Other players can't be shown that name. Try another."); return; }
    onSave(name);
  };

  return (
    <Modal open={open} onClose={onSkip} closeLabel="Skip picking a name" style={{ width: "min(380px, 92vw)" }}>
      <div className="boxHead">Pick a name</div>
      <form className="flex flex-col gap-3" onSubmit={save}>
        <label htmlFor="pick-name" className="m-0 text-sm" style={{ color: "var(--white)" }}>Other players see it in 1v1 and on the leaderboards.</label>
        <input
          ref={inputRef} id="pick-name" type="text" maxLength={24} autoComplete="off" spellCheck={false} className="modalInput"
          value={draft} onChange={(e) => { setDraft(e.target.value); setError(null); }}
        />
        {error && <p className="m-0 text-sm" role="alert" style={{ color: "var(--magenta)" }}>{error}</p>}
        <button type="submit" className="btn gold" style={{ width: "100%" }} disabled={!name}>Save</button>
        <button type="button" className="btn ghost" style={{ width: "100%" }} onClick={onSkip}>Stay anonymous</button>
      </form>
    </Modal>
  );
}
