import { describe, test, expect } from "vitest";
import { avatarFromSession, spriteFor, normalizeAvatar, DEFAULT_AVATAR, HAIR_STYLES } from "./avatar";

describe("player sprites", () => {
  test("every hair style draws a 16x24 sprite with colours for every pixel", () => {
    HAIR_STYLES.forEach((_, hairStyle) => {
      const { rows, pal } = spriteFor({ ...DEFAULT_AVATAR, hairStyle });
      expect(rows).toHaveLength(24);
      for (const row of rows) {
        expect(row).toHaveLength(16);
        for (const ch of row) if (ch !== ".") expect(pal[ch], `colour for "${ch}"`).toBeTruthy();
      }
    });
  });

  test("someone who never chose gets their Chess.com picture, then their account's photo, then the character", () => {
    const session = (meta) => ({ user: { id: "a", user_metadata: meta } });
    const link = { username: "sam", avatar: "https://images.chesscomfiles.com/a.jpg" };
    expect(avatarFromSession(session({ picture: "x" }), link).kind).toBe("chesscom");
    expect(avatarFromSession(session({ picture: "x" }), { username: "sam", avatar: null }).kind).toBe("discord");
    expect(avatarFromSession(session({}))).toEqual(DEFAULT_AVATAR);
    expect(avatarFromSession(session({ picture: "x", zl_avatar: { kind: "pixel", shirt: 2 } }), link)).toEqual({ ...DEFAULT_AVATAR, shirt: 2 });
  });

  test("a broken or old saved avatar falls back to valid choices", () => {
    expect(normalizeAvatar(null)).toEqual(DEFAULT_AVATAR);
    expect(normalizeAvatar({ kind: "discord", skin: 99, shirt: 2 })).toEqual({ ...DEFAULT_AVATAR, kind: "discord", shirt: 2 });
  });
});
