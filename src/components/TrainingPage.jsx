import StarField from "./StarField";
import BotBubble from "./BotBubble";
import { nextDailyIn } from "../utils/dailyStreak";

export function DumbbellIcon() {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="var(--yellow)" aria-hidden="true">
      <g transform="rotate(-35 12 12)">
        <rect x="6" y="10.8" width="12" height="2.4" fill="#C9C2E8" />
        <rect x="4.6" y="6.5" width="3.2" height="11" rx="1" />
        <rect x="16.2" y="6.5" width="3.2" height="11" rx="1" />
        <rect x="1.8" y="8.5" width="2.2" height="7" rx="0.9" />
        <rect x="20" y="8.5" width="2.2" height="7" rx="0.9" />
      </g>
    </svg>
  );
}

function says({ games, finding, done, solved, of }) {
  if (done) return `That's all of them for today. More in ${nextDailyIn()}.`;
  if (solved) return `${of - solved} to go. Take your time, I'll explain as we go.`;
  if (finding) return `In your last ${games} games you ${finding.did}. Let's fix that.`;
  if (games) return `I read your last ${games} games and nothing keeps going wrong. Come back when you've played more.`;
  return "Let me read your last 30 games. I'll find what keeps costing you and pick five puzzles a day to fix it.";
}

/** Your training, inside Learn: today's five from the chess report, and the
 *  puzzles missed anywhere on the site. Zlegend2700 runs it. `training` is
 *  App's trainingInfo(). */
export default function TrainingPage({ training, back, sweetheart }) {
  const { finding, games, solved, of, done, loading, misses } = training;
  const main = finding && !done ? { label: loading ? "Getting your puzzles…" : solved ? `Continue: ${solved + 1} of ${of}` : "Start today's puzzles", onClick: training.onStart }
    : !games ? { label: "Read my games", onClick: training.onReport }
    : null;
  return (
    <div className="root hub">
      <StarField sweetheart={sweetheart} />
      <div className="relative z-10 flex w-full max-w-md flex-col">
        {back}
        <h1 className="pageTitle">Your training</h1>
        <div className="mt-4 flex flex-col gap-3">
          <BotBubble line={says(training)} avatarSize={56} />
          {main && <button type="button" className="btn gold" disabled={loading} onClick={main.onClick}>{main.label}</button>}
          {misses > 0 && (
            <button type="button" className={"btn " + (main ? "ghost" : "gold")} disabled={loading} onClick={training.onMisses}>Practice your misses ({misses})</button>
          )}
        </div>
      </div>
    </div>
  );
}
