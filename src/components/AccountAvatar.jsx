import { pixelPaths } from "../utils/pixelPaths";
import { spriteFor, normalizeAvatar, BACKDROPS, HEAD_ROWS } from "../utils/avatar";

/** The face of a built character on its backdrop colour, as a round
 *  picture: the head and shoulders, cropped from the full sprite. */
export function FaceAvatar({ avatar, size = 36, className = "" }) {
  const a = normalizeAvatar(avatar);
  const { rows, pal } = spriteFor(a);
  /* Head rows plus the shoulders under them. */
  const top = rows.slice(0, HEAD_ROWS + 3);
  return (
    <svg
      viewBox="1 -1.5 14 14" width={size} height={size} aria-hidden="true"
      className={"flex-none rounded-full " + className}
      style={{ background: BACKDROPS[a.bg], shapeRendering: "crispEdges" }}
    >
      {pixelPaths(top, 0.02).map(({ ch, d }) => <path key={ch} d={d} fill={pal[ch]} />)}
    </svg>
  );
}

/* The player's own profile picture, the same everywhere on their screens
   (header, menu, profile): their Chess.com picture or their account's photo
   if that's what they chose, else the face of the character they built.
   Without an avatar to draw it falls back to an initial. Other people are
   drawn by PlayerSprite, which only shows a Chess.com picture once it's
   proved. */
export default function AccountAvatar({ profile, avatar, size = 36, className = "" }) {
  const box = { width: size, height: size };
  const photo = avatar?.kind === "chesscom" ? profile?.chesscomUrl : !avatar || avatar.kind === "discord" ? profile?.avatarUrl : null;
  if (photo) {
    return <img src={photo} alt="" referrerPolicy="no-referrer" style={box} className={"flex-none rounded-full object-cover " + className} />;
  }
  if (avatar) return <FaceAvatar avatar={avatar} size={size} className={className} />;
  return (
    <span
      aria-hidden="true"
      style={{ ...box, fontSize: size * 0.45, fontFamily: "var(--font-display)", background: "var(--violet)", color: "#fff" }}
      className={"inline-flex flex-none items-center justify-center rounded-full " + className}
    >
      {(profile?.name || "?").trim().charAt(0).toUpperCase()}
    </span>
  );
}
