/* Another player's picture in 1v1: the same round picture they have
   everywhere else. Their Google or Discord photo or their built avatar, as
   they chose; a Chess.com picture only once they've proved the account is
   theirs, which the database says (useProvenPicture), not the player. */
import { FaceAvatar } from "./AccountAvatar";
import VerifiedMark from "./VerifiedMark";
import { useProvenPicture } from "../hooks/useProvenPicture";

export default function PlayerSprite({ avatar, discordUrl, playerId = null, size = 48, className = "" }) {
  const proven = useProvenPicture(avatar?.kind === "chesscom" ? playerId : null);
  const photo = avatar?.kind === "chesscom" ? proven : avatar?.kind === "discord" ? discordUrl : null;
  if (photo) {
    const img = <img src={photo} alt="" width={size} height={size} referrerPolicy="no-referrer" style={{ width: size, height: size }} className={"flex-none rounded-full object-cover " + className} />;
    /* A Chess.com picture here is always a proven one. */
    return proven ? <span className="relative inline-flex flex-none">{img}<VerifiedMark size={Math.max(14, Math.round(size * 0.36))} className="absolute -bottom-0.5 -right-0.5" /></span> : img;
  }
  return <FaceAvatar avatar={avatar} size={size} className={className} />;
}
