import Modal from "./Modal";
import { canPromptInstall, isIos, promptInstall } from "../utils/install";

/* iOS's Share icon: a box with an arrow out of the top. */
const SHARE_ICON = "M12 2 7.5 6.5l1.4 1.4L11 5.8V15h2V5.8l2.1 2.1 1.4-1.4L12 2zM5 10v10c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V10h-3v2h1v8H7v-8h1v-2H5z";

/** "Get the app": the browser's own Install button where there is one
 *  (Android, desktop Chrome), and the three steps on an iPhone or iPad,
 *  which has no button for it. */
export default function InstallSheet({ open, onClose }) {
  const prompt = canPromptInstall();
  const ios = !prompt && isIos();
  return (
    <Modal open={open} onClose={onClose} closeLabel="Close" zIndex={52} maxWidth={360} style={{ width: "min(360px, 92vw)" }}>
      <h2 className="boxHead m-0">Get the app</h2>
      <p className="m-0 text-sm" style={{ color: "var(--liliac)", lineHeight: 1.5 }}>
        Put Zlegend2700 on your home screen. It opens full screen like any app, and starts faster.
      </p>
      {prompt && (
        <button type="button" className="btn gold" onClick={() => { promptInstall().finally(onClose); }}>Install</button>
      )}
      {ios && (
        <ol className="installSteps">
          <li>
            Tap <span className="installIcon" aria-label="the Share button">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={SHARE_ICON} /></svg>
            </span> Share: at the bottom of Safari, or the top right in Chrome.
          </li>
          <li>Scroll down and tap <b>Add to Home Screen</b>.</li>
          <li>Tap <b>Add</b>. Zlegend2700 is now on your home screen.</li>
        </ol>
      )}
      {!prompt && !ios && (
        <p className="m-0 text-sm" style={{ color: "var(--liliac)" }}>
          Open your browser&apos;s menu and choose <b>Install app</b> or <b>Add to Home screen</b>.
        </p>
      )}
      {!prompt && <button type="button" className="btn ghost" onClick={onClose}>Got it</button>}
    </Modal>
  );
}
