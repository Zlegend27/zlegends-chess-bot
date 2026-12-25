import { afterEach, expect, test, vi } from "vitest";
import { fetchInTime } from "./fetchInTime";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test("a request that never answers fails after its limit", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", (url, { signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("aborted")))));
  const result = fetchInTime("/x", {}, 1000).catch((e) => e.message);
  await vi.advanceTimersByTimeAsync(1001);
  expect(await result).toBe("aborted");
});
