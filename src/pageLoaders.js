/* Every page whose code loads on demand, in one place. App.jsx makes its
   lazy() pages from these, and main.jsx loads the page being opened BEFORE
   the app's first draw: otherwise a first visit showed the header over an
   empty page for a moment, then the page popped in. With the code already
   loaded, the first draw is the finished page. */
import { createElement, lazy } from "react";
import { viewForPath } from "./utils/routes";
import { courseForPath } from "./data/openingPages";

/* Each loader keeps its module once it's in, so lazyPage() below can draw
   the page straight away instead of going through Suspense for a frame. */
const keep = (load) => {
  let mod = null;
  const loader = () => load().then((m) => (mod = m));
  loader.loaded = () => mod;
  return loader;
};

/** Like lazy(), but if the page's code is already loaded (main.jsx loads the
 *  opened page before the first draw), it's drawn at once: React's lazy()
 *  showed its empty fallback for a frame even then. */
export function lazyPage(loader) {
  const Lazy = lazy(loader);
  return function Page(props) {
    const mod = loader.loaded?.();
    return mod ? createElement(mod.default, props) : createElement(Lazy, props);
  };
}

export const loadLeaderboardPage = keep(() => import("./components/LeaderboardPage"));
export const loadPuzzlesHomePage = keep(() => import("./components/PuzzlesHomePage"));
export const loadLessonsPage = keep(() => import("./components/LessonsPage"));
export const loadOpeningTrainer = keep(() => import("./components/openings/OpeningTrainer"));
export const loadGameReviewPage = keep(() => import("./components/GameReviewPage"));
export const loadModePages = keep(() => import("./components/ModePages"));
export const loadProfilePage = keep(() => import("./components/ProfilePage"));
export const loadLegalPage = keep(() => import("./components/LegalPage"));
export const loadGuidesPage = keep(() => import("./components/GuidesPage"));
export const loadGameHistoryPage = keep(() => import("./components/GameHistoryPage"));
export const loadAvatarBuilderPage = keep(() => import("./components/AvatarBuilderPage"));
export const loadLobbyPage = keep(() => import("./pvp/LobbyPage"));
export const loadSelfPlayPage = keep(() => import("./components/SelfPlayPage"));
export const loadPlayView = keep(() => import("./components/PlayView"));
export const loadBlindTrainerPage = keep(() => import("./components/BlindTrainerPage"));

/* Chess Tactica isn't here on purpose: it's large and has its own loading
   screen, so the app shows that instead of waiting on it. */
const BY_VIEW = {
  play: [loadPlayView], daily: [loadPlayView],
  ranked: [loadModePages, loadPlayView], rush: [loadModePages, loadPlayView],
  watch: [loadModePages, loadPlayView], openings: [loadModePages, loadPlayView],
  puzzlesHome: [loadPuzzlesHomePage], leaderboard: [loadLeaderboardPage],
  review: [loadGameReviewPage], lessons: [loadLessonsPage], blind: [loadBlindTrainerPage],
  lobby: [loadLobbyPage], practice: [loadSelfPlayPage], profile: [loadProfilePage],
  history: [loadGameHistoryPage], avatar: [loadAvatarBuilderPage],
  privacy: [loadLegalPage], terms: [loadLegalPage], accessibility: [loadLegalPage],
  guides: [loadGuidesPage],
};

/** Loads the code for the page at `path`. Never rejects: if a part fails,
 *  the app draws anyway and its own lazy() handles it. */
export function loadPageFor(path) {
  const loaders = [...(BY_VIEW[viewForPath(path)] ?? [])];
  if (courseForPath(path.replace(/\/+$/, ""))) loaders.push(loadOpeningTrainer);
  return Promise.all(loaders.map((load) => load().catch(() => null)));
}
