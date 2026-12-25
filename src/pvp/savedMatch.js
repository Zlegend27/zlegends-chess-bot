import { loadSetting, saveSetting } from "../utils/storage";

const KEEP_MS = 25 * 86_400_000;

/** The 1v1 match saved on this device, unless its game already ended (then
 *  it's forgotten: a finished game used to reopen days later, in the lobby
 *  and as Chess Tactica's first screen). `gameKey` is where usePvpMatch
 *  keeps that game. Its own small file so Tactica can ask without loading
 *  the lobby. */
export function savedLiveMatch(activeKey, gameKey) {
  const m = loadSetting(activeKey, null);
  const g = loadSetting(gameKey, null);
  if (m && g?.id === m.id && g.result) { saveSetting(activeKey, null); return null; }
  /* The database forgets a game after 30 days (019_fair_1v1.sql), and then
     nobody could say how it ended. The match id has its start time in it. */
  if (m && Date.now() - Number(/-(\d{13})-/.exec(m.id)?.[1] ?? Infinity) > KEEP_MS) { saveSetting(activeKey, null); return null; }
  return m;
}
