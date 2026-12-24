import { describe, expect, test } from "vitest";
import { chooseLink, isSameName, normalizeLink, safePicture } from "./chesscomLink";

const sam = { username: "sam", avatar: null }, kate = { username: "kate", avatar: null };

describe("the player's own Chess.com link", () => {
  test("only Chess.com's own pictures are used", () => {
    expect(safePicture("https://images.chesscomfiles.com/uploads/v1/user/1.jpg")).toBeTruthy();
    for (const bad of ["http://images.chesscomfiles.com/a.jpg", "https://evilchess.com/a.jpg", "https://chess.com.evil.io/a.jpg", "javascript:alert(1)", null, 7]) expect(safePicture(bad)).toBeNull();
  });

  test("a link without a usable name is no link", () => {
    expect(normalizeLink({ username: "a b<" })).toBeNull();
    expect(normalizeLink(null)).toBeNull();
    expect(normalizeLink({ username: "Pawnstorm_Sam", avatar: "https://evil.io/x" })).toEqual({ username: "Pawnstorm_Sam", avatar: null });
  });

  test("the account's link wins, and one player's never passes to the next", () => {
    expect(chooseLink({ userId: "a", accountLink: sam, deviceLink: kate, deviceOwner: null })).toBe(sam);
    expect(chooseLink({ userId: "a", accountLink: null, deviceLink: kate, deviceOwner: null })).toBe(kate);
    expect(chooseLink({ userId: "a", accountLink: null, deviceLink: kate, deviceOwner: "b" })).toBeNull();
    expect(chooseLink({ userId: null, accountLink: null, deviceLink: kate, deviceOwner: "b" })).toBeNull();
    expect(chooseLink({ userId: null, accountLink: null, deviceLink: kate, deviceOwner: null })).toBe(kate);
  });

  test("names match whatever their capitals, and nothing matches no name", () => {
    expect(isSameName("Sam", "sAM")).toBe(true);
    expect(isSameName(undefined, undefined)).toBe(false);
  });
});
