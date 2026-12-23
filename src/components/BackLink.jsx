import { getUiTheme } from "../utils/uiTheme";

/** The one way back at the top left of a page: an arrow and where it goes.
 *  Its arrow lines up with the left edge of the cards under it. */
export default function BackLink({ onClick, sweetheart, className = "", children = "Back" }) {
  const T = getUiTheme(sweetheart);
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-11 items-center gap-1.5 self-start rounded-lg border-0 bg-transparent px-0 text-sm font-bold ${T.dimText} transition-colors ${T.hoverInk} focus-visible:outline-none focus-visible:ring-2 ${T.ring} ${className}`}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" /></svg>
      {children}
    </button>
  );
}
