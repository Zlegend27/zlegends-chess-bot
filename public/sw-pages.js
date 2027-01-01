/* Part of the service worker (vite.config.js adds it). When the site is
   updated, the pages saved on this device for slow and offline visits still
   ask for the old version's files, which are gone: opening one showed the
   header and nothing else. So a new version saves them again before it takes
   over, and drops any it can't. */
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const saved = await caches.open("pages");
    /* Home too, even if never opened: it stands in for any page that isn't
       saved (vite.config.js). */
    const pages = await saved.keys();
    if (!pages.some((r) => new URL(r.url).pathname === "/")) pages.push(new Request("/"));
    await Promise.all(pages.map(async (request) => {
      const { pathname, search } = new URL(request.url);
      try {
        /* Not addresses with something in them (a sign-in), or shared games. */
        if (search || pathname.startsWith("/g/")) throw new Error("not kept");
        const page = await fetch(request.url, { cache: "no-cache", signal: AbortSignal.timeout(8000) });
        if (!page.ok || page.redirected) throw new Error("no page");
        await saved.put(request, page);
      } catch {
        await saved.delete(request);
      }
    }));
  })().catch(() => {}));
});
