import { describe, test, expect } from "vitest";
import { isFailedPageError, isStaleBuildError } from "./staleBuild";

describe("spotting an out-of-date build", () => {
  test.each([
    ["Failed to fetch dynamically imported module: https://x/assets/a.js"],
    ["error loading dynamically imported module"],
    ["Importing a module script failed."],
    ["'text/html' is not a valid JavaScript MIME type for module script 'https://x/assets/TacticaPage-B.js'."],
  ])("%s", (message) => {
    expect(isStaleBuildError(new Error(message))).toBe(true);
  });

  test("other errors don't count", () => {
    expect(isStaleBuildError(new Error("Cannot read properties of undefined"))).toBe(false);
    expect(isStaleBuildError(null)).toBe(false);
  });

  test("a dropped stylesheet counts only when a page failed to open", () => {
    const dropped = new Error("Unable to preload CSS for https://x/assets/TacticaPage-U.css");
    expect(isFailedPageError(dropped)).toBe(true);
    expect(isStaleBuildError(dropped)).toBe(false);
    expect(isFailedPageError(new Error("Failed to fetch dynamically imported module: https://x/a.js"))).toBe(true);
    expect(isFailedPageError(new Error("Cannot read properties of undefined"))).toBe(false);
  });
});
