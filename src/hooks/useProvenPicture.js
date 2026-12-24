import { useEffect, useState } from "react";
import { provenPictures } from "../utils/chesscomLink";

/* Proven Chess.com pictures of other players, asked for together and
   remembered for the visit (see utils/chesscomLink.js). */
const known = new Map(); // id -> url or null
let queue = null;

function ask(id) {
  if (!queue) {
    const batch = { ids: new Set() };
    batch.done = new Promise((resolve) => setTimeout(async () => {
      queue = null;
      const ids = [...batch.ids];
      for (let i = 0; i < ids.length; i += 50) {
        const found = await provenPictures(ids.slice(i, i + 50));
        for (const x of ids.slice(i, i + 50)) known.set(x, found[x]?.avatar ?? null);
      }
      resolve();
    }, 50));
    queue = batch;
  }
  queue.ids.add(id);
  return queue.done;
}

/** The proven picture of player `id`, or null. Pass null to not ask. */
export function useProvenPicture(id) {
  const [url, setUrl] = useState(() => known.get(id) ?? null);
  useEffect(() => {
    if (!id || known.has(id)) { setUrl(known.get(id) ?? null); return undefined; }
    let current = true;
    setUrl(null);
    ask(id).then(() => { if (current) setUrl(known.get(id) ?? null); });
    return () => { current = false; };
  }, [id]);
  return url;
}

/** After proving your own: look again next time. */
export const forgetPicture = (id) => known.delete(id);
