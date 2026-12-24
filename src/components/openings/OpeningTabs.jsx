import { getUiTheme } from "../../utils/uiTheme";

/* The Opening Trainer's two halves: its courses, and the library of every
   named opening to play through. `on` is the one showing. */
export default function OpeningTabs({ on, onCourses, onLibrary, sweetheart }) {
  const T = getUiTheme(sweetheart);
  const tab = (id, name, onClick) => (
    <button type="button" aria-current={on === id ? "page" : undefined} onClick={on === id ? undefined : onClick}
      className={`min-h-11 flex-1 cursor-pointer rounded-xl border-0 px-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 ${T.ring} `
        + (on === id ? (sweetheart ? "bg-sh-lteal/15 text-sh-lteal" : "bg-cyan/15 text-cyan") : `bg-transparent ${T.dimText} ${T.hoverInk}`)}>
      {name}
    </button>
  );
  return (
    <nav aria-label="Openings" className="flex gap-1">
      {tab("courses", "Courses", onCourses)}
      {tab("library", "All openings", onLibrary)}
    </nav>
  );
}
