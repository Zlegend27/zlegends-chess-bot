import { createHash } from "node:crypto";
/** Locked games are never used for tuning, only for judging the result. */
export const isLocked = (id) => createHash("sha256").update(String(id)).digest()[0] % 2 === 0;
