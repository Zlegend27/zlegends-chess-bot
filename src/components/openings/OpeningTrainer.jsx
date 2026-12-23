/* The Opening Trainer (Learn tab): a library of openings by side, each a
   short course (the idea, a quiz, the common scenarios, practice against
   the bot at three levels) plus a daily review of the moves you keep
   missing. It teaches each opening up to where it ends and what to aim for
   next; it doesn't string players into memorizing middlegames. */
import { useEffect, useMemo, useState } from "react";
import MiniBoard from "../MiniBoard";
import { COURSES, LEVELS, courseById } from "../../data/openingCourses";
import { NOTES, LINE_SUMMARIES } from "../../data/openingNotes";
import { getPieceSet } from "../../utils/pieceSets";
import { getBoardColor } from "../../utils/boardColors";
import { loadSetting, saveSetting } from "../../utils/storage";
import { getUiTheme } from "../../utils/uiTheme";
import { dueReviews, replyShares, nodeAt, scenarios } from "../../utils/openingTrainer";
import { engineAt, loadCourseData, loadProgress, lineProgress, loadReviews, movesText, Ring } from "./shared";
import BackLink from "../BackLink";
import PixelAvatar, { ZPAL, ZPIX } from "../PixelAvatar";
import OpeningSession from "./OpeningSession";

const STEPS = [
  { id: "idea", name: "The idea", text: "Plans, pawn structure and key squares" },
  { id: "quiz", name: "Quiz", text: "Find your moves in the main line" },
  { id: "scenarios", name: "Scenarios", text: "What players at your level reply, and how to answer" },
];

/* `back` is the link to Learn; it shows on the library only, since courses
   and sessions have their own way back. */
/* `initialCourseId` opens straight on a course (its own address,
   /openings/<slug>); `onCourseChange` hears which course is open (or null),
   so the address can follow. */
export default function OpeningTrainer({ sweetheart, pieceSetId, back = null, onLibrary = null, initialCourseId = null, onCourseChange = null, backStepRef = null }) {
  const T = getUiTheme(sweetheart);
  const pieceImgSrc = (type, isWhite) => getPieceSet(pieceSetId).svgUrl(type, isWhite);
  const colors = getBoardColor(loadSetting("boardColor", "default"));
  const focus = `focus-visible:outline-none focus-visible:ring-2 ${T.ring}`;

  const [side, setSide] = useState(() => loadSetting("openingSide", "white"));
  const [courseId, setCourseId] = useState(() => (courseById(initialCourseId) ? initialCourseId : null));
  const [lineId, setLineId] = useState(null);
  const [level, setLevel] = useState(() => loadSetting("openingLevel", "medium"));
  const [session, setSession] = useState(null); // { mode }
  const [data, setData] = useState(null);
  const [progress, setProgress] = useState(loadProgress);
  const [reviews, setReviews] = useState(loadReviews);

  const course = courseById(courseId);
  const line = course?.lines.find((l) => l.id === lineId) ?? course?.lines[0] ?? null;
  const due = dueReviews(reviews);

  useEffect(() => { onCourseChange?.(courseId); }, [courseId, onCourseChange]);
  /* The phone's Back, one level at a time (LessonsPage asks): a quiz or
     practice back to its opening, an opening back to the list. It used to
     close the whole trainer from anywhere. */
  if (backStepRef) backStepRef.current = () => {
    if (session) { setSession(null); refresh(); return courseId ? { left: "session", courseId } : { left: "course" }; }
    if (courseId) { setCourseId(null); return { left: "course" }; }
    return null;
  };

  useEffect(() => {
    if (!courseId) return;
    let live = true;
    setData(null);
    loadCourseData(courseId).then((d) => { if (live) setData(d); });
    return () => { live = false; };
  }, [courseId]);

  const pickSide = (s) => { setSide(s); saveSetting("openingSide", s); };
  const pickLevel = (l) => { setLevel(l); saveSetting("openingLevel", l); };
  const openCourse = (id) => { setCourseId(id); setLineId(courseById(id).lines[0].id); };
  const refresh = () => { setProgress(loadProgress()); setReviews(loadReviews()); };

  /* ---------------- A session (idea, quiz, scenarios, practice, review) ---------------- */
  if (session) {
    return (
      <OpeningSession
        mode={session.mode}
        course={course}
        line={line}
        data={data}
        level={level}
        reviewIds={session.mode === "review" ? due : null}
        sweetheart={sweetheart}
        pieceSetId={pieceSetId}
        onExit={() => { setSession(null); refresh(); }}
      />
    );
  }

  /* ---------------- A course page ---------------- */
  if (course) {
    const notes = NOTES[course.id] ?? {};
    const rootMoves = course.root.split(" ");
    const eng = engineAt(rootMoves);
    const nodes = data?.lines[line.id] ?? null;
    const p = progress[`${course.id}/${line.id}`];
    const levelIdx = LEVELS.find((l) => l.id === level).band;
    /* The first decision the opponent makes, as a chart of what players reply. */
    const firstOpp = nodes ? firstOpponentNode(nodes, rootMoves) : null;
    const chart = firstOpp ? replyShares(firstOpp.node, levelIdx).slice(0, 4) : [];
    const scenCount = nodes ? scenarios(nodes, rootMoves, levelIdx).length : 0;
    const stepState = (id) => (id === "idea" ? (p?.idea ? "done" : "todo")
      : id === "quiz" ? (p?.quiz >= 80 ? "done" : p?.quiz != null ? "now" : "todo")
      : (p?.scenarios?.length ?? 0) >= scenCount && scenCount ? "done" : p?.scenarios?.length ? "now" : "todo");
    const stepInfo = (id) => (id === "quiz" && p?.quiz != null ? `Best ${p.quiz}%` : id === "scenarios" && scenCount ? `${p?.scenarios?.length ?? 0} of ${scenCount} done` : STEPS.find((s) => s.id === id).text);
    return (
      <div className="flex w-full max-w-md flex-col gap-3">
        <BackLink onClick={() => setCourseId(null)} sweetheart={sweetheart} className="-my-2">Opening Trainer</BackLink>
        <section className={`grid grid-cols-[120px_1fr] items-center gap-4 rounded-2xl border p-4 ${T.cardBorder} ${T.panelBg} backdrop-blur-sm`}>
          {eng && <MiniBoard fen={eng.fen()} colors={colors} pieceImgSrc={pieceImgSrc} size={120} flipped={course.side === "black"} label={`${course.name} position`} />}
          <div className="min-w-0">
            <h1 className={`m-0 text-[22px] leading-tight ${T.ink}`} style={{ fontFamily: "var(--font-display)" }}>{course.name}</h1>
            <p className={`m-0 mt-1 text-xs ${T.dimText}`} style={{ fontFamily: "var(--font-mono)" }}>{movesText(rootMoves)}</p>
            {notes.summary && <p className={`m-0 mt-2 text-sm leading-snug ${T.ink}`}>{notes.summary}</p>}
          </div>
        </section>

        {course.lines.length > 1 && (
          <div className="flex gap-2" role="tablist" aria-label="Line">
            {course.lines.map((l) => (
              <button key={l.id} role="tab" aria-selected={l.id === line.id} onClick={() => setLineId(l.id)}
                className={`flex-1 rounded-xl border px-2 py-2.5 text-sm font-bold ${l.id === line.id ? `border-[var(--cyan)] bg-[var(--cyan)]/10 ${T.ink}` : `${T.cardBorder} ${T.well} ${T.dimText}`} ${focus}`}>
                {l.name}
              </button>
            ))}
          </div>
        )}

        {!nodes && <p className={`m-0 text-sm ${T.dimText}`}>Loading the course…</p>}
        {nodes && (
          <>
            {STEPS.map((s, i) => {
              const st = stepState(s.id);
              return (
                <button key={s.id} onClick={() => setSession({ mode: s.id })}
                  className={`grid grid-cols-[40px_1fr_auto] items-center gap-3 rounded-2xl border p-3 text-left transition hover:-translate-y-0.5 ${st === "now" ? "border-yellow/70 shadow-[0_8px_24px_rgba(245,217,62,.12)]" : T.cardBorder} ${T.panelBg} ${focus}`}>
                  <span className={`grid size-10 place-items-center rounded-xl text-base ${st === "done" ? "bg-[var(--cyan)] text-[var(--void)]" : st === "now" ? "bg-yellow text-[#2a2208]" : `bg-[var(--white)]/10 ${T.ink}`}`} style={{ fontFamily: "var(--font-display)" }}>{st === "done" ? "✓" : i + 1}</span>
                  <span className="min-w-0">
                    <b className={`block text-sm ${T.ink}`} style={{ fontFamily: "var(--font-display)" }}>{s.name}</b>
                    <small className={`text-xs ${T.dimText}`}>{stepInfo(s.id)}</small>
                  </span>
                  <span className={`text-xs font-bold ${T.interactiveText}`}>{st === "done" ? "Review" : st === "now" ? "Continue" : "Start"}</span>
                </button>
              );
            })}

            {chart.length > 0 && (
              <section className={`rounded-2xl border p-4 ${T.cardBorder} ${T.panelBg}`}>
                <p className={`m-0 text-[11px] font-bold uppercase tracking-wider ${T.dimText}`}>After {movesText(firstOpp.moves, firstOpp.moves.length - 1)}, players around {LEVELS.find((l) => l.id === level).rating.replace("≈ ", "")} reply</p>
                {chart.map((r) => (
                  <div key={r.san} className="mt-2 grid grid-cols-[64px_1fr_40px] items-center gap-2 text-[13px]">
                    <span className={T.ink} style={{ fontFamily: "var(--font-mono)" }}>{r.san}</span>
                    <span className="h-2 rounded-full bg-[var(--white)]/10"><span className="block h-2 rounded-full bg-gradient-to-r from-[var(--violet)] to-[var(--magenta)]" style={{ width: `${Math.round(r.share * 100)}%` }} /></span>
                    <span className={`text-right ${T.dimText}`}>{Math.round(r.share * 100)}%</span>
                  </div>
                ))}
              </section>
            )}

            <section className={`rounded-2xl border p-4 ${T.cardBorder} ${T.panelBg}`}>
              <b className={`block text-sm ${T.ink}`} style={{ fontFamily: "var(--font-display)" }}>Practice</b>
              <small className={`text-xs ${T.dimText}`}>Play it out against the bot until the opening ends</small>
              <div className="mt-3 flex gap-2" role="radiogroup" aria-label="Level">
                {LEVELS.map((l) => (
                  <button key={l.id} role="radio" aria-checked={l.id === level} onClick={() => pickLevel(l.id)}
                    className={`flex-1 rounded-xl border px-1 py-2 text-sm font-bold ${l.id === level ? "border-[var(--yellow)] bg-[var(--yellow)]/10" : `${T.cardBorder} ${T.well}`} ${T.ink} ${focus}`}>
                    {l.name}{p?.practice?.[l.id] ? " ✓" : ""}<small className={`block text-[11px] font-normal ${T.dimText}`}>{l.rating}</small>
                  </button>
                ))}
              </div>
              <button className="btn gold mt-3" style={{ width: "100%" }} onClick={() => setSession({ mode: "practice" })}>Practice the {line.name}</button>
            </section>
          </>
        )}

        {/* The opening in words, folded away for those who want it. It is in
            the page itself (not only in the pre-built HTML, which the app
            replaces), so search engines read it; folded text counts fully.
            All of it is the coach's own checked notes (openingNotes.js). */}
        <AboutOpening course={course} line={line} notes={notes} T={T} focus={focus} />
      </div>
    );
  }

  /* ---------------- The library ---------------- */
  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      {back}
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className={`m-0 text-[26px] ${T.ink}`} style={{ fontFamily: "var(--font-display)" }}>Opening Trainer</h1>
        </div>
        <PixelAvatar rows={ZPIX} pal={ZPAL} size={52} />
      </div>

      <button disabled={!due.length} onClick={() => setSession({ mode: "review" })}
        className={`flex items-center gap-3 rounded-2xl border border-[var(--yellow)]/45 bg-[var(--panel)] bg-gradient-to-br from-yellow/15 to-magenta/10 px-4 py-3 text-left disabled:cursor-default ${focus}`}>
        <span>
          <b className={`block text-sm ${T.ink}`} style={{ fontFamily: "var(--font-display)" }}>Daily review</b>
          <span className={`text-xs ${T.dimText}`}>{due.length ? "Moves you keep missing come back here" : "Nothing due. Moves you miss come back here."}</span>
        </span>
        <span className="ml-auto text-2xl text-[var(--yellow)]" style={{ fontFamily: "var(--font-display)" }}>{due.length}</span>
      </button>

      <div className={`flex gap-1 rounded-full border ${T.cardBorder} ${T.well} p-1`} role="tablist" aria-label="Side">
        {["white", "black"].map((s) => (
          <button key={s} role="tab" aria-selected={side === s} onClick={() => pickSide(s)}
            className={`flex-1 rounded-full border-0 py-2 text-sm font-bold ${side === s ? "bg-[var(--white)] text-[var(--panel)]" : `bg-transparent ${T.dimText}`} ${focus}`}>
            As {s === "white" ? "White" : "Black"}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {COURSES.filter((c) => c.side === side).map((c) => <CourseTile key={c.id} course={c} progress={progress} colors={colors} pieceImgSrc={pieceImgSrc} T={T} focus={focus} onOpen={openCourse} />)}
      </div>

      {/* The old Openings Library lives here now: every named opening, to
          look up, play through or be quizzed on. */}
      {onLibrary && (
        <button onClick={onLibrary}
          className={`rounded-2xl border ${T.cardBorder} ${T.panelBg} px-4 py-3 text-left transition hover:-translate-y-0.5 ${focus}`}>
          <b className={`block text-sm ${T.ink}`} style={{ fontFamily: "var(--font-display)" }}>Looking for another opening?</b>
          <span className={`text-xs ${T.dimText}`}>Browse the full openings library: the Italian, Sicilian, Ruy Lopez and more.</span>
        </button>
      )}
    </div>
  );
}

/* "About the …": the summary, the idea, the plan after the opening, and the
   coach's notes on the main replies, in a folded section. */
function AboutOpening({ course, line, notes, T, focus }) {
  /* Only what belongs to this line: a line forces some moves (the Vienna
     Gambit's f4), and a note whose moves go another way at one of them is
     another line's; and on a line with nothing forced, notes that take
     another line's forced moves belong to that line instead. */
  const others = course.lines.filter((l) => l.id !== line.id);
  const inLine = (moves) => {
    for (let i = 0; i < moves.length; i++) {
      const at = moves.slice(0, i).join(" ");
      if (line.forced[at] && line.forced[at] !== moves[i]) return false;
      if (!line.forced[at] && others.some((o) => o.forced[at] === moves[i])) return false;
    }
    return true;
  };
  const root = course.root.split(" ");
  const idea = (notes.idea ?? []).filter((step) => inLine([...root, ...(step.moves ? step.moves.split(" ") : [])])).map((step) => step.text);
  const summary = course.lines[0].id === line.id ? notes.summary : LINE_SUMMARIES[line.id] ?? notes.summary;
  const replies = Object.entries(notes.moves ?? {})
    .filter(([key]) => inLine(key.split(" ")))
    .filter(([key]) => key.split(" ").length <= root.length + 4)
    .slice(0, 8)
    .map(([key, text]) => ({ moves: movesText(key.split(" ")), text }));
  if (!summary && !idea.length && !notes.plan) return null;
  return (
    <details key={line.id} className={`group rounded-2xl border p-4 ${T.cardBorder} ${T.panelBg}`}>
      <summary className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold ${T.ink} ${focus}`}>
        <h2 className="m-0 text-sm" style={{ fontFamily: "var(--font-display)" }}>About the {line.name}</h2>
        <span aria-hidden="true" className={`transition-transform group-open:rotate-90 ${T.dimText}`}>▸</span>
      </summary>
      <div className={`mt-2 flex flex-col gap-3 text-sm leading-relaxed ${T.ink}`}>
        <p className="m-0">The {line.name} starts {movesText(root)} and is played by {course.side === "white" ? "White" : "Black"}. {summary}</p>
        {idea.length > 0 && (
          <>
            <h3 className="m-0 text-sm" style={{ fontFamily: "var(--font-display)" }}>The idea</h3>
            {idea.map((t) => <p key={t} className="m-0">{t}</p>)}
          </>
        )}
        {notes.plan && (
          <>
            <h3 className="m-0 text-sm" style={{ fontFamily: "var(--font-display)" }}>After the opening</h3>
            <p className="m-0">{notes.plan}</p>
          </>
        )}
        {replies.length > 0 && (
          <>
            <h3 className="m-0 text-sm" style={{ fontFamily: "var(--font-display)" }}>Key moves and replies</h3>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {replies.map((r) => (
                <li key={r.moves}><b className="mr-1" style={{ fontFamily: "var(--font-mono)" }}>{r.moves}</b> {r.text}</li>
              ))}
            </ul>
          </>
        )}
      </div>
    </details>
  );
}

function CourseTile({ course, progress, colors, pieceImgSrc, T, focus, onOpen }) {
  const rootMoves = course.root.split(" ");
  const fen = useMemo(() => engineAt(rootMoves)?.fen(), [course.root]); // eslint-disable-line react-hooks/exhaustive-deps
  const value = Math.max(...course.lines.map((l) => lineProgress(progress[`${course.id}/${l.id}`])));
  return (
    <button onClick={() => onOpen(course.id)}
      className={`flex flex-col gap-2 rounded-2xl border p-2.5 text-left transition hover:-translate-y-0.5 hover:border-[var(--cyan)]/60 ${T.cardBorder} ${T.panelBg} ${focus}`}>
      <span className="relative block">
        {fen && <MiniBoard fen={fen} colors={colors} pieceImgSrc={pieceImgSrc} size={148} flipped={course.side === "black"} label={`${course.name} position`} />}
        <span className="absolute right-1.5 bottom-1.5"><Ring value={value} /></span>
      </span>
      <b className={`text-[13.5px] leading-tight ${T.ink}`} style={{ fontFamily: "var(--font-display)" }}>{course.name}</b>
      <span className={`text-[11px] ${T.dimText}`} style={{ fontFamily: "var(--font-mono)" }}>{movesText(rootMoves)}</span>
      {course.lines.length > 1 && (
        <span className="flex flex-wrap gap-1">
          {course.lines.slice(1).map((l) => <span key={l.id} className="rounded-full border border-[var(--cyan)]/30 bg-[var(--cyan)]/10 px-2 py-0.5 text-[10.5px] font-bold text-[var(--cyan)]">{l.name}</span>)}
        </span>
      )}
    </button>
  );
}

/* The first position on the main path where the opponent chooses. */
function firstOpponentNode(nodes, start) {
  const moves = [...start];
  for (let i = 0; i < 6; i++) {
    const node = nodeAt(nodes, moves);
    if (!node) return null;
    if (node.o) return { node, moves };
    moves.push(node.p.rep);
  }
  return null;
}
