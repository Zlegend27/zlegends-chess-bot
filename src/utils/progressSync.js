/* The chess report, its training (with the daily streak) and the missed
   puzzles follow the signed-in account (supabase/018_chess_progress.sql).
   Signed out, or before 018 has been run, everything stays on the device.

   The device's copy and the account's are merged, never just replaced, so
   playing on two devices loses nothing: see the merge rules below. It runs
   at log-in, a few seconds after a change, when the page is left, and when
   it's come back to. If the account's copy hasn't changed since last time
   only what changed here is sent. Never throws. */
import { getSupabase } from "./supabase.js";
import { loadMissData, mergeMisses, saveMissData } from "./missedPuzzles.js";
import { keepOther, ownReport, reportFrom, setOwnReport } from "./reportGames.js";
import { SEEN_KEEP, loadTraining, setTrainingData, trainingFrom } from "./training.js";
import { utcDay } from "./dailyStreak.js";
import { todayKey } from "./dailyPuzzle.js";
import { markDirty, onProgressNote, saveSyncState, syncState } from "./progressNote.js";
import { loadSetting, saveSetting } from "./storage.js";

const PARTS = ["report", "training", "misses"];
const WAIT = 4000, LOOK_AGAIN = 60000;
export const SYNCED = "zl:progress-synced";

/* ------------------------------------------------ merging: `a` is the
   account's copy, which wins a tie, so two devices always settle. */

/** Of one player's report the newer; of two players', the one chosen last. */
export function mergeReport(a, b) {
  if (!a || !b) return a || b || null;
  const chosen = (r) => r.chosen ?? r.at;
  if (a.key !== b.key) return chosen(b) > chosen(a) ? b : a;
  return { ...(b.at > a.at ? b : a), chosen: Math.max(chosen(a), chosen(b)) };
}

/** Two streaks as one: days that overlap or touch count as one run. */
export function mergeStreak(a, b) {
  if (!a || !b) return a || b || null;
  const [late, early] = b.day > a.day ? [b, a] : [a, b];
  const from = (s) => s.day - s.count + 1;
  const start = early.day >= from(late) - 1 ? Math.min(from(late), from(early)) : from(late);
  return { day: late.day, count: late.day - start + 1 };
}

const union = (a, b) => [...new Set([...a, ...b])];
const idsOf = (t) => [...t.done, ...t.queue.map((p) => p.id)].sort().join();

/** Two trainings as one. The same five on both: solved on either is solved.
 *  Different ones made on the same day: the further along. `key` is the
 *  report being trained on. */
export function mergeTraining(a, b, key) {
  if (!a || !b) return a || b || null;
  const newer = b.day !== a.day ? (b.day > a.day ? b : a) : (b.at ?? 0) > (a.at ?? 0) ? b : a;
  if (a.key !== b.key) return a.key === key ? a : b.key === key ? b : newer;
  let today = newer;
  if (a.day === b.day) {
    if (idsOf(a) === idsOf(b)) {
      const done = union(a.done, b.done);
      today = { ...newer, done, queue: newer.queue.filter((p) => !done.includes(p.id)) };
    } else today = b.done.length > a.done.length ? b : a;
  }
  const keep = (field) => union(a[field] ?? [], b[field] ?? []).slice(-SEEN_KEEP);
  return { ...today, level: newer.level, at: Math.max(a.at ?? 0, b.at ?? 0), solved: keep("solved"), seen: keep("seen") };
}

/** Everything, merged. */
export function mergeAll(theirs, mine) {
  const report = mergeReport(theirs.report, mine.report);
  return {
    report,
    training: {
      set: mergeTraining(theirs.training.set, mine.training.set, report?.key),
      streak: mergeStreak(theirs.training.streak, mine.training.streak),
    },
    misses: mergeMisses(theirs.misses, mine.misses),
  };
}

/* ------------------------------------------------ the two copies */

const streakFrom = (s) => (Number.isInteger(s?.day) && Number.isInteger(s?.count) && s.count > 0 ? { day: s.day, count: s.count } : null);

/** The account's row, checked, with anything missing left empty. */
const accountCopy = (row) => ({
  report: reportFrom(row?.report),
  training: { set: trainingFrom(row?.training?.set), streak: streakFrom(row?.training?.streak) },
  misses: mergeMisses(row?.misses, null),
});
const deviceCopy = () => ({
  report: ownReport(),
  training: { set: loadTraining(), streak: streakFrom(loadSetting("dailyStreak", null)) },
  misses: loadMissData(),
});

/* The database hands objects back with their fields in another order. */
const sorted = (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1))) : v);
const same = (a, b) => JSON.stringify(a, sorted) === JSON.stringify(b, sorted);

/* Puts a merged copy on the device. Returns whether anything changed. */
function writeDevice(next, mine) {
  const changed = PARTS.filter((p) => !same(next[p], mine[p]));
  if (changed.includes("report")) setOwnReport(next.report);
  if (changed.includes("misses")) saveMissData(next.misses);
  if (changed.includes("training")) {
    setTrainingData(next.training.set);
    saveSetting("dailyStreak", next.training.streak);
    saveSetting("dailyPuzzleSolvedDate", next.training.streak?.day === utcDay() ? todayKey() : null);
  }
  return changed.length > 0;
}

/* ------------------------------------------------ running it */

let user = null, running = null, again = false, timer = null, lastLook = 0;
/* 018 hasn't been run: nothing to sync with until the next visit. */
let missing = false;

async function once(id) {
  const supabase = await getSupabase();
  /* Not the stored one: this also renews a log-in that ran out while away. */
  const { data } = (await supabase?.auth.getSession()) ?? {};
  if (!data?.session || data.session.user.id !== id) return;
  const table = () => supabase.from("chess_progress");
  const read = async (columns) => {
    const { data: row, error } = await table().select(columns).eq("user_id", id).maybeSingle();
    if (error) {
      missing = error.code === "PGRST205" || error.code === "42P01";
      throw error;
    }
    return row;
  };

  const before = syncState();
  const known = before.owner === id && before.at;
  let row = await read(known ? "updated_at" : "*");
  const unchanged = known && row?.updated_at === before.at;
  if (known && row && !unchanged) row = await read("*");
  if (user !== id) return; // signed out meanwhile
  lastLook = Date.now();

  /* From here to the save it's one go, so nothing changes in between. */
  const mine = deviceCopy();
  let next = mine, send = syncState().dirty;
  if (!unchanged) {
    const theirs = accountCopy(row);
    /* Another account's progress is on this device: it isn't this one's. */
    const others = before.owner != null && before.owner !== id;
    next = others ? theirs : mergeAll(theirs, mine);
    if (!others && mine.report && next.report.key !== mine.report.key) keepOther(mine.report);
    const changed = writeDevice(next, mine);
    send = PARTS.filter((p) => !same(next[p], theirs[p]));
    if (changed) window.dispatchEvent(new Event(SYNCED));
  }
  saveSyncState({ owner: id, at: row?.updated_at ?? null, dirty: [] });
  if (!send.length) return;
  try {
    const { data: saved, error } = await table()
      .upsert({ user_id: id, ...Object.fromEntries(send.map((p) => [p, next[p]])) })
      .select("updated_at").single();
    if (error) throw error;
    if (syncState().owner === id) saveSyncState({ ...syncState(), at: saved.updated_at });
  } catch (e) {
    if (syncState().owner === id) markDirty(send);
    throw e;
  }
}

/** Syncs now. One at a time: asked again meanwhile, it goes once more. */
export function syncProgress() {
  clearTimeout(timer);
  if (!user || missing) return Promise.resolve();
  if (running) { again = true; return running; }
  running = (async () => {
    do {
      again = false;
      try { await once(user); } catch { /* kept on the device; tried again later */ }
    } while (again && user && !missing);
    running = null;
  })();
  return running;
}

/** Resolves when a sync under way is over (at once if there isn't one). */
export const progressSettled = () => running ?? Promise.resolve();

function onVisibility() {
  if (document.visibilityState === "hidden") { if (syncState().dirty.length) syncProgress(); }
  else if (Date.now() - lastLook > LOOK_AGAIN) syncProgress();
}

/** Call when the signed-in account changes (null when signed out). */
export function followAccount(id) {
  user = id ?? null;
  clearTimeout(timer);
  onProgressNote(user ? () => { clearTimeout(timer); timer = setTimeout(syncProgress, WAIT); } : null);
  document.removeEventListener("visibilitychange", onVisibility);
  if (!user) return;
  document.addEventListener("visibilitychange", onVisibility);
  syncProgress();
}
