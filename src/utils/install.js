/* "Get the app": putting the site on the home screen, where it opens full
   screen like any app. Android and desktop Chrome offer their own install
   prompt, which the site saves (startInstallWatch) and shows when asked.
   iPhones have no prompt at all, so InstallSheet shows the steps instead. */
import { useEffect, useState } from "react";
import { track } from "./track";

let deferred = null;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());

export const isInstalled = () => typeof window !== "undefined"
  && (window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true);

/* iPadOS says it's a Mac, so a Mac with a touch screen is an iPad. */
export const isIos = () => typeof navigator !== "undefined"
  && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

/** Called once at startup: keeps the browser's install prompt for later. */
export function startInstallWatch() {
  if (typeof window === "undefined") return;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; notify(); });
  window.addEventListener("appinstalled", () => { deferred = null; track("app_installed"); notify(); });
}

export const canPromptInstall = () => !!deferred;

/** Shows the browser's own install prompt. Resolves to "accepted",
 *  "dismissed", or null if there's no prompt to show. */
export async function promptInstall() {
  if (!deferred) return null;
  const prompt = deferred;
  deferred = null;
  prompt.prompt();
  const { outcome } = await prompt.userChoice;
  track("install_prompt", { outcome });
  notify();
  return outcome;
}

/** Whether "Get the app" has anything to offer here: not already installed,
 *  and either the browser can install it or it's an iPhone/iPad. */
export const installOffered = () => !isInstalled() && (canPromptInstall() || isIos());

/** installOffered, kept up to date (the browser's prompt arrives late). */
export function useInstallOffered() {
  const [offered, setOffered] = useState(installOffered);
  useEffect(() => {
    const update = () => setOffered(installOffered());
    listeners.add(update);
    update();
    return () => listeners.delete(update);
  }, []);
  return offered;
}
