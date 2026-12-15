import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { courseForPath, coursePath } from "../data/openingPages";
import { lazyPage, loadOpeningTrainer } from "../pageLoaders";
import { courseById } from "../data/openingCourses";
import { titleFor } from "../utils/routes";
import StarField from "./StarField";
import LessonPlayer from "./LessonPlayer";
/* Lazy: the Opening Trainer and its move trees load only when opened. */
const OpeningTrainer = lazyPage(loadOpeningTrainer);
import { LESSONS } from "../data/lessons";
import { PUBLISHED_GUIDES } from "../data/guides";
import PixelAvatar, { ZBLINDFOLD, ZBLINDFOLD_PAL } from "./PixelAvatar";
import PageGuide from "./PageGuide";

/* The Opening Trainer's icon: a pawn stepping through an open door. */
function OpeningDoorIcon() {
  return (
    <svg width="44" height="44" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <rect x="7" y="2.5" width="12" height="19" rx="1" fill="#1D1038" stroke="#C9C2E8" strokeWidth="1.4" />
      <path d="M7 2.5 3 4.6v18.2l4-1.3z" fill="#8B2FC9" stroke="#C9C2E8" strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx="4.9" cy="13.6" r="0.6" fill="#F5D93E" />
      <circle cx="13" cy="9.2" r="2.1" fill="#F5D93E" />
      <path d="M11.3 12.2h3.4l1.1 4.6h-5.6z" fill="#F5D93E" />
      <rect x="9.6" y="17.2" width="6.8" height="2" rx="0.6" fill="#F5D93E" />
    </svg>
  );
}
import { loadSetting, saveSetting } from "../utils/storage";
import { warmUpStockfish } from "../engine/stockfishEngine";
import { getUiTheme } from "../utils/uiTheme";
import { track } from "../utils/track";

/** Lessons: pick a lesson -> pick a chapter (or the Theory Trainer) ->
 *  the player/trainer takes over the board. Same page-not-modal,
 *  own-page pattern as LeaderboardPage.jsx -- local state
 *  only, since nothing here touches the main Play board/engine. */
export default function LessonsPage({ onOpenings, onBlind, onRegisterBack, sweetheart }) {
  const [lessonId, setLessonId] = useState(null);
  const [chapterNumber, setChapterNumber] = useState(null);
  /* Arriving at an opening's own address (/openings/vienna-game) opens the
     trainer on that course. Read once, as the page opens. */
  const [startCourse] = useState(() => courseForPath(window.location.pathname)?.id ?? null);
  const [trainerOpen, setTrainerOpen] = useState(!!startCourse);
  /* The address follows the open course, so it can be shared or refreshed;
     the library and the rest of Learn are /lessons. Replaced, not pushed:
     back still goes straight to Home (see historyStep in routes.js). */
  const onCourseChange = useCallback((id) => {
    const course = courseById(id);
    const path = course ? coursePath(id) : "/lessons";
    if (window.location.pathname !== path) history.replaceState(history.state, "", path + window.location.search);
    document.title = course ? `${course.name} · Zlegend2700` : titleFor("lessons");
  }, []);
  const closeTrainer = () => { setTrainerOpen(false); onCourseChange(null); };

  /* The phone's Back steps out one level at a time (a chapter, then its
     course; the Opening Trainer) back to Learn, then on to Home. */
  const levelRef = useRef(null);
  /* The Opening Trainer's own levels (a session, an opening), stepped first. */
  const trainerStepRef = useRef(null);
  levelRef.current = { chapter: chapterNumber != null, lesson: lessonId != null, trainer: trainerOpen };
  useEffect(() => {
    onRegisterBack?.(() => {
      const l = levelRef.current;
      if (l.chapter) { setChapterNumber(null); return "stay"; }
      if (l.lesson) { setLessonId(null); return "stay"; }
      /* Not closeTrainer(): during Back the current history entry is the
         one being returned to (Home), and its address must not be rewritten;
         App puts /lessons back on top itself. */
      if (l.trainer) {
        const step = trainerStepRef.current?.();
        /* Back from a quiz or practice lands on its opening, at that
           opening's own address. */
        if (step?.left === "session") { history.pushState({ subPage: true }, "", coursePath(step.courseId)); return "moved"; }
        if (step?.left === "course") return "stay";
        setTrainerOpen(false); document.title = titleFor("lessons"); return "stay";
      }
      return null;
    });
    return () => onRegisterBack?.(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pieceSetId = loadSetting("pieceSet", "standard");
  const T = getUiTheme(sweetheart);
  const cardHoverBorder = sweetheart ? "hover:border-sh-lteal/50" : "hover:border-cyan/40";
  const mutedLabel = T.mutedLabel;
  const featureBorder = sweetheart ? "border-sh-lgold/40" : "border-yellow/30";
  const featureBorderHover = sweetheart ? "hover:border-sh-lgold/70" : "hover:border-yellow/60";
  const featureGradientFrom = sweetheart ? "from-sh-lcard/90" : "from-panel/80";
  const featureGradientTo = sweetheart ? "to-[#FFF3D9]" : "to-[#2A1F0EE6]";

  /* The lesson player's "Analyze" and the Opening Trainer's punishments
     lean on the Stockfish worker -- start the WASM download the moment
     someone lands on Learn, same pattern the Play view uses. */
  useEffect(() => { warmUpStockfish(); }, []);

  useEffect(() => { if (trainerOpen) track("trainer_open"); }, [trainerOpen]);
  useEffect(() => { if (lessonId && chapterNumber != null) track("lesson_open", { lesson: lessonId, chapter: chapterNumber }); }, [lessonId, chapterNumber]);

  /* Chapters finished, per course, on this device: { "how-to-play": [1, 2] }. */
  const [done, setDone] = useState(() => loadSetting("lessonsDone", {}));
  const markDone = (id, n) => setDone((d) => {
    const list = d[id] ?? [];
    if (list.includes(n)) return d;
    const next = { ...d, [id]: [...list, n] };
    saveSetting("lessonsDone", next);
    return next;
  });
  const [videoOpen, setVideoOpen] = useState(false);

  const lesson = LESSONS.find(l => l.id === lessonId) || null;
  const chapter = lesson?.chapters.find(c => c.number === chapterNumber && !c.comingSoon) || null;

  const backLink = (label, onClick) => (
    <button
      onClick={onClick}
      className={`mb-2 inline-flex items-center gap-1.5 self-start border-0 bg-transparent text-sm font-bold ${T.dimText} transition-colors ${T.hoverInk} focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20z" /></svg>
      {label}
    </button>
  );

  if (trainerOpen) {
    return (
      <div className="root">
        <StarField sweetheart={sweetheart} />
        <Suspense fallback={null}>
          <OpeningTrainer sweetheart={sweetheart} pieceSetId={pieceSetId} back={backLink("Learn", closeTrainer)} onLibrary={onOpenings} initialCourseId={startCourse} onCourseChange={onCourseChange} backStepRef={trainerStepRef} />
        </Suspense>
      </div>
    );
  }

  if (lesson && chapter) {
    return (
      <div className="root">
        <StarField sweetheart={sweetheart} />
        {backLink(lesson.title, () => setChapterNumber(null))}
        {/* The beginner course keeps the board up top: its chapter name sits
            small in the coach panel instead of a big title. */}
        {lesson.beginner ? (
          <h1 className="sr-only">Chapter {chapter.number}: {chapter.title}</h1>
        ) : (
          <div className="hdr" style={{ marginBottom: 12 }}>
            <h1 style={{ fontSize: 26 }}>Chapter {chapter.number}</h1>
            <div className="sub" style={{ fontSize: 12 }}>{chapter.title}</div>
          </div>
        )}
        {/* The chapter's video in the YouTube series, once it's out. */}
        {chapter.video && (
          <div className="mb-3 flex w-full max-w-md flex-col items-center gap-2">
            <button type="button" className="btn ghost" onClick={() => setVideoOpen((o) => !o)} aria-expanded={videoOpen}>
              {videoOpen ? "Hide the video" : "▶ Watch the video"}
            </button>
            {videoOpen && (
              <div className="aspect-video w-full overflow-hidden rounded-xl">
                <iframe className="size-full" src={`https://www.youtube-nocookie.com/embed/${chapter.video}`} title={`${chapter.title}: video`} loading="lazy" allow="encrypted-media; picture-in-picture" allowFullScreen />
              </div>
            )}
          </div>
        )}
        <LessonPlayer
          key={`${lesson.id}-${chapter.number}`}
          chapter={chapter}
          orientation={lesson.orientation || "white"}
          pieceSetId={pieceSetId}
          beginner={!!lesson.beginner}
          chapterLabel={lesson.beginner ? `${chapter.number}. ${chapter.title}` : null}
          onComplete={() => markDone(lesson.id, chapter.number)}
          onNextChapter={lesson.chapters.some((c) => c.number === chapter.number + 1 && !c.comingSoon) ? () => { setVideoOpen(false); setChapterNumber(chapter.number + 1); } : null}
          onExit={() => setChapterNumber(null)}
        />
      </div>
    );
  }

  /* One course in the list: its picture if it has one, name, line, and how
     much of it is ready. */
  /* Every Learn card is the same height (76 px), except How to play, which
     stays a slim first row. */
  const tall = "h-[76px]";
  const courseCard = (l) => {
    const ready = l.chapters.filter(c => !c.comingSoon).length;
    return (
      <button
        key={l.id}
        onClick={() => setLessonId(l.id)}
        className={`flex ${l.id === "how-to-play" ? "" : tall} items-center gap-3 rounded-2xl border ${T.cardBorder} ${T.panelBg} px-4 py-3 text-left backdrop-blur-sm transition hover:-translate-y-0.5 ${cardHoverBorder} focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}
      >
        {l.cover && (
          <img src={l.cover} alt="" className={`h-14 w-14 flex-none rounded-xl border ${T.cardBorder} object-cover`} />
        )}
        <div className={"min-w-0 flex-1 font-bold " + T.ink}>{l.title}</div>
        <div className={"shrink-0 text-right text-[11px] font-bold uppercase tracking-[0.14em] " + T.interactiveText}>
          {ready < l.chapters.length ? `${ready === 1 ? "1 chapter" : `${ready} chapters`} open` : ready === 1 ? "1 chapter" : `${ready} chapters`}
        </div>
      </button>
    );
  };

  return (
    <div className="root hub">
      <StarField sweetheart={sweetheart} />

      {lesson && backLink("Back", () => setLessonId(null))}

      {!lesson && <h1 className="sr-only">Learn</h1>}
      {!lesson && <PageGuide page="learn" />}
      {lesson && <div className="hdr">
        <h1 style={{ fontSize: 34, display: "flex", alignItems: "center", justifyContent: "center", gap: 10, paddingRight: "0.2em", paddingBottom: "0.1em" }}>
          {/* fill is an explicit color, not currentColor: .hdr h1 sets
              color:transparent (a background-clip:text gradient-title
              trick) -- currentColor would inherit that and render the
              icon fully invisible. */}
          <svg width="30" height="30" viewBox="0 0 24 24" fill="var(--cyan)" aria-hidden="true">
            <path d="M12 3 1 9l11 6 9-4.91V17h2V9L12 3zm0 13.5L4.24 12.3 3 13l9 5 9-5-1.24-.7L12 16.5zM5 14.18v3.82c0 1.1 3.13 3 7 3s7-1.9 7-3v-3.82l-7 3.82-7-3.82z" />
          </svg>
          {lesson ? "Lessons" : "Learn"}
        </h1>
        {lesson && <div className="sub">{lesson.title}</div>}
      </div>}

      <div className="mt-4 flex w-full max-w-md flex-col gap-3">
        {/* The beginner course leads: it's where someone new starts. */}
        {!lesson && LESSONS.filter((l) => l.id === "how-to-play").map((l) => courseCard(l))}
        {!lesson && (
          <button
            onClick={() => setTrainerOpen(true)}
            className={`${tall} rounded-2xl border ${featureBorder} bg-transparent bg-gradient-to-br ${featureGradientFrom} ${featureGradientTo} px-4 py-3 text-left backdrop-blur-sm transition hover:-translate-y-0.5 ${featureBorderHover} focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}
          >
            <span className="flex items-center gap-3">
              <OpeningDoorIcon />
              <span className={"font-bold " + T.ink}>Opening Trainer</span>
            </span>
          </button>
        )}
        {!lesson && onBlind && (
          <button type="button" onClick={onBlind}
            className={`${tall} rounded-2xl border ${T.cardBorder} ${T.panelBg} px-4 py-3 text-left backdrop-blur-sm transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}>
            <span className="flex items-center gap-3">
              <PixelAvatar rows={ZBLINDFOLD} pal={ZBLINDFOLD_PAL} size={44} className="shrink-0" />
              <span className={"font-bold " + T.ink}>Blind Chess Trainer</span>
            </span>
          </button>
        )}
        {!lesson ? (
          <>
            {LESSONS.filter((l) => l.id !== "how-to-play").map((l) => courseCard(l))}
            {/* Guides: a plain link, shown once one is published (drafts: dev only). */}
            {!lesson && (PUBLISHED_GUIDES.length > 0 || import.meta.env.DEV) && (
              <a href="/guides" className={`self-center py-2 text-sm font-bold underline-offset-4 hover:underline ${T.interactiveText} focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}>Guides</a>
            )}
          </>
        ) : (
          <>
            {/* The beginner course: where you're up to, and the written guide. */}
            {lesson.beginner && (() => {
              const finished = done[lesson.id]?.length ?? 0;
              const nextUp = lesson.chapters.find((c) => !done[lesson.id]?.includes(c.number));
              return (
                <div className="flex flex-col gap-2">
                  <p className={"m-0 text-sm " + T.dimText}>{finished === 0 ? "Ten short chapters, about two minutes each. Each one is something to try on the board." : `${finished} of ${lesson.chapters.length} chapters done.`}</p>
                  {nextUp && (
                    <button type="button" className="btn gold" onClick={() => setChapterNumber(nextUp.number)}>
                      {finished === 0 ? "Start chapter 1" : `Continue: chapter ${nextUp.number}`}
                    </button>
                  )}
                  {lesson.guide && (
                    <a href={lesson.guide} className={`inline-flex min-h-11 items-center self-start text-sm font-bold underline-offset-4 hover:underline ${T.interactiveText} focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}>
                      Prefer reading? The how to play chess guide
                    </a>
                  )}
                </div>
              );
            })()}
            {lesson.chapters.map(c => (
              c.comingSoon ? (
                <div key={c.number}
                  className={`rounded-2xl border ${sweetheart ? "border-sh-rose/20 bg-sh-lcard/50" : "border-violet/20 bg-panel/50"} px-4 py-3 text-left opacity-60`}>
                  <div className={"flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] " + T.dimText}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm-3 8V7a3 3 0 0 1 6 0v3H9z" /></svg>
                    Chapter {c.number} · coming soon
                  </div>
                  <div className={"mt-1 font-bold " + mutedLabel}>{c.title}</div>
                </div>
              ) : (
                <button
                  key={c.number}
                  onClick={() => setChapterNumber(c.number)}
                  className={`rounded-2xl border ${T.cardBorder} ${T.panelBg} px-4 py-3 text-left backdrop-blur-sm transition hover:-translate-y-0.5 ${cardHoverBorder} focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={"text-[11px] font-bold uppercase tracking-[0.14em] " + T.accentText}>Chapter {c.number}</span>
                    {done[lesson.id]?.includes(c.number) && <span className={"text-xs font-bold " + T.interactiveText}>✓ Done</span>}
                  </div>
                  <div className={"mt-1 font-bold " + T.ink}>{c.title}</div>
                  <div className={"mt-1 text-xs " + T.dimText}>{c.beats.length} steps{c.video ? " · video" : ""}</div>
                </button>
              )
            ))}

            {lesson.resources?.length > 0 && (
              <div className={`rounded-2xl border ${T.cardBorder} ${T.panelBg} px-4 py-3 backdrop-blur-sm`}>
                <div className={"text-[11px] font-bold uppercase tracking-[0.14em] " + T.dimText}>Go deeper</div>
                <div className="mt-2 flex flex-col gap-1.5">
                  {lesson.resources.map(r => (
                    <a key={r.url} href={r.url} target="_blank" rel="noopener noreferrer"
                      className={"text-sm hover:underline " + T.interactiveText}>
                      {r.label} ↗
                    </a>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

    </div>
  );
}
