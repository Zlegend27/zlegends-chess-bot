import { useCallback, useEffect, useMemo, useState } from "react";
import { holdReview, reviewRow, saveReview } from "../utils/savedReviews";
import { openSignIn } from "../utils/signInPrompt";
import { loadSetting, saveSetting } from "../utils/storage";
import { track } from "../utils/track";
import { buildPgn, parsePgnHeaders } from "../utils/pgn";

const LATER = "saveReviewLater";
const LATER_MS = 24 * 60 * 60 * 1000;
const MAX_PGN = 20000;

/** Who a reviewed game was against and how it went, from its PGN, for
 *  whatever the place it came from didn't say. */
function metaFor(info, headers) {
  const them = info.you === 1 ? headers.Black : headers.White;
  const outcome = { "1-0": info.you === 1 ? "win" : "loss", "0-1": info.you === 1 ? "loss" : "win", "1/2-1/2": "draw" }[headers.Result];
  const day = /^(\d{4})\.(\d\d)\.(\d\d)$/.exec(headers.Date || "");
  return {
    site: info.keep.site, side: info.you,
    opponent: info.keep.opponent || them || "Opponent",
    outcome: info.keep.outcome || outcome || null,
    playedAt: info.keep.playedAt || (day ? Date.UTC(+day[1], day[2] - 1, +day[3]) : null),
  };
}

/** Saving the review on the board. `info` is the review's reviewInfo, with
 *  `keep` when it's the player's own game: { site, pgn, opponent, outcome,
 *  playedAt, auto, savedId }. With `auto` (a game from their own Chess.com
 *  account) it saves by itself once they're logged in; otherwise they're
 *  asked. Returns { state, save, later, savedId }; `state` is "offer",
 *  "saving", "saved", "failed" or null for nothing to say. */
export function useSavedReview({ info, moves, grades, detail, settling, userId }) {
  const own = !!info?.keep && info.you != null && !!grades && !!detail;
  /* Per review (a new `info` each time a game is opened). */
  const [asked, setAsked] = useState({ info: null, tries: 0 });
  const [done, setDone] = useState(null); // { info, id }
  const [quiet, setQuiet] = useState(() => Date.now() - Number(loadSetting(LATER, 0)) < LATER_MS);
  const row = useMemo(() => {
    if (!own) return null;
    const { pgn } = info.keep;
    const headers = parsePgnHeaders(pgn);
    return reviewRow({ moves, grades, detail, meta: metaFor(info, headers), pgn: pgn.length <= MAX_PGN ? pgn : buildPgn(moves, headers.Result || "*") });
  }, [own, info, moves, grades, detail]);

  const saving = !!row && !!userId && !info.keep.savedId && (info.keep.auto || asked.info === info);
  /* Saves as soon as there are grades, and again when the second look at
     close calls has settled them. */
  useEffect(() => {
    if (!saving) return undefined;
    let current = true;
    saveReview(row, userId).then((id) => { if (current) setDone({ info, id }); });
    return () => { current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saving, settling, info, userId, asked.tries]);

  const save = useCallback(() => {
    track("review_save", { signedIn: !!userId });
    setDone(null);
    /* Asked for signed out, it's saved right here if they log in without
       leaving the page (an email code). */
    setAsked((a) => ({ info, tries: a.tries + 1 }));
    if (userId) return;
    holdReview(row);
    openSignIn("review");
  }, [userId, info, row]);
  const later = () => { saveSetting(LATER, Date.now()); setQuiet(true); };

  let state = null;
  if (own && info.keep.savedId) state = null;
  else if (own && done?.info === info) state = done.id ? "saved" : "failed";
  else if (saving) state = "saving";
  else if (own && !quiet) state = "offer";
  return { state, save, later, savedId: info?.keep?.savedId ?? (done?.info === info ? done?.id : null) ?? null };
}

