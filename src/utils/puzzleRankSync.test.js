import { beforeEach, describe, expect, it, vi } from "vitest";

/* The account's row, the signed-in id and this device's settings, all fake. */
const db = vi.hoisted(() => ({ row: null, user: "ann", settings: {} }));
vi.mock("./supabase", () => ({
  getSupabase: async () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: db.row, error: null }) }) }),
      upsert: async (row) => { db.row = row; },
    }),
  }),
}));
vi.mock("./restApi", () => ({ storedSession: () => ({ expires_at: Date.now() / 1000 + 999, user: { id: db.user } }) }));
vi.mock("./storage", () => ({
  loadSetting: (k, d) => db.settings[k] ?? d,
  saveSetting: (k, v) => { db.settings[k] = v; },
}));
const { pushRank, syncRank } = await import("./puzzleRankSync");
const { freshState, START } = await import("./puzzleRank");

const played = (n, rating) => ({ ...freshState(), played: n, rating });

describe("puzzle rating sync", () => {
  beforeEach(() => { db.row = null; db.user = "ann"; db.settings = {}; });

  it("keeps the record with more puzzles played", async () => {
    db.row = { data: played(40, 1200) };
    expect((await syncRank(played(3, 600))).rating).toBe(1200);
    expect((await syncRank(played(50, 1300))).rating).toBe(1300);
    expect(db.row.data.rating).toBe(1300);
  });

  it("doesn't hand one account's rating to another on the same device", async () => {
    await syncRank(played(50, 1300));
    db.row = null; db.user = "ben";
    await pushRank(played(50, 1300));
    expect(db.row).toBe(null);
    expect((await syncRank(played(50, 1300))).rating).toBe(START);
    await pushRank(played(1, 540));
    expect(db.row.rating).toBe(540);
  });
});
