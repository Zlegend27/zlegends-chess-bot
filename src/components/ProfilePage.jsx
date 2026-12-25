import { useEffect, useMemo, useState } from "react";
import SubPage from "./SubPage";
import AccountAvatar, { FaceAvatar } from "./AccountAvatar";
import AccountSection from "./AccountSection";
import AccuracyChart from "./AccuracyChart";
import ConnectChessCom from "./ConnectChessCom";
import VerifiedMark from "./VerifiedMark";
import { getUiTheme } from "../utils/uiTheme";
import { BAD_NAME, nameIsClean } from "../utils/cleanName";
import { fetchAccountStats } from "../utils/gameImport";
import { isSameName, provenPictures, removeProof } from "../utils/chesscomLink";
import { fetchSavedReviews, removeSavedReview, reviewSummary } from "../utils/savedReviews";

const OUTCOME = { win: "Won", loss: "Lost", draw: "Draw" };
const NEWEST = 3;
/* Where the account's photo comes from, for its label. */
const photoName = (url) => (/googleusercontent\.com/.test(url) ? "Google" : /discord(app)?\.com/.test(url) ? "Discord" : "Photo");

/* Your profile: who you are, your ratings, your one picture and where it
   comes from, then what your reviews show and the games themselves. Your
   log-ins are folded away at the bottom (AccountSection). `userId` is null
   signed out, when there are no saved reviews yet. `link` is your Chess.com
   name and picture, if you've said which player you are; only you see those
   until you prove the account is yours. */
export default function ProfilePage({
  userId, profile, account, link, onLink, rating, puzzleRank, streak, displayName, playerName, onSaveName,
  avatar, onSaveAvatar, onEditAvatar, onOpenReview, onPractice, onReview, onYourGames, onPuzzleRank, onBack, onSignIn, onSignOut,
  unsaved, onRetrySave, sweetheart,
}) {
  const T = getUiTheme(sweetheart);
  const label = "text-xs font-bold uppercase tracking-[0.14em] " + T.dimText;
  const textButton = `cursor-pointer border-0 bg-transparent p-0 text-sm font-bold underline-offset-2 hover:underline ${T.interactiveText} focus-visible:outline-none focus-visible:ring-2 ${T.ring}`;

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const editName = () => { setDraft(displayName); setEditing(true); };
  const badName = !nameIsClean(draft);
  const saveName = (e) => { e.preventDefault(); if (badName) return; onSaveName(draft.trim()); setEditing(false); };

  /* Which picture is chosen, shown at once while the account catches up. */
  const [kind, setKind] = useState(avatar.kind);
  useEffect(() => setKind(avatar.kind), [avatar.kind]);
  const [picNote, setPicNote] = useState(null);
  const choose = async (next) => {
    if (next === kind) return;
    setKind(next);
    setPicNote(null);
    if (!(await onSaveAvatar({ ...avatar, kind: next }))) { setKind(avatar.kind); setPicNote("Couldn't save. Try again in a moment."); }
  };

  /* The Chess.com rating they've played most games at. */
  const [chessCom, setChessCom] = useState(null);
  const linkName = link?.username;
  useEffect(() => {
    setChessCom(null);
    if (!linkName) return undefined;
    let current = true;
    fetchAccountStats("chesscom", linkName).then((r) => {
      if (current && r.ratings?.length) setChessCom([...r.ratings].sort((a, b) => b.games - a.games)[0]);
    });
    return () => { current = false; };
  }, [linkName]);

  /* Whether the linked name has been proved theirs: null until known. */
  const [proven, setProven] = useState(null);
  const [connecting, setConnecting] = useState(false);
  useEffect(() => {
    setProven(null);
    if (!userId || !linkName) return undefined;
    let current = true;
    provenPictures([userId]).then((found) => { if (current) setProven(isSameName(found[userId]?.username, linkName)); });
    return () => { current = false; };
  }, [userId, linkName]);
  const onVerified = (username) => {
    setProven(true);
    if (!displayName) onSaveName(username.slice(0, 24));
  };
  const unlink = async () => {
    if (proven) await removeProof(userId);
    if (!(await onLink(null))) setPicNote("Couldn't disconnect. Try again in a moment.");
  };

  const [reviews, setReviews] = useState(null);
  const [reviewError, setReviewError] = useState(null);
  const loadReviews = () => {
    setReviewError(null);
    fetchSavedReviews().then((r) => { if (r.error) setReviewError(r.error); else setReviews(r.reviews); });
  };
  useEffect(() => { if (userId) loadReviews(); else setReviews(null); }, [userId]);
  const summary = useMemo(() => reviewSummary(reviews ?? []), [reviews]);
  const [all, setAll] = useState(false);
  const [removing, setRemoving] = useState(null); // the review awaiting a second tap
  const [opening, setOpening] = useState(false);
  const remove = async (id) => {
    if (removing !== id) { setRemoving(id); return; }
    setRemoving(null);
    if (await removeSavedReview(id)) setReviews((list) => list.filter((r) => r.id !== id));
    else setReviewError("Couldn't remove that review. Try again in a moment.");
  };
  const openWith = async (action) => {
    setOpening(true);
    setReviewError(null);
    const r = await action();
    setOpening(false);
    if (r && !r.ok) setReviewError("Couldn't open that review. Try again in a moment.");
  };

  const [accountOpen, setAccountOpen] = useState(false);

  const stat = (value, name, onClick) => {
    const inside = <><b className="text-2xl leading-tight" style={{ color: "var(--cyan)" }}>{value ?? "–"}</b><span className={"text-xs " + T.dimText}>{name}</span></>;
    return onClick
      ? <button type="button" onClick={onClick} className={`flex cursor-pointer flex-col items-start gap-0.5 border-0 bg-transparent p-0 text-left font-[inherit] focus-visible:outline-none focus-visible:ring-2 ${T.ring}`}>{inside}</button>
      : <div className="flex flex-col gap-0.5">{inside}</div>;
  };
  const tile = "flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-2 rounded-2xl border border-solid bg-transparent p-3 focus-visible:outline-none focus-visible:ring-2 " + T.ring + " ";
  const option = (id, title, picture) => (
    <button
      type="button" role="radio" aria-checked={kind === id} onClick={() => choose(id)}
      className={tile + (kind === id ? "border-[var(--cyan)] bg-[var(--cyan)]/10" : "border-[var(--violet)]/60")}
    >
      {picture}
      <span className={"text-sm font-bold " + (kind === id ? T.ink : T.dimText)}>{title}</span>
    </button>
  );
  const shown = { ...avatar, kind };
  const name = playerName || linkName || "Challenger";

  return (
    <SubPage onBack={onBack} sweetheart={sweetheart}>
      <div className="flex items-center gap-3.5">
        <AccountAvatar profile={{ ...profile, name }} avatar={shown} size={72} />
        <div className="min-w-0 flex-1">
          <h1 className="pageTitle truncate">{name}</h1>
          <div className={"flex min-h-8 items-center gap-2 text-sm " + T.dimText}>
            {streak > 0 && <span>{streak}-day streak</span>}
            {!editing && <button type="button" onClick={editName} className={textButton + " min-h-8"}>Edit name</button>}
          </div>
        </div>
      </div>
      {editing && (
        <form className="flex flex-col gap-2" onSubmit={saveName}>
          <label htmlFor="profile-name" className={"text-xs " + T.dimText}>Other players see this name.</label>
          <div className="flex gap-2">
            <input id="profile-name" type="text" value={draft} maxLength={24} placeholder={name} autoFocus autoComplete="off" onChange={(e) => setDraft(e.target.value)} className="modalInput min-w-0 flex-1" />
            <button type="submit" className="btn ghost" disabled={badName || draft.trim() === displayName}>Save</button>
          </div>
          {badName && <p className="m-0 text-sm" role="alert" style={{ color: "var(--magenta)" }}>{BAD_NAME}</p>}
        </form>
      )}

      <div className="grid grid-cols-3 gap-2">
        {linkName && stat(chessCom?.rating, chessCom ? `Chess.com ${chessCom.label}` : "Chess.com")}
        {stat(rating, "Zlegend2700")}
        {stat(puzzleRank?.played ? puzzleRank.rating : null, "Puzzles", onPuzzleRank)}
      </div>

      {!userId && (
        <div className="flex flex-col gap-2">
          <p className={"m-0 text-sm " + T.ink}>Log in to save your reviews and keep all this on every device.</p>
          <button type="button" className="btn gold" style={{ width: "100%" }} onClick={onSignIn}>Log in</button>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className={"m-0 " + label}>Your picture</h2>
          <button type="button" className={textButton} onClick={onEditAvatar}>Edit avatar</button>
        </div>
        <div className="flex gap-2" role="radiogroup" aria-label="Your picture">
          {link?.avatar && option("chesscom", "Chess.com", <img src={link.avatar} alt="" referrerPolicy="no-referrer" className="size-[60px] rounded-full object-cover" />)}
          {profile?.avatarUrl && option("discord", photoName(profile.avatarUrl), <img src={profile.avatarUrl} alt="" referrerPolicy="no-referrer" className="size-[60px] rounded-full object-cover" />)}
          {option("pixel", "Avatar", <FaceAvatar avatar={avatar} size={60} />)}
          {!link && (
            <button type="button" onClick={() => setConnecting(true)} aria-label="Connect Chess.com" className={tile + "border-dashed border-[var(--violet)]/60"}>
              <span aria-hidden="true" className={"flex size-[60px] items-center justify-center text-3xl " + T.interactiveText}>+</span>
              <span className={"text-sm font-bold " + T.dimText}>Chess.com</span>
            </button>
          )}
        </div>
        {picNote && <p className="m-0 text-sm" role="alert" style={{ color: "var(--magenta)" }}>{picNote}</p>}
        {userId && kind === "chesscom" && proven === false && (
          <p className={"m-0 text-sm " + T.dimText}>
            Other players see your avatar until you <button type="button" className={textButton} onClick={() => setConnecting(true)}>get verified</button>.
          </p>
        )}
        {linkName && (
          <p className={"m-0 flex flex-wrap items-center gap-x-1.5 text-sm " + T.dimText}>
            {proven && <VerifiedMark size={16} />}
            <span>{proven ? "Verified" : "Connected"} as {linkName} ·</span>
            {userId && proven === false && kind !== "chesscom" && <><button type="button" className={textButton} onClick={() => setConnecting(true)}>Get verified</button><span>·</span></>}
            <button type="button" className={textButton} onClick={unlink}>Disconnect</button>
          </p>
        )}
      </div>

      {unsaved && (
        <div role="alert" className="flex items-center justify-between gap-3">
          <p className={"m-0 text-sm " + T.ink}>Your review couldn&apos;t be saved.</p>
          <button type="button" className={textButton} onClick={async () => { if (await onRetrySave()) loadReviews(); }}>Try again</button>
        </div>
      )}
      {userId && (
        <>
          {summary.accuracy.length > 1 && (
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className={"m-0 " + label}>Accuracy</h2>
                <span className={"text-sm " + T.dimText}>last {summary.accuracy.length} reviews</span>
              </div>
              <AccuracyChart values={summary.accuracy} T={T} />
            </div>
          )}
          {summary.mistakes > 0 && (
            <button type="button" className="btn gold" style={{ width: "100%" }} disabled={opening} onClick={() => openWith(() => onPractice(summary.open))}>
              Practice {summary.mistakes} mistake{summary.mistakes === 1 ? "" : "s"}
            </button>
          )}
          <div className="mt-1 flex flex-col">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className={"m-0 " + label}>Saved reviews</h2>
              {reviews?.length > NEWEST && <button type="button" className={textButton} aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show fewer" : `See all ${reviews.length}`}</button>}
            </div>
            {reviewError && <p role="alert" className="pasteError m-0 mt-2 text-sm">{reviewError} {!reviews && <button type="button" className={textButton} onClick={loadReviews}>Try again</button>}</p>}
            {!reviews && !reviewError && <p className={"m-0 mt-2 text-sm " + T.dimText} role="status">Loading…</p>}
            {(all ? reviews : reviews?.slice(0, NEWEST))?.map((r) => (
              <div key={r.id} className="recentRow" style={{ padding: 0 }}>
                <button type="button" className={`flex min-h-[52px] min-w-0 flex-1 cursor-pointer items-center justify-between gap-2.5 border-0 bg-transparent p-0 text-left font-[inherit] ${T.ink} focus-visible:outline-none focus-visible:ring-2 ${T.ring}`} disabled={opening} onClick={() => openWith(() => onOpenReview(r.id))}>
                  <span className="min-w-0"><b>vs {r.opponent}</b>{r.accuracy != null && <span className="recentMeta"> · {r.accuracy}% accuracy</span>}</span>
                  {r.outcome && <span className={"recentOutcome " + r.outcome}>{OUTCOME[r.outcome]}</span>}
                </button>
                {all && (
                  <button type="button" onClick={() => remove(r.id)} aria-label={removing === r.id ? `Remove the review against ${r.opponent} for good` : `Remove the review against ${r.opponent}`} className={`min-h-11 min-w-11 cursor-pointer border-0 bg-transparent text-sm font-bold ${removing === r.id ? "" : T.dimText}`} style={removing === r.id ? { color: "var(--magenta)" } : undefined}>
                    {removing === r.id ? "Remove?" : "✕"}
                  </button>
                )}
              </div>
            ))}
            {reviews?.length === 0 && (
              <div className="mt-2 flex flex-col gap-3">
                <p className={"m-0 text-sm " + T.dimText}>None yet. Review a game of yours and it&apos;s kept here.</p>
                <button type="button" className="btn gold" onClick={onReview}>Review a game</button>
              </div>
            )}
          </div>
        </>
      )}

      <div className="flex flex-col gap-2">
        <button type="button" className="btn ghost" style={{ width: "100%" }} onClick={onYourGames}>Games played here</button>
        {userId && <button type="button" className="btn ghost" style={{ width: "100%" }} aria-expanded={accountOpen} onClick={() => setAccountOpen(!accountOpen)}>Account and log-in</button>}
      </div>
      {/* Mounted while closed: it reports how connecting a login went, and opens itself for that. */}
      {userId && (
        <div hidden={!accountOpen}>
          {account?.email && <p className={"m-0 mb-3 truncate text-sm " + T.dimText}>{account.email}</p>}
          <AccountSection account={account} onSignIn={onSignIn} onSignOut={onSignOut} onNote={() => setAccountOpen(true)} T={T} />
        </div>
      )}
      <ConnectChessCom open={connecting} player={link} signedIn={!!userId} onClose={() => setConnecting(false)} onConnect={onLink} onVerified={onVerified} onSignIn={onSignIn} />
    </SubPage>
  );
}
