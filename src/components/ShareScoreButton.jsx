import { useEffect, useRef, useState } from "react";
import { track } from "../utils/track";

/* Shares a puzzle result with a link to the same challenge. The same three
   steps as sharing a game (onShare in App.jsx): the phone's own share sheet,
   then the clipboard, then onFallback, which shows the link to copy by hand. */
export default function ShareScoreButton({ kind, text, path, label = "Share", onFallback }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const share = async () => {
    const url = window.location.origin + path;
    track("share", { kind });
    if (navigator.share) {
      try {
        await navigator.share({ title: "Zlegend2700", text, url });
        return;
      } catch (e) {
        if (e?.name === "AbortError") return; // closed the share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      onFallback(`${text} ${url}`);
    }
  };

  return <button type="button" className="btn ghost" onClick={share} aria-live="polite">{copied ? "Copied" : label}</button>;
}
