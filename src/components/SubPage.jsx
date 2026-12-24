import { useEffect } from "react";
import LiveGameNote from "./LiveGameNote";
import StarField from "./StarField";
import { overlayOpen } from "../utils/routes";
import BackLink from "./BackLink";

/** A page one level below a section, like the Openings Library. It keeps the
 *  .promoBox surface so a themed box looks the way it always has, with one
 *  back arrow at the top left as the way out. */
export default function SubPage({ onBack, boxClass = "", flush, sweetheart, liveGame = null, children }) {
  useEffect(() => {
    const onKeyDown = (e) => { if (e.key === "Escape" && !overlayOpen()) onBack(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onBack]);

  return (
    <div className="root hub">
      <StarField sweetheart={sweetheart} />
      <div className="relative z-10 flex w-full max-w-md flex-col">
        <BackLink onClick={onBack} sweetheart={sweetheart} className="mb-2" />
        {/* `liveGame`: Resume, when a game against the bot is going. */}
        {liveGame && <LiveGameNote onResume={liveGame} sweetheart={sweetheart} className="mb-3" />}
        <div className={"promoBox subPageBox " + boxClass} style={flush ? { padding: 0 } : undefined}>{children}</div>
      </div>
    </div>
  );
}
