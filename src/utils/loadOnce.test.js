import { describe, test, expect, vi } from "vitest";
import { loadOnce } from "./loadOnce";

describe("loading something once", () => {
  test("is fetched a single time, even when asked for twice at once", async () => {
    const load = vi.fn(async () => "book");
    const get = loadOnce(load);
    expect(await Promise.all([get(), get()])).toEqual(["book", "book"]);
    await get();
    expect(load).toHaveBeenCalledTimes(1);
  });

  test("a failed load is tried again the next time", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue("book");
    const get = loadOnce(load);
    await expect(get()).rejects.toThrow("offline");
    expect(await get()).toBe("book");
  });
});
