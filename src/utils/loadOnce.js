/** Keeps what `load` brought in, so it's only fetched once. A failed load is
 *  forgotten, so the next ask tries again: keeping it meant one dropped
 *  download (a phone losing signal for a second) broke that part of the site
 *  until the page was refreshed. */
export function loadOnce(load) {
  let promise = null;
  return () => {
    if (!promise) {
      const mine = promise = load();
      mine.catch(() => { if (promise === mine) promise = null; });
    }
    return promise;
  };
}
