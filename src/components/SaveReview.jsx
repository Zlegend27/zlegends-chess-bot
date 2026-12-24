import AccountAvatar from "./AccountAvatar";

/** Under a finished review's report: keep it on the account, or a word that
 *  it's kept. `saving` comes from useSavedReview. */
export default function SaveReview({ saving, me, onOpenProfile, T }) {
  if (!saving?.state) return null;
  const { state, save, later } = saving;
  if (state === "saving") return <p role="status" className={"m-0 mt-3 text-center text-xs " + T.dimText}>Saving…</p>;
  if (state === "saved") {
    return (
      <p role="status" className={"m-0 mt-3 text-center text-sm " + T.ink}>
        Saved to{" "}
        <button type="button" onClick={onOpenProfile} className={"cursor-pointer border-0 bg-transparent p-0 text-sm font-bold underline " + T.interactiveText}>your profile</button>.
      </p>
    );
  }
  return (
    <div role="group" aria-label="Save this review" className={`mt-3.5 flex flex-col gap-3 border-0 border-t border-solid pt-3.5 ${T.cardBorder}`}>
      <div className="flex items-center gap-3">
        <AccountAvatar profile={me.profile} avatar={me.avatar} size={48} />
        <div className="min-w-0">
          <div className={"text-base font-bold " + T.ink}>Save this review?</div>
          <p className={"m-0 mt-0.5 text-[13px] leading-snug " + T.dimText} role={state === "failed" ? "alert" : undefined}>
            {state === "failed" ? "It couldn't be saved. Check your connection and try again." : "Keep it on every device, watch your accuracy, and practice your mistakes."}
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <button type="button" className="btn gold" style={{ flex: 1 }} onClick={save}>{state === "failed" ? "Try again" : "Save it"}</button>
        {state === "offer" && <button type="button" className="btn ghost" style={{ flex: 1 }} onClick={later}>Not now</button>}
      </div>
    </div>
  );
}
