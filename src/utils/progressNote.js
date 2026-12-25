/* Says that some of the player's chess progress changed on this device: the
   "report", the "training" (with the daily streak) or the "misses". What
   changed is remembered until progressSync.js has saved it to the account.
   On its own so the places that change progress don't load the sync. */
import { loadSetting, saveSetting } from "./storage.js";

const KEY = "progressSync";
let listener = null;
export const onProgressNote = (f) => { listener = f; };

/** Whose progress this device holds, the account copy's time when the two
 *  last matched, and what has changed here since: { owner, at, dirty }. */
export function syncState() {
  const s = loadSetting(KEY, null);
  return { owner: s?.owner ?? null, at: s?.at ?? null, dirty: Array.isArray(s?.dirty) ? s.dirty : [] };
}
export const saveSyncState = (s) => saveSetting(KEY, s);

export function markDirty(parts) {
  const s = syncState();
  if (parts.some((p) => !s.dirty.includes(p))) saveSyncState({ ...s, dirty: [...new Set([...s.dirty, ...parts])] });
}
export function noteProgress(part) {
  markDirty([part]);
  listener?.();
}
