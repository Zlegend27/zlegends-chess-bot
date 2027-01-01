import React from "react";
import { startInstallWatch } from "./utils/install";
import ReactDOM from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App.jsx";
import HandoffLanding from "./components/HandoffLanding.jsx";
import { readHandoffLanding } from "./utils/authHandoff";
import SignInSheet from "./components/SignInSheet";
import { startTracking, trackError } from "./utils/track";
import { startVitals } from "./utils/vitals";
import { isFailedPageError, reloadIfStaleBuild } from "./utils/staleBuild";
import { rememberInviteFromUrl } from "./utils/invite";
import { loadPageFor } from "./pageLoaders";
import "./index.css";

/* Pages always come from the server first (vite.config.js), so the page is
   already the newest deploy when a new service worker takes over: no
   reload. (It used to reload here, so every visit after a deploy loaded
   the site twice, a second or two apart.) If a page did come from the
   offline copy and is out of date, the stale-build check below reloads it
   when a part of it fails to load. */
registerSW({ immediate: true, onNeedReload() {} });

/* The first visit's page was loaded before the service worker was running,
   so it never went through its "pages" cache (vite.config.js), and going
   offline after one visit gave the browser's error page. Save it once the
   worker is ready; later pages save themselves. Never an address with
   something in it (a sign-in or an invite). */
if (import.meta.env.PROD && "serviceWorker" in navigator && !navigator.serviceWorker.controller && !window.location.search && !window.location.hash) {
  const page = window.location.pathname;
  navigator.serviceWorker.ready.then(() => caches.open("pages")).then((c) => c.add(page)).catch(() => { /* saved on the next visit */ });
}

/* A 1v1 invite link: kept before the app tidies the address (utils/invite.js). */
rememberInviteFromUrl();

/* Development only: __a11y() in the console checks the page (utils/devA11y.js). */
if (import.meta.env.DEV) window.__a11y = () => import("./utils/devA11y").then((m) => m.a11y());
/* Development only: __smoke() opens every page at phone and laptop sizes and reports problems (utils/devSmoke.js). */
if (import.meta.env.DEV) window.__smoke = (opts) => import("./utils/devSmoke").then((m) => m.smoke(opts));

/* A page whose code loads on demand failed to load: almost always a tab left
   open across a deploy (the old files are gone). Reload once for the new
   build (staleBuild.js keeps it from looping). */
window.addEventListener("vite:preloadError", (event) => { if (reloadIfStaleBuild(event.payload)) event.preventDefault(); });

class ErrorBoundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    if (!reloadIfStaleBuild(error, isFailedPageError)) trackError(error, "render");
  }
  render() {
    if (this.state.error) {
      return (
        <div className="errBox">
          <h1>Something went sideways</h1>
          <p>Zlegend2700 hit a snag. Reloading usually fixes it.</p>
          <button className="btn" onClick={() => window.location.reload()}>Reload</button>
        </div>
      );
    }
    return this.props.children;
  }
}

const handoff = readHandoffLanding(window.location.search);
if (!handoff) { startTracking(); startVitals(); startInstallWatch(); }

/* The page being opened gets its code before the app's first draw, so the
   first thing drawn is the finished page, not the header over an empty page
   (pageLoaders.js). The loading header stays up meanwhile; after 2.5 s the
   app draws anyway. */
const firstPage = handoff ? Promise.resolve() : loadPageFor(window.location.pathname);
Promise.race([firstPage, new Promise((r) => setTimeout(r, 2500))]).then(() => ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary>
      {handoff ? <HandoffLanding {...handoff} /> : <><App /><SignInSheet /></>}
    </ErrorBoundary>
  </React.StrictMode>,
));
